// Expiry, low stock and licence warnings for staff. None of this is public.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const until = d => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
// A medicine marked 2027-05 can be used until the last day of that month.
const lastDay = m => { const [y, n] = m.split('-').map(Number); return new Date(Date.UTC(y, n, 0)).toISOString().slice(0, 10); };

const expiry = s => s.stock.filter(r => r.expiry && r.qty !== 0 && r.status !== 'Out of stock')
  .map(r => ({ name: r.name, manufacturer: r.manufacturer, batch: r.batch, qty: r.qty, expiry: r.expiry, days: until(lastDay(r.expiry)) }))
  .filter(r => r.days <= 90).sort((a, b) => a.days - b.days);

function low(s) {
  const items = new Map();
  for (const r of s.stock) {
    const k = `${r.name}|${r.generic}`.toLowerCase(), o = items.get(k) || { name: r.name, generic: r.generic, manufacturer: r.manufacturer, qty: null, min: null, flagged: true };
    // Batches of one medicine count together.
    if (r.qty !== null && r.qty !== undefined && r.qty !== '') o.qty = (o.qty || 0) + r.qty;
    if (Number.isFinite(r.min)) o.min = Math.max(o.min ?? 0, r.min);
    if (r.status === 'Available') o.flagged = false;
    items.set(k, o);
  }
  return [...items.values()].map(o => ({ ...o, min: o.min ?? s.minDefault ?? null }))
    .filter(o => o.flagged || (o.qty !== null && o.min !== null && o.qty <= o.min)).sort((a, b) => (a.qty ?? 0) - (b.qty ?? 0));
}
const licences = s => s.licences.filter(l => l.validTill).map(l => ({ form: l.form, number: l.number, validTill: l.validTill, days: until(l.validTill) })).filter(l => l.days <= 90);

module.exports = { today, until, all: s => ({ expiry: expiry(s), low: low(s), licences: licences(s) }) };
