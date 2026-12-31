// Picks up stock files that billing software saves into import/<store>/.
const fs = require('fs'), path = require('path');
const S = require('./store'), stock = require('./stock'), live = require('./live');
const IN = process.env.IMPORT_DIR || path.join(S.DIR, '..', 'import');
const folder = s => path.join(IN, s.id);

function newest(s) {
  try {
    return fs.readdirSync(folder(s)).filter(n => /\.(csv|txt|tsv|xlsx)$/i.test(n) && !n.startsWith('~'))
      .map(file => { const t = fs.statSync(path.join(folder(s), file)); return { file, ms: t.mtimeMs, size: t.size }; })
      .filter(f => f.size < 9e6 && f.ms > (s.importedMs || 0)).sort((a, b) => b.ms - a.ms)[0] || null;
  } catch { return null; }
}
const read = (s, f) => stock.withMin(s, stock.parseFile(fs.readFileSync(path.join(folder(s), f.file)), s.type === 'hospital'));

async function tick() {
  let sent = false;
  for (const s of S.db.stores) {
    fs.mkdirSync(folder(s), { recursive: true });
    const f = s.autoImport && newest(s);
    if (!f || Date.now() - f.ms < 20000) continue; // it may still be being written
    let error = '';
    try {
      const r = read(s, f);
      if (r.errors.length) error = r.errors.slice(0, 3).join('. ');
      else if (!r.rows.length) error = 'No items found';
      else if (!s.sample && r.rows.length < s.stock.length / 2) error = `Only ${r.rows.length} items, but the current list has ${s.stock.length}. Load it into the draft and check it`;
      else { S.db.changedAt = new Date().toISOString(); S.publish(s, r.rows, `Automatic import: ${f.file}`.slice(0, 120), 'automatic'); sent = true; }
    } catch (e) { error = e.message; }
    if (error && s.importError === `${f.file}: ${error}`) continue;
    s.importError = error ? `${f.file}: ${error}` : '';
    if (!error) s.importedMs = f.ms;
    S.save();
  }
  if (sent && live.available()) await live.run().catch(e => console.error(e.message));
}
function start() { const go = () => tick().catch(e => console.error('Import failed:', e.message)); go(); setInterval(go, 60000).unref(); }
module.exports = { start, tick, newest, read, folder };
