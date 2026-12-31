const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { visitor } = require('../lib/visitor');

test('identifies visitors and ignores faked forwarded addresses', () => {
  const v = (remoteAddress, f) => visitor({ socket: { remoteAddress }, headers: f ? { 'x-forwarded-for': f } : {} });
  assert.equal(v('::ffff:127.0.0.1', '1.1.1.1, 8.8.8.8'), '8.8.8.8');
  assert.equal(v('9.9.9.9', '8.8.8.8'), '9.9.9.9');
  assert.equal(v('127.0.0.1'), '127.0.0.1');
  assert.equal(v('2001:db8::1'), v('2001:db8:0:0:5::9'));
  assert.notEqual(v('2001:db8:0:1::1'), v('2001:db8:0:2::1'));
});

test('sign-in limit is per visitor, backup is written, sample data is not marked done', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medstore-')), port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: port, HOST: '127.0.0.1', DATA_DIR: path.join(dir, 'data'), BACKUP_DIR: path.join(dir, 'backups'), OPEN_BROWSER: '' } });
  t.after(async () => { const gone = new Promise(r => child.once('exit', r)); child.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true }); });
  const code = await new Promise((ok, no) => { let out = ''; child.stdout.on('data', d => { out += d; const m = out.match(/setup code: (\d+)/); if (m) ok(m[1]); }); child.once('exit', () => no(new Error('server stopped'))); });
  const post = (url, b, ip, cookie = '') => fetch(`http://127.0.0.1:${port}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, cookie }, body: JSON.stringify(b) });
  const set = await post('/api/setup', { code, password: 'correct-password' }, '1.1.1.1');
  assert.equal(set.status, 200);
  for (let i = 0; i < 10; i++) await post('/api/login', { password: 'bad' }, '6.6.6.6');
  assert.match((await (await post('/api/login', { password: 'correct-password' }, '6.6.6.6')).json()).error, /Too many/);
  assert.equal((await post('/api/login', { password: 'correct-password' }, '2.2.2.2')).status, 200);
  const owner = set.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/admin/addUser', { name: 'Asha', password: 'staff-password' }, '1.1.1.1', owner)).status, 200);
  const staff = (await post('/api/login', { name: 'asha', password: 'staff-password' }, '3.3.3.3')).headers.get('set-cookie').split(';')[0];
  for (const u of ['store', 'settings', 'addUser', 'removeUser', 'deleteStore', 'photo', 'addStore']) assert.equal((await post('/api/admin/' + u, { id: 'main' }, '3.3.3.3', staff)).status, 403, u);
  assert.equal((await post('/api/admin/publish', { id: 'main', rows: [{ name: 'Sample item', manufacturer: 'Sample Pharma', qty: 1 }], show: { batch: true } }, '3.3.3.3', staff)).status, 200);
  const seen = await (await post('/api/admin/state', {}, '3.3.3.3', staff)).json();
  assert.equal(seen.stores[0].log[0].by, 'Asha'); assert.equal(seen.stores[0].show.batch, false); assert.deepEqual(seen.users, []); assert.equal(seen.auth, undefined);
  await post('/api/admin/removeUser', { name: 'Asha' }, '1.1.1.1', owner);
  assert.equal((await post('/api/admin/state', {}, '3.3.3.3', staff)).status, 401);
  const st = await (await post('/api/admin/state', {}, '1.1.1.1', set.headers.get('set-cookie').split(';')[0])).json();
  assert.ok(fs.existsSync(path.join(dir, 'backups', st.backup.last, 'db.json')));
  for (const l of ['Registered pharmacy name', 'Drug licence numbers', 'Phone, email and opening hours', 'Real stock list published']) assert.equal(st.stores[0].checklist.find(c => c.label === l).ok, false, l);
});
