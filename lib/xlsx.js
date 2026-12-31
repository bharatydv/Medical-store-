// Reads the first sheet of an .xlsx file into rows of text. Dates stay as Excel day numbers; stock.js converts expiry.
const zlib = require('zlib');
const LIMIT = 60e6;

function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const files = {};
  for (let n = buf.readUInt16LE(e + 10), p = buf.readUInt32LE(e + 16); n--;) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), len = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + len);
    files[name.replace(/^\//, '')] = () => {
      const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(start, start + size);
      // Drop namespace prefixes so <x:row> and <row> read the same.
      return (method ? zlib.inflateRawSync(raw, { maxOutputLength: LIMIT }) : raw).toString('utf8').replace(/<(\/?)[A-Za-z]\w*:/g, '<$1');
    };
    p += 46 + len + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return files;
}
const text = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(h ? parseInt(h, 16) : +d));
const runs = s => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(m => text(m[1] || '')).join('');

function read(buf) {
  const z = unzip(buf);
  const id = z['xl/workbook.xml']().match(/<sheet\b[^>]*?\br:id="([^"]+)"/)?.[1];
  const rel = [...z['xl/_rels/workbook.xml.rels']().matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(r => r.includes(`Id="${id}"`));
  const target = rel?.match(/Target="([^"]+)"/)?.[1] || 'worksheets/sheet1.xml';
  const sheet = z[target.startsWith('/') ? target.slice(1) : `xl/${target}`]();
  const shared = z['xl/sharedStrings.xml'] ? [...z['xl/sharedStrings.xml']().matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(m => runs(m[1] || '')) : [];
  const rows = [];
  for (const [, inner] of sheet.matchAll(/<row\b[^>]*?>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attr, c = ''] of inner.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr.match(/\br="([A-Z]{1,3})\d+"/)?.[1], type = attr.match(/\bt="(\w+)"/)?.[1], v = text(c.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] || '');
      const i = ref ? [...ref].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : row.length;
      row[i] = (type === 's' ? shared[+v] : type === 'inlineStr' ? runs(c) : type === 'e' ? '' : !type && v !== '' && Number.isFinite(+v) ? String(+(+v).toPrecision(15)) : v) || '';
    }
    const r = Array.from(row, x => (x || '').trim());
    if (r.some(Boolean)) rows.push(r);
  }
  return rows;
}
module.exports = { read };
