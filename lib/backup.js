// Daily copy of the data folder. Set BACKUP_DIR to another drive to survive a disk failure.
const fs = require('fs'), path = require('path');
const { DIR } = require('./store');
const OUT = process.env.BACKUP_DIR || path.join(DIR, '..', 'backups');
const KEEP = 30, NAME = /^\d{4}-\d{2}-\d{2}$/;
const status = { last: null, error: '' };

const list = () => fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(n => NAME.test(n)).sort() : [];

function run() {
  try {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const to = path.join(OUT, today), tmp = to + '.tmp';
    if (!fs.existsSync(to)) {
      // Copy to a temporary name first, so an interrupted copy never looks like a good backup.
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.mkdirSync(tmp, { recursive: true });
      for (const n of ['db.json', 'archive', 'photos']) {
        const from = path.join(DIR, n);
        if (fs.existsSync(from)) fs.cpSync(from, path.join(tmp, n), { recursive: true });
      }
      fs.renameSync(tmp, to);
    }
    const all = list();
    status.last = all.at(-1) || null;
    status.error = '';
    for (const n of all.slice(0, -KEEP)) fs.rmSync(path.join(OUT, n), { recursive: true, force: true });
  } catch (e) {
    status.error = 'The daily backup failed. Check the server window and free disk space.';
    console.error('Backup failed:', e.message);
  }
}

function start() { run(); setInterval(run, 36e5).unref(); }

module.exports = { start, run, status, OUT };
