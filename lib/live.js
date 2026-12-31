// Exports the public pages and pushes them to GitHub. Used by the admin button and publish-website.bat.
const { execFile } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), STAMP = path.join(ROOT, 'data', 'live.json');
let busy = false;

// Only the project's own data folder may be sent, never a test or server copy.
const available = () => { try { return !process.env.DATA_DIR && /\[remote "origin"\]/.test(fs.readFileSync(path.join(ROOT, '.git', 'config'), 'utf8')); } catch { return false; } };
const last = () => { try { return JSON.parse(fs.readFileSync(STAMP, 'utf8')).at; } catch { return null; } };
const sh = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { cwd: ROOT, timeout: 90000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (e, out, err) => {
  if (!e) return ok(out);
  e.detail = String(err || e.message).split('\n').filter(l => l.trim() && !/^warning:/.test(l)).slice(-3).join(' ');
  no(e);
}));

async function run() {
  if (!available()) throw new Error('This copy is not connected to GitHub');
  if (busy) throw new Error('An update is already being sent');
  busy = true;
  try {
    const at = new Date().toISOString();
    await sh(process.execPath, ['export.js']);
    await sh('git', ['add', 'docs']);
    const changed = await sh('git', ['diff', '--cached', '--quiet', '--', 'docs']).then(() => false, () => true);
    if (changed) await sh('git', ['commit', '-m', 'Update website', '--', 'docs']);
    await sh('git', ['push']);
    fs.writeFileSync(STAMP, JSON.stringify({ at }));
    return { changed };
  } catch (e) {
    throw new Error(`Not sent to GitHub. Check the internet connection and try again. ${e.detail || e.message}`);
  } finally { busy = false; }
}
module.exports = { available, last, run };

if (require.main === module) run().then(r => console.log(r.changed ? 'Sent. The website updates in a minute or two.' : 'The website already has the latest details.'), e => { console.error(e.message); process.exit(1); });
