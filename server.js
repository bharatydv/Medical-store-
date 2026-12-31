const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const QRCode = require('qrcode');
const S = require('./lib/store'), stock = require('./lib/stock'), views = require('./lib/views');
const backup = require('./lib/backup'), { visitor } = require('./lib/visitor');
S.load();
backup.start();

const PORT = process.env.PORT || 3000;
const MIME = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const HEAD = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const sessions = new Map(), SESSION = 12 * 36e5;
let fails = [];
const setupCode = crypto.randomInt(1e7, 1e8).toString();

const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const setPassword = pw => { const salt = crypto.randomBytes(16).toString('hex'); S.db.auth = { salt, hash: hash(pw, salt) }; S.save(); };
const token = req => (req.headers.cookie || '').match(/(?:^|; )sid=([a-f0-9]{64})/)?.[1];
const authed = req => (sessions.get(token(req)) || 0) > Date.now();

function send(res, code, body, type = 'text/html; charset=utf-8', extra = {}) {
  res.writeHead(code, { ...HEAD, 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra });
  res.end(body);
}
const json = (res, code, o, extra) => send(res, code, JSON.stringify(o), 'application/json', extra);
class Bad extends Error {}

function body(req) {
  return new Promise((ok, no) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return no(new Bad('Expected JSON'));
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 12e6) { no(new Bad('That file is too large (limit 12 MB)')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString() || '{}')); } catch { no(new Bad('Invalid data')); } });
    req.on('error', no);
  });
}

function login(req, res) {
  for (const [k, t] of sessions) if (t < Date.now()) sessions.delete(k);
  const id = crypto.randomBytes(32).toString('hex');
  sessions.set(id, Date.now() + SESSION);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  json(res, 200, { ok: true }, { 'Set-Cookie': `sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION / 1000}${secure}` });
}
// Counted per visitor, so a stranger's wrong guesses cannot lock staff out.
const throttle = who => {
  fails = fails.filter(f => f.t > Date.now() - 6e5);
  if (fails.filter(f => f.who === who).length >= 10) throw new Bad('Too many wrong attempts. Try again in 10 minutes.');
};
const find = id => { const s = S.db.stores.find(x => x.id === id); if (!s) throw new Bad('Store not found'); return s; };
const str = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';

const api = {
  state: () => ({ backup: backup.status, settings: S.db.settings, stores: S.db.stores.map(s => ({ ...s, checklist: S.checklist(s, S.db.settings), age: S.ageDays(s) })) }),
  store(b) {
    const s = find(b.id), d = b.data || {};
    if (!str(d.name)) throw new Bad('Enter the pharmacy name');
    for (const k of ['name', 'authority', 'holder', 'holderAddress', 'address', 'phone', 'email', 'hours']) s[k] = str(d[k]);
    s.type = d.type === 'hospital' ? 'hospital' : 'retail';
    s.sample = !!d.sample;
    s.licences = (d.licences || []).slice(0, 10).map(l => ({ form: str(l.form, 40), number: str(l.number, 80), issued: date(l.issued), validTill: date(l.validTill) }));
    s.pharmacists = (d.pharmacists || []).slice(0, 20).map(p => ({ name: str(p.name), reg: str(p.reg, 80), council: str(p.council), qualification: str(p.qualification, 80), shift: str(p.shift, 80), onDuty: !!p.onDuty, photo: /^[a-f0-9]+\.(jpg|png|webp)$/.test(p.photo) ? p.photo : '' }));
    for (const k of ['qty', 'batch', 'expiry', 'mrp']) s.show[k] = !!d.show?.[k];
    for (const k of ['domain', 'counter', 'tested', 'inspector']) s.confirm[k] = !!d.confirm?.[k];
    S.save();
  },
  addStore(b) {
    const id = str(b.id, 40).toLowerCase();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) throw new Bad('Use only small letters, numbers and hyphens in the page address');
    if (S.db.stores.some(s => s.id === id)) throw new Bad('That page address is already used');
    if (!str(b.name)) throw new Bad('Enter the pharmacy name');
    S.db.stores.push({ ...S.blank(), id, name: str(b.name), type: b.type === 'hospital' ? 'hospital' : 'retail' });
    S.save();
  },
  deleteStore(b) {
    const s = find(b.id);
    if (S.db.stores.length === 1) throw new Bad('The website needs at least one store');
    S.db.stores.splice(S.db.stores.indexOf(s), 1);
    S.save();
  },
  settings(b) {
    let u = str(b.siteUrl);
    if (u) {
      try { const x = new URL(u); u = (x.origin + x.pathname).replace(/\/+$/, ''); } catch { throw new Bad('Enter the full website address, starting with https://'); }
      if (!/^https?:/.test(u)) throw new Bad('Enter the full website address, starting with https://');
    }
    S.db.settings = { siteUrl: u, design: [1, 2, 3].includes(+b.design) ? +b.design : 1, previewBar: !!b.previewBar };
    S.save();
  },
  parse: b => stock.parse(str(b.text, 12e6), find(b.id).type === 'hospital'),
  check: b => stock.clean([].concat(b.rows || []), find(b.id).type === 'hospital'),
  publish(b) {
    const s = find(b.id), r = stock.clean([].concat(b.rows || []), s.type === 'hospital');
    if (r.errors.length) throw new Bad(r.errors.slice(0, 5).join('. '));
    if (!r.rows.length) throw new Bad('Add at least one item before publishing');
    if (b.show) for (const k of ['qty', 'batch', 'expiry', 'mrp']) s.show[k] = !!b.show[k];
    S.publish(s, r.rows, str(b.note, 120));
  },
  photo(b) {
    const buf = Buffer.from(String(b.data || '').replace(/^data:[^,]*,/, ''), 'base64');
    const hex = buf.subarray(0, 12).toString('hex');
    const ext = hex.startsWith('ffd8ff') ? 'jpg' : hex.startsWith('89504e47') ? 'png' : hex.startsWith('52494646') && hex.endsWith('57454250') ? 'webp' : null;
    if (!ext) throw new Bad('Use a JPG, PNG or WebP photo');
    if (buf.length > 5e6) throw new Bad('The photo must be under 5 MB');
    const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    fs.mkdirSync(path.join(S.DIR, 'photos'), { recursive: true });
    fs.writeFileSync(path.join(S.DIR, 'photos', name), buf);
    return { photo: name };
  },
  password(b) {
    if (!same(hash(str(b.old), S.db.auth.salt), S.db.auth.hash)) throw new Bad('The current password is wrong');
    if (str(b.next).length < 10) throw new Bad('Use at least 10 characters');
    setPassword(str(b.next));
    sessions.clear();
  },
};

