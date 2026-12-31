const xlsx = require('./xlsx');
// Stock parsing, validation and CSV export.
const COLS = ['name', 'generic', 'manufacturer', 'type', 'status', 'qty', 'batch', 'expiry', 'mrp', 'ptr', 'ptc', 'min', 'rx', 'jan'];
const TITLES = { name: 'Brand name', generic: 'Generic name', manufacturer: 'Manufacturer', type: 'Type', status: 'Status', qty: 'Quantity', batch: 'Batch', expiry: 'Expiry', mrp: 'MRP', ptr: 'PTR', ptc: 'PTC', min: 'Minimum', rx: 'Schedule', jan: 'Low-cost generic' };
const ALIAS = {
  name: ['brandname', 'brand', 'name', 'medicinename', 'medicine', 'itemname', 'item', 'productname', 'product', 'particulars', 'description'],
  generic: ['genericname', 'generic', 'salt', 'saltname', 'genericsaltname', 'composition', 'content'],
  manufacturer: ['manufacturer', 'manufacturername', 'mfr', 'mfg', 'mfgby', 'company', 'companyname', 'make', 'marketedby'],
  type: ['type', 'category', 'producttype', 'itemtype'],
  status: ['status', 'availability', 'stockstatus'],
  qty: ['quantity', 'qty', 'stock', 'closingstock', 'balance', 'currentstock', 'availableqty', 'closing', 'closingqty'],
  batch: ['batch', 'batchno', 'batchnumber', 'lot'],
  expiry: ['expiry', 'exp', 'expirydate', 'expdate', 'expiry date'],
  mrp: ['mrp', 'maximumretailprice'],
  ptr: ['ptr', 'pricetoretailer', 'purchaseprice', 'purchaserate', 'prate'],
  ptc: ['ptc', 'pricetoconsumer', 'saleprice', 'salerate', 'billedprice', 'patientprice', 'srate'],
  min: ['minimum', 'min', 'minqty', 'minimumquantity', 'minstock', 'minimumstock', 'reorderlevel'],
  rx: ['schedule', 'sch', 'drugschedule', 'scheduletype'],
  jan: ['lowcostgeneric', 'janaushadhi', 'genericmedicine'],
};
const key = s => String(s).toLowerCase().replace(/[^a-z]/g, '');

function split(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

function num(v) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(String(v).replace(/₹|rs\.?|inr|,|\s/gi, ''));
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

// Accepts 2027-05, 2027-05-31, 05/2027, 31/05/2027, 05-27, May-27, May 2027. Returns YYYY-MM.
function month(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  // Excel stores dates as a count of days.
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + s * 864e5).toISOString().slice(0, 7);
  let y, m, r;
  if ((r = s.match(/^(\d{4})[-/](\d{1,2})([-/]\d{1,2})?$/))) [y, m] = [+r[1], +r[2]];
  else if ((r = s.match(/^\d{1,2}[-/](\d{1,2})[-/](\d{4}|\d{2})$/))) [m, y] = [+r[1], +r[2]];
  else if ((r = s.match(/^(\d{1,2})[-/](\d{4}|\d{2})$/))) [m, y] = [+r[1], +r[2]];
  else if ((r = s.match(/^([a-z]{3})[a-z]*[-/ ,]*(\d{4}|\d{2})$/i))) {
    m = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(r[1].toLowerCase()) / 3 + 1;
    y = +r[2];
  }
  if (y < 100) y += 2000;
  return y && Number.isInteger(m) && m >= 1 && m <= 12 ? `${y}-${String(m).padStart(2, '0')}` : null;
}

const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7);

