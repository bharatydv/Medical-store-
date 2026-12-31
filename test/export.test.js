const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
test('export holds only public pages, with links that work in a sub-folder', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medexport-')), out = path.join(dir, 'docs');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, ['export.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATA_DIR: path.join(dir, 'data'), EXPORT_DIR: out } });
  for (const f of ['index.html', 's/main/index.html', 's/hospital/index.html']) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    assert.doesNotMatch(html, /(href|src|action)="\/(?!\/)/); assert.doesNotMatch(html, /Staff sign in|class="designs"/);
    for (const [, u] of html.matchAll(/(?:href|src)="(\.[^"#?]*)/g)) assert.ok(fs.existsSync(path.join(out, path.dirname(f), u)), `${f} -> ${u}`);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(out, 's/main/stock.csv'), 'utf8').split('\n')[0], /PTR|PTC|Batch/);
  assert.ok(!fs.existsSync(path.join(out, 'db.json')));
});