const storeUrl = (req, s) => (S.db.settings.siteUrl || `http://${req.headers.host}`) + `/s/${s.id}`;

async function handle(req, res) {
  let url, p;
  try { url = new URL(req.url, 'http://x'); p = decodeURIComponent(url.pathname); } catch { return send(res, 404, views.notFound()); }
  const q = url.searchParams;

  if (req.method === 'POST') {
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) return json(res, 403, { error: 'Wrong origin' });
    const b = await body(req), who = visitor(req), wrong = () => fails.push({ who, t: Date.now() });
    if (p === '/api/setup') {
      if (S.db.auth) throw new Bad('A password is already set');
      throttle(who);
      if (!same(str(b.code), setupCode)) { wrong(); throw new Bad('That setup code is wrong. It is shown in the server window.'); }
      if (str(b.password).length < 10) throw new Bad('Use at least 10 characters');
      setPassword(str(b.password));
      return login(req, res);
    }
    if (p === '/api/login') {
      throttle(who);
      if (!S.db.auth || !same(hash(str(b.password), S.db.auth.salt), S.db.auth.hash)) { wrong(); throw new Bad('Wrong password'); }
      return login(req, res);
    }
    if (!authed(req)) return json(res, 401, { error: 'Please sign in again' });
    if (p === '/api/logout') { sessions.delete(token(req)); return json(res, 200, { ok: true }); }
    const name = p.replace('/api/admin/', '');
    if (!p.startsWith('/api/admin/') || !Object.hasOwn(api, name)) return json(res, 404, { error: 'Not found' });
    return json(res, 200, api[name](b) || { ok: true });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');

  const m = p.match(/^\/s\/([a-z0-9-]+)(\/stock\.csv)?$/);
  if (p === '/' || m) {
    const s = p === '/' ? S.db.stores[0] : S.db.stores.find(x => x.id === m[1]);
    if (!s) return send(res, 404, views.notFound());
    if (m?.[2]) {
      return send(res, 200, stock.csv(s.stock, stock.publicCols(s)), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="${s.id}-stock-${(s.updatedAt || '').slice(0, 10)}.csv"` });
    }
    return send(res, 200, views.page(s, S.db, q, authed(req)));
  }
  if (p === '/admin') return send(res, 200, authed(req) ? views.admin() : views.login(!S.db.auth), undefined, { 'Cache-Control': 'no-store' });
  if (p.startsWith('/admin/')) {
    if (!authed(req)) return send(res, 302, '', undefined, { Location: '/admin' });
    const s = find(q.get('store'));
    if (p === '/admin/poster') return send(res, 200, views.poster(s, storeUrl(req, s), await QRCode.toString(storeUrl(req, s), { type: 'svg', errorCorrectionLevel: 'Q', margin: 4 })));
    if (p === '/admin/qr.svg') return send(res, 200, await QRCode.toString(storeUrl(req, s), { type: 'svg', errorCorrectionLevel: 'Q', margin: 4 }), 'image/svg+xml');
    if (p === '/admin/template.csv') return send(res, 200, stock.csv(s.stock.slice(0, 2)), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="stock-template.csv"' });
    if (p === '/admin/archive') {
      const e = s.log.find(l => l.file === q.get('file'));
      if (!e) return send(res, 404, views.notFound());
      return send(res, 200, fs.readFileSync(path.join(S.DIR, 'archive', s.id, e.file)), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="${s.id}-${e.file}"` });
    }
  }
  const photo = p.match(/^\/photos\/([a-f0-9]+\.(?:jpg|png|webp))$/);
  const asset = p.match(/^\/assets\/([a-z0-9-]+\.(?:css|js|svg))$/);
  const file = photo ? path.join(S.DIR, 'photos', photo[1]) : asset ? path.join(__dirname, 'public', asset[1]) : null;
  if (file && fs.existsSync(file)) return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)], photo ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {});
  send(res, 404, views.notFound());
}

const server = http.createServer((req, res) => handle(req, res).catch(e => {
  if (res.headersSent) return res.end();
  if (!(e instanceof Bad)) console.error(e);
  json(res, e instanceof Bad ? 400 : 500, { error: e instanceof Bad ? e.message : 'Something went wrong on the server' });
}));
server.listen(PORT, process.env.HOST, () => {
  console.log(`\n  Website:  http://localhost:${PORT}\n  Admin:    http://localhost:${PORT}/admin`);
  if (!S.db.auth) console.log(`\n  First-time setup code: ${setupCode}\n  Enter it at /admin to choose your password.`);
  console.log('');
  // start.bat sets this so the browser opens only once the server is ready.
  if (process.env.OPEN_BROWSER && process.platform === 'win32') require('child_process').exec(`start "" http://localhost:${PORT}`);
});
