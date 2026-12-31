// Writes the public pages to docs/ for GitHub Pages. Nothing from admin is included.
const fs = require('fs'), path = require('path');
const S = require('./lib/store'), stock = require('./lib/stock'), views = require('./lib/views');
S.load();
const OUT = process.env.EXPORT_DIR || path.join(__dirname, 'docs');
const { siteUrl } = S.db.settings;
const cname = path.join(OUT, 'CNAME'), domain = fs.existsSync(cname) ? fs.readFileSync(cname) : null;

const write = (name, data) => { const f = path.join(OUT, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
// GitHub serves the site from a sub-folder, so links must not start at the domain root.
const links = (html, root) => html
  .replace(/(href|action)="\/s\/([a-z0-9-]+)(?=["#?])/g, (_, a, id) => `${a}="${root}s/${id}/`)
  .replace(/(href|src|action)="\/(?!\/)/g, (_, a) => `${a}="${root}`);

fs.rmSync(OUT, { recursive: true, force: true });
write('.nojekyll', '');
if (domain) write('CNAME', domain);
for (const f of ['base.css', 'admin.css', `d${S.db.settings.design}.css`, 'site.js', 'hi.js', 'icon.svg']) write(`assets/${f}`, fs.readFileSync(path.join(__dirname, 'public', f)));
S.db.stores.forEach((s, i) => {
  const html = views.page(s, S.db, new URLSearchParams(), false, true);
  if (!i) write('index.html', links(html, './'));
  write(`s/${s.id}/index.html`, links(html, '../../'));
  write(`s/${s.id}/stock.csv`, stock.csv(s.stock, stock.publicCols(s)));
  for (const p of [...s.pharmacists, ...s.shopPhotos]) if (p.photo) write(`photos/${p.photo}`, fs.readFileSync(path.join(S.DIR, 'photos', p.photo)));
});
// Read by the weekly reminder in .github/workflows.
write('status.json', JSON.stringify(S.db.stores.map(s => ({ id: s.id, sample: s.sample, updatedAt: s.updatedAt }))));
write('404.html', links(views.notFound(), (siteUrl ? new URL(siteUrl).pathname.replace(/\/$/, '') : '') + '/'));
console.log(`Public pages written for ${S.db.stores.length} store(s).`);
if (S.db.stores.some(s => s.sample)) console.log('Note: at least one store still shows sample data.');
