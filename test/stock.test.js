const test = require('node:test'), assert = require('node:assert');
const { parse, clean, csv } = require('../lib/stock');
test('reads CSV with quotes, aliases, rupee signs and mixed expiry formats', () => {
  const r = parse('Item Name,Salt,Company,Qty,Exp Date,MRP,PTR,PTC\r\n"Tab, one",Para,ABC,10,05/2028,"₹1,200.50",10,12\r\nTwo,X,Y,0,May-28,5,1,2\r\n', true);
  assert.deepEqual(r.errors, []); assert.equal(r.rows[0].name, 'Tab, one'); assert.equal(r.rows[0].mrp, 1200.5);
  assert.equal(r.rows[0].expiry, '2028-05'); assert.equal(r.rows[1].expiry, '2028-05'); assert.equal(r.rows[1].status, 'Out of stock');
});
test('reads tab-separated paste', () => assert.equal(parse('Medicine Name\tQty\nA\t3').rows[0].qty, 3));
test('rejects bad numbers, months and missing headings', () => {
  assert.equal(parse('Name,MRP,Expiry\nA,abc,13/2028').errors.length, 2); assert.equal(parse('foo,bar\n1,2').rows.length, 0);
});
test('warns on expired stock, PTC above MRP and missing hospital fields', () => {
  const w = clean([{ name: 'A', expiry: '2020-01', mrp: 5, ptc: 9 }], true).warnings.join(); assert.match(w, /expired/); assert.match(w, /higher than MRP/); assert.match(w, /missing/);
});
test('CSV round-trips and defuses formulas', () => {
  const { rows } = clean([{ name: '=1+1', qty: 2, status: 'Low stock' }]); assert.match(csv(rows), /'=1\+1/);
  const b = clean([{ name: 'B, "x"', qty: 2, expiry: '2028-01' }]).rows; assert.deepEqual(parse(csv(b)).rows, b);
});
