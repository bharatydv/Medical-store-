const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medfeat-'));
process.env.DATA_DIR = path.join(dir, 'data');
const S = require('../lib/store'), stock = require('../lib/stock'), alerts = require('../lib/alerts'), views = require('../lib/views'), auto = require('../lib/auto'), live = require('../lib/live');
S.load();
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const shift = n => new Date(Date.parse(alerts.today()) + n * 864e5).toISOString().slice(0, 10);

function zip(files) {
  const a = [], c = []; let at = 0;
  for (const [name, s] of Object.entries(files)) {
    const n = Buffer.from(name), d = zlib.deflateRawSync(Buffer.from(s)), l = Buffer.alloc(30), h = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(8, 8); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(n.length, 26);
    h.writeUInt32LE(0x02014b50); h.writeUInt16LE(8, 10); h.writeUInt32LE(d.length, 20); h.writeUInt16LE(n.length, 28); h.writeUInt32LE(at, 42);
    a.push(l, n, d); c.push(h, n); at += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(c), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...a, cd, e]);
}
test('reads an Excel file with a title row, gaps and date cells', () => {
  const r = stock.parseFile(zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Item Name</t></si><si><r><t>Tab &amp; </t></r><r><t>Co</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>My Shop</t></is></c></row><row r="3"><c r="A3" t="s"><v>0</v></c><c r="C3" t="inlineStr"><is><t>Expiry</t></is></c><c r="D3" t="inlineStr"><is><t>MRP</t></is></c></row><row r="4"><c r="A4" t="s"><v>1</v></c><c r="B4"/><c r="C4" s="1"><v>46874</v></c><c r="D4"><v>30.100000000000001</v></c></row></sheetData></worksheet>',
  }));
  assert.deepEqual(r.errors, []); assert.equal(r.rows[0].name, 'Tab & Co'); assert.equal(r.rows[0].expiry, '2028-05'); assert.equal(r.rows[0].mrp, 30.1);
  assert.match(stock.parseFile(Buffer.from('d0cf11e0a1b1', 'hex')).errors[0], /\.xls/);
  assert.equal(stock.parseFile(Buffer.from('504b030400', 'hex')).errors.length, 1);
});
test('finds expiry, low stock and licence dates', () => {
  const s = { ...S.blank(), minDefault: 5, licences: [{ form: 'Form 20', validTill: shift(30) }, { form: 'Form 21', validTill: shift(200) }] };
  s.stock = stock.clean([{ name: 'Old', qty: 9, expiry: '2020-01' }, { name: 'Soon', qty: 9, expiry: alerts.today().slice(0, 7) }, { name: 'Far', qty: 9, expiry: '2090-01' }, { name: 'Split', qty: 3 }, { name: 'Split', qty: 3 }, { name: 'Few', qty: 5 }, { name: 'Own', qty: 8, min: 10 }]).rows;
  const a = alerts.all(s);
  assert.deepEqual(a.expiry.map(x => x.name), ['Old', 'Soon']); assert.deepEqual(a.low.map(x => x.name), ['Few', 'Own']); assert.deepEqual(a.licences.map(x => x.days), [30]);
});
test('groups other brands only when strength and form match, and keeps minimums private', () => {
  const s = S.db.stores[0], keep = s.stock;
  s.stock = stock.clean([['A', 'Paracetamol 650 mg tablet', 30], ['B', 'Paracetamol 650mg Tab', 20], ['C', 'Paracetamol 500 mg tablet', 10], ['D', 'Paracetamol', 5], ['E', 'Paracetamol', 6]].map(([name, generic, mrp]) => ({ name, generic, mrp, min: 98317 }))).rows;
  s.whatsapp = '919876543210';
  const html = views.page(s, S.db, new URLSearchParams(), false, true);
  assert.equal(html.match(/class="alt"/g).length, 2); assert.match(html, /<li>B, MRP ₹20\.00<\/li>/); assert.match(html, /wa\.me\/919876543210\?text=/);
  assert.doesNotMatch(html + stock.csv(s.stock, stock.publicCols(s)), /98317|Minimum/);
  assert.equal(stock.withMin(s, stock.parse('Name,Qty\nA,4')).rows[0].min, 98317);
  s.stock = keep;
});
test('automatic import publishes good files and holds bad ones', async () => {
  const s = S.db.stores[0], put = (n, t, age) => { const f = path.join(auto.folder(s), n), d = new Date(Date.now() - age); fs.writeFileSync(f, t); fs.utimesSync(f, d, d); };
  assert.equal(live.available(), false);
  await auto.tick(); put('a.csv', 'Name,Qty\nAuto item,4', 90000); await auto.tick(); assert.equal(s.stock.length, 15);
  s.autoImport = true; await auto.tick(); assert.equal(s.stock[0].name, 'Auto item'); assert.equal(s.log[0].by, 'automatic');
  const n = s.log.length; await auto.tick(); assert.equal(s.log.length, n);
  put('b.csv', 'Name,Qty\nBad,abc', 60000); await auto.tick(); assert.match(s.importError, /b\.csv.*not a number/); assert.equal(s.stock[0].name, 'Auto item');
});
test('shows labels, services and help only when filled in', () => {
  const s = S.db.stores[1], page = () => views.page(s, S.db, new URLSearchParams(), false, true);
  assert.doesNotMatch(page(), /class="tag|id="services"|id="help"|id="photos"/); assert.match(page(), /id="privacy"/);
  const r = stock.parse('Name,Schedule,Low-cost generic\nA,Sch. H1,yes\nB,G,no');
  assert.deepEqual(r.rows.map(x => [x.rx, x.jan]), [['H1', 'Yes'], ['', '']]); assert.equal(r.warnings.length, 1);
  s.stock = r.rows; s.services = 'BP <check>\n\nSugar test'; s.officialPhone = '1800 000 000';
  assert.equal(page().match(/Prescription needed/g).length, 2); // stock and price tables
  assert.match(page(), /<li>BP &lt;check&gt;<\/li><li>Sugar test<\/li>/); assert.match(page(), /tel:1800000000/);
  assert.equal(stock.withMin(s, stock.parse('Name,Qty\na,4')).rows[0].rx, 'H1');
});