function clean(rows, hospital) {
  const out = [], errors = [], warnings = [];
  rows.forEach((r, i) => {
    const o = {}, at = `Row ${i + 1}${r.name ? ` (${String(r.name).slice(0, 60)})` : ''}`;
    for (const c of ['name', 'generic', 'manufacturer', 'batch']) o[c] = String(r[c] ?? '').trim().slice(0, 200);
    if (!o.name) { errors.push(`${at}: brand or medicine name is missing`); return; }
    for (const c of ['qty', 'mrp', 'ptr', 'ptc', 'min']) {
      o[c] = num(r[c]);
      if (Number.isNaN(o[c])) { errors.push(`${at}: ${TITLES[c]} "${r[c]}" is not a number`); o[c] = null; }
    }
    o.expiry = month(r.expiry);
    if (o.expiry === null) { errors.push(`${at}: expiry "${r.expiry}" is not a month, use 2027-05 or 05/2027`); o.expiry = ''; }
    const sch = String(r.rx ?? '').toUpperCase().replace(/SCHEDULE|SCH|[^A-Z0-9]/g, '');
    o.rx = ['H', 'H1', 'X'].includes(sch) ? sch : '';
    if (sch && !o.rx) warnings.push(`${at}: schedule "${r.rx}" is not H, H1 or X, so no prescription label is shown`);
    o.jan = /^(y|yes|true|1)$/i.test(String(r.jan ?? '').trim()) ? 'Yes' : '';
    const t = key(r.type ?? '');
    o.type = /device|surgical|consumable/.test(t) ? 'Medical device' : /nutra|supplement|food/.test(t) ? 'Nutraceutical' : 'Medicine';
    const s = key(r.status ?? '');
    o.status = /^(out|not|no|un|nil)/.test(s) ? 'Out of stock' : /^(low|limited)/.test(s) ? 'Low stock' : s ? 'Available' : o.qty === 0 ? 'Out of stock' : 'Available';
    if (o.qty === 0 && o.status !== 'Out of stock') warnings.push(`${at}: quantity is 0 but status is "${o.status}"`);
    if (o.expiry && o.expiry < thisMonth() && o.status !== 'Out of stock') warnings.push(`${at}: expired ${o.expiry} but listed as in stock`);
    if (o.ptc !== null && o.mrp !== null && o.ptc > o.mrp) warnings.push(`${at}: PTC is higher than MRP`);
    if (hospital) {
      const miss = ['generic', 'manufacturer', 'ptr', 'ptc'].filter(c => o[c] === '' || o[c] === null).map(c => TITLES[c]);
      if (miss.length) warnings.push(`${at}: missing ${miss.join(', ')} for the hospital price table`);
    }
    out.push(o);
  });
  return { rows: out, errors, warnings };
}

function parse(text, hospital) {
  const all = Array.isArray(text) ? text : split(String(text));
  // Billing exports often put the shop name and dates above the headings.
  const at = all.slice(0, 20).findIndex(r => r.filter(Boolean).length > 1 && r.some(h => ALIAS.name.includes(key(h))));
  const [head, ...body] = all.slice(Math.max(0, at));
  if (!head) return { rows: [], errors: ['The file is empty'], warnings: [] };
  const map = {};
  for (const c of COLS) {
    for (const a of ALIAS[c]) {
      const i = head.findIndex(h => key(h) === key(a));
      if (i >= 0) { map[c] = i; break; }
    }
  }
  if (map.name === undefined) return { rows: [], errors: ['The first row must be column headings, including "Brand name" or "Medicine name"'], warnings: [] };
  return { ...clean(body.map(r => Object.fromEntries(Object.entries(map).map(([c, i]) => [c, r[i] ?? '']))), hospital), columns: Object.keys(map).map(c => TITLES[c]) };
}

function parseFile(buf, hospital) {
  const sig = buf.subarray(0, 4).toString('hex');
  if (sig === 'd0cf11e0') return { rows: [], errors: ['This is an old .xls file, or it has a password. In Excel choose Save As, then Excel Workbook (.xlsx)'], warnings: [] };
  if (sig === '504b0304') {
    let rows;
    try { rows = xlsx.read(buf); } catch { return { rows: [], errors: ['This Excel file could not be read. Save it again as .xlsx or CSV'], warnings: [] }; }
    return parse(rows, hospital);
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
  return parse(text, hospital);
}

// Weekly files rarely have minimum quantities or labels, so keep the ones already set.
function withMin(s, r) {
  const old = new Map(s.stock.map(x => [x.name.toLowerCase(), x]));
  for (const x of r.rows) {
    const o = old.get(x.name.toLowerCase());
    if (o) { x.min ??= o.min ?? null; x.rx ||= o.rx || ''; x.jan ||= o.jan || ''; }
  }
  return r;
}

function csv(rows, cols = COLS) {
  const q = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t]/.test(s)) s = "'" + s; // stops spreadsheet apps running it as a formula
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [cols.map(c => TITLES[c]), ...rows.map(r => cols.map(c => r[c]))].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}

// Columns the public may see. Purchase prices appear only for hospital pharmacies.
const publicCols = s => COLS.filter(c => ['name', 'generic', 'manufacturer', 'type', 'status', 'rx', 'jan'].includes(c) || s.show[c] || (s.type === 'hospital' && (c === 'ptr' || c === 'ptc')));

module.exports = { parseFile, withMin, publicCols, COLS, TITLES, parse, clean, csv };
