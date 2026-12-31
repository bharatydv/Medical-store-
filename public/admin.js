{
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const post = async (url, body = {}) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const o = await r.json();
    if (r.status === 401 && $('#app')) { alert('Your session has ended. Please sign in again.'); location.reload(); }
    if (!r.ok) throw new Error(o.error);
    return o;
  };

  const login = $('#login');
  if (login) login.addEventListener('submit', async e => {
    e.preventDefault();
    try { await post(login.dataset.setup ? '/api/setup' : '/api/login', Object.fromEntries(new FormData(login))); location.reload(); }
    catch (x) { $('.err').textContent = x.message; }
  });

  if ($('#app')) {
    const TABS = [['checklist', 'Checklist'], ['details', 'Pharmacy and licence'], ['pharmacists', 'Pharmacists'], ['stock', 'Weekly stock'], ['poster', 'Counter QR'], ['website', 'Website and design']];
    const COLS = [['name', 'Brand name'], ['generic', 'Generic name'], ['manufacturer', 'Manufacturer'], ['type', 'Type'], ['status', 'Status'], ['qty', 'Quantity'], ['batch', 'Batch'], ['expiry', 'Expiry (YYYY-MM)'], ['mrp', 'MRP'], ['ptr', 'PTR'], ['ptc', 'PTC']];
    const OPTS = { type: ['Medicine', 'Medical device', 'Nutraceutical'], status: ['Available', 'Low stock', 'Out of stock'] };
    let st, id, tab = 'checklist', s, dirty = false, rows = [], msgs = null, find = '', shown = 50;
    const when = v => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
    const toast = (t, bad) => { const n = $('#toast'); n.textContent = t; n.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => { n.className = ''; }, bad ? 7000 : 3500); };
    const safe = () => !dirty || confirm('You have changes that are not saved. Leave them?');
    const refresh = async () => { st = await post('/api/admin/state'); pick(id); };
    const pick = i => { s = st.stores.find(x => x.id === i) || st.stores[0]; id = s.id; rows = s.stock.map(r => ({ ...r })); msgs = null; dirty = false; find = ''; shown = 50; draw(); };
    const mark = () => { dirty = true; $$('.unsaved').forEach(n => { n.hidden = false; }); };

    const field = (l, path, v, o = {}) => `<label class="${o.wide ? 'wide' : ''}">${l}${o.area ? `<textarea data-f="${path}" rows="${o.area}">${esc(v)}</textarea>` : `<input data-f="${path}" type="${o.type || 'text'}" value="${esc(v)}">`}${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
    const check = (l, path, v) => `<label class="check"><input type="checkbox" data-f="${path}"${v ? ' checked' : ''}><span>${l}</span></label>`;
    const bar = (l = 'Save changes', a = 'save') => `<div class="savebar"><button class="main" data-a="${a}">${l}</button><span class="unsaved"${dirty ? '' : ' hidden'}>Changes not saved yet</span></div>`;

    const V = {
      checklist() {
        const c = s.checklist, ok = c.filter(x => x.ok).length, left = c.filter(x => !x.ok), item = x => `<li class="${x.ok ? 'ok' : ''}"><button data-tab="${x.tab}"><b>${x.label}</b><span>${x.ok ? 'Done' : 'To do'}</span>${x.hint && !x.ok ? `<small>${esc(x.hint)}</small>` : ''}</button></li>`;
        return `<h2>${left.length ? `${left.length} thing${left.length === 1 ? '' : 's'} left to do` : 'Everything on the checklist is done'}</h2><div class="meter"><i style="width:${ok / c.length * 100}%"></i></div><p>${ok} of ${c.length} done. This follows the reported checklist for Circular FSDA/OC/2026-27/3208. It is not legal confirmation, so check the format with your district Drug Inspector.</p>
        ${[...new Set(c.map(x => x.group))].map(g => `<h3>${g}</h3><ul class="todo">${c.filter(x => x.group === g).map(item).join('')}</ul>`).join('')}`;
      },
      details: () => `<h2>Pharmacy and licence</h2><p>Copy these exactly as printed on the drug licence.</p>
        <div class="grid">${field('Registered pharmacy name', 'name', s.name, { wide: 1 })}
        <label>Store type<select data-f="type"><option value="retail"${s.type === 'retail' ? ' selected' : ''}>Retail medical store</option><option value="hospital"${s.type === 'hospital' ? ' selected' : ''}>Hospital or in-patient pharmacy</option></select><small>Hospital adds the public PTR and PTC price table.</small></label>
        ${field('Issuing authority', 'authority', s.authority)}${field("Licence holder's name", 'holder', s.holder)}${field("Licence holder's address", 'holderAddress', s.holderAddress, { area: 2 })}${field('Licensed premises address', 'address', s.address, { area: 2 })}${field('Opening hours', 'hours', s.hours, { area: 2 })}${field('Phone', 'phone', s.phone, { type: 'tel' })}${field('Email', 'email', s.email, { type: 'email' })}</div>
        <h3>Drug licences</h3>${s.licences.map((l, i) => `<fieldset><div class="grid four">${field('Form', `licences.${i}.form`, l.form)}${field('Licence number', `licences.${i}.number`, l.number)}${field('Issue date', `licences.${i}.issued`, l.issued, { type: 'date' })}${field('Valid till', `licences.${i}.validTill`, l.validTill, { type: 'date' })}</div><button data-a="del" data-l="licences" data-i="${i}">Remove licence</button></fieldset>`).join('')}<button data-a="addLicence">Add a licence</button>
        <h3>Sample notice</h3>${check('This store still shows sample data. Untick once every detail is real.', 'sample', s.sample)}${bar()}`,
      pharmacists: () => `<h2>Registered pharmacists</h2><p>Update this the same day a pharmacist changes. Ask each pharmacist before publishing their photo.</p>
        ${s.pharmacists.map((p, i) => `<fieldset><div class="ph"><div class="pic">${p.photo ? `<img src="/photos/${esc(p.photo)}" alt="Current photo">` : '<span>No photo</span>'}</div><label>Photograph<input type="file" accept="image/jpeg,image/png,image/webp" data-photo="${i}"><small>Clear, recent, face visible. JPG, PNG or WebP under 5 MB.</small></label></div>
        <div class="grid">${field('Full name', `pharmacists.${i}.name`, p.name)}${field('Registration number', `pharmacists.${i}.reg`, p.reg)}${field('Registered with', `pharmacists.${i}.council`, p.council)}${field('Qualification', `pharmacists.${i}.qualification`, p.qualification)}${field('Shift', `pharmacists.${i}.shift`, p.shift)}</div>${check('Currently appointed for duty', `pharmacists.${i}.onDuty`, p.onDuty)}<button data-a="del" data-l="pharmacists" data-i="${i}">Remove pharmacist</button></fieldset>`).join('')}<button data-a="addPharmacist">Add a pharmacist</button>${bar()}`,
      stock: () => `<h2>Weekly stock</h2><p>${s.updatedAt ? `Last published ${when(s.updatedAt)}. Publish again by ${when(Date.parse(s.updatedAt) + 7 * 864e5)}.` : 'Nothing published yet.'}</p>
        <fieldset><h3>1. Bring in your list</h3><p>In Excel, choose Save As, then CSV. You can also copy the cells and paste them below. The first row must be headings. This replaces the draft below, not the public list. <a href="/admin/template.csv?store=${id}">Download a template</a></p>
        <label>CSV file<input type="file" id="file" accept=".csv,.txt,.tsv,text/csv"></label><label>Or paste from Excel<textarea id="paste" rows="3"></textarea></label><button data-a="paste">Use pasted rows</button></fieldset>
        <div id="msgs">${notes()}</div>
        <fieldset><h3>2. Check the draft</h3><div class="row"><label>Find an item<input type="search" id="find" value="${esc(find)}"></label><button data-a="addRow">Add an item</button></div><div id="grid">${grid()}</div></fieldset>
        <fieldset><h3>3. Publish</h3><p>This puts the list on the website, sets the "Last updated" date to now and saves a dated copy. If nothing changed this week, check the shelves and publish the same list again.</p><p>If your website is on GitHub Pages, double-click <b>publish-website.bat</b> afterwards. The public site does not change until you do.</p><label>Note for your own records (optional)<input id="note" maxlength="120"></label>${bar('Publish stock list', 'publish')}</fieldset>
        <fieldset><h3>Columns shown to the public</h3>${check('Quantity', 'show.qty', s.show.qty)}${check('Batch number', 'show.batch', s.show.batch)}${check('Expiry', 'show.expiry', s.show.expiry)}${check('MRP', 'show.mrp', s.show.mrp)}<button data-a="saveShow">Save columns</button></fieldset>
        <h3>Dated copies</h3><p>Keep these as proof of weekly updates. The files are in the data/archive folder on the server.</p><table><thead><tr><th>Published</th><th>Items</th><th>Note</th><th>File</th></tr></thead><tbody>${s.log.map(l => `<tr><td>${when(l.at)}</td><td>${l.count}</td><td>${esc(l.note)}</td><td><a href="/admin/archive?store=${id}&file=${encodeURIComponent(l.file)}">Download</a></td></tr>`).join('')}</tbody></table>`,
      poster: () => `<h2>Counter QR code</h2><p>Print this and fix it where customers can see it at the billing counter.</p>${/^https:/.test(st.settings.siteUrl) ? '' : '<p class="warn">Set your https:// website address under "Website and design" before printing. Until then this code only works on this computer.</p>'}
        <img class="qr" src="/admin/qr.svg?store=${id}&t=${Date.now()}" alt="QR code for this store's page"><p><b>${esc(st.settings.siteUrl || location.origin)}/s/${id}</b></p><p><a class="main btn" href="/admin/poster?store=${id}" target="_blank">Open the A4 poster</a> <a class="btn" href="/admin/qr.svg?store=${id}" download="qr-${id}.svg">Download QR only</a></p>
        <h3>Confirm when done</h3>${check('The QR code and website address are displayed at the billing counter', 'confirm.counter', s.confirm.counter)}${check('I tested the QR code on more than one phone', 'confirm.tested', s.confirm.tested)}${bar()}`,
      website: () => `<h2>Website and design</h2><fieldset><h3>All stores</h3><label>Website address<input id="siteUrl" value="${esc(st.settings.siteUrl)}" placeholder="https://your-domain.in"><small>Used in the QR code. Changing it later breaks posters you already printed.</small></label>
        <div class="designs" role="radiogroup" aria-label="Design">${[['Shopfront', 'Warm, illustrated and familiar'], ['Register', 'Plain, ruled and formal'], ['3D pack', 'Modern, with a medicine pack you can turn']].map(([n, t], i) => `<label class="d${i + 1}"><input type="radio" name="design" value="${i + 1}"${st.settings.design === i + 1 ? ' checked' : ''}><i></i><b>${n}</b><small>${t}</small><a href="/s/${id}?d=${i + 1}" target="_blank">Preview</a></label>`).join('')}</div>
        <label class="check"><input type="checkbox" id="previewBar"${st.settings.previewBar ? ' checked' : ''}><span>Show the design switcher on the public site. Turn this off before you go live.</span></label>${bar('Save website settings', 'settings')}</fieldset>
        <fieldset><h3>Confirm for ${esc(s.name)}</h3>${check("The domain is registered in the pharmacy or owner's name", 'confirm.domain', s.confirm.domain)}${check('The district Drug Inspector has confirmed the format', 'confirm.inspector', s.confirm.inspector)}<button data-a="settings">Save</button></fieldset>
        <fieldset><h3>Backups</h3>${st.backup.error ? `<p class="errs">${esc(st.backup.error)}</p>` : ''}<p>${st.backup.last ? `Last automatic backup: ${esc(st.backup.last)}.` : 'No backup yet.'} The server makes one each day and keeps the latest 30. Copy the backups folder to another computer or drive too, in case this server's disk fails.</p></fieldset>
        <fieldset><h3>Add another licensed store</h3><div class="grid">${'<label>Pharmacy name<input id="newName"></label><label>Page address<input id="newId" placeholder="gomti-nagar"><small>Permanent, because the QR code uses it.</small></label><label>Store type<select id="newType"><option value="retail">Retail medical store</option><option value="hospital">Hospital or in-patient pharmacy</option></select></label>'}</div><button data-a="addStore">Add store</button></fieldset>
        <fieldset><h3>Remove this store</h3><p>Removes ${esc(s.name)} from the website. Its dated stock copies stay on the server.</p><button class="danger" data-a="deleteStore">Remove ${esc(s.name)}</button></fieldset>
        <fieldset><h3>Change password</h3><div class="grid"><label>Current password<input type="password" id="old" autocomplete="current-password"></label><label>New password<input type="password" id="next" autocomplete="new-password"><small>At least 10 characters.</small></label></div><button data-a="password">Change password</button></fieldset>`,
    };
    const notes = () => {
      if (!msgs) return '';
      const l = (a, t, c) => a.length ? `<div class="${c}"><b>${a.length} ${t}</b><ul>${a.slice(0, 30).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${a.length > 30 ? `<p>and ${a.length - 30} more</p>` : ''}</div>` : '';
      return `<p role="status">${msgs.text}</p>${l(msgs.errors, 'to fix', 'errs')}${l(msgs.warnings, 'to check', 'warn')}`;
    };
    const grid = () => {
      const f = find.toLowerCase(), hit = rows.map((r, i) => [r, i]).filter(([r]) => !f || `${r.name} ${r.generic} ${r.manufacturer}`.toLowerCase().includes(f));
      return `<p>${hit.length} of ${rows.length} items</p><div class="scroll"><table class="edit"><thead><tr>${COLS.map(c => `<th>${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>${hit.slice(0, shown).map(([r, i]) => `<tr>${COLS.map(([k, l]) => `<td class="${k}">${OPTS[k] ? `<select aria-label="${l}" data-r="${i}" data-k="${k}">${OPTS[k].map(o => `<option${o === r[k] ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<input aria-label="${l}" data-r="${i}" data-k="${k}" value="${esc(r[k])}">`}</td>`).join('')}<td><button data-a="delRow" data-i="${i}">Remove</button></td></tr>`).join('')}</tbody></table></div>${hit.length > shown ? '<button data-a="more">Show 50 more</button>' : ''}`;
    };

    const draw = () => {
      $('#app').innerHTML = `<header><b>Store admin</b><label>Store<select id="store">${st.stores.map(x => `<option value="${x.id}"${x.id === id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><a href="/s/${id}" target="_blank">View website</a><button data-a="logout">Sign out</button></header>
      <div class="body"><nav>${TABS.map(([k, l]) => `<button data-tab="${k}"${k === tab ? ' aria-current="page"' : ''}>${l}</button>`).join('')}</nav><main>${s.age !== null && s.age >= 6 ? `<p class="errs"><b>${s.age >= 7 ? 'Weekly stock update is overdue.' : 'Weekly stock update is due tomorrow.'}</b> Last published ${s.age} days ago.</p>` : ''}${V[tab]()}</main></div>`;
    };
    const saveStore = async () => { await post('/api/admin/store', { id, data: s }); await refresh(); toast('Saved'); };
    const take = async text => {
      const r = await post('/api/admin/parse', { id, text });
      if (r.rows.length) { rows = r.rows; dirty = true; }
      msgs = { ...r, text: r.rows.length ? `${r.rows.length} items read into the draft. Columns found: ${r.columns.join(', ')}. Not public until you publish.` : 'No items were read. Your draft has not changed.' };
      find = ''; shown = 50; draw();
      $('#msgs').scrollIntoView({ block: 'center' });
    };

    const A = {
      save: saveStore,
      async saveShow() { const keep = rows, d = JSON.stringify(rows) !== JSON.stringify(s.stock), m = msgs; await saveStore(); if (d) { rows = keep; msgs = m; dirty = true; draw(); } },
      async publish() {
        const c = await post('/api/admin/check', { id, rows });
        if (c.errors.length) { msgs = { ...c, text: 'Not published. Fix these first.' }; const d = dirty; draw(); dirty = d; $('#msgs').scrollIntoView({ block: 'center' }); return; }
        if (c.warnings.length && !confirm(`${c.warnings.length} thing(s) to check:\n\n${c.warnings.slice(0, 8).join('\n')}\n\nPublish anyway?`)) { msgs = { ...c, text: 'Not published.' }; draw(); return; }
        await post('/api/admin/publish', { id, rows, show: s.show, note: $('#note').value }); await refresh(); toast('Stock list published and dated copy saved');
      },
      paste: () => take($('#paste').value),
      addRow() { rows.unshift({ name: '', generic: '', manufacturer: '', type: 'Medicine', status: 'Available', qty: '', batch: '', expiry: '', mrp: '', ptr: '', ptc: '' }); find = $('#find').value = ''; $('#grid').innerHTML = grid(); mark(); $('#grid input').focus(); },
      delRow(b) { rows.splice(+b.dataset.i, 1); $('#grid').innerHTML = grid(); mark(); },
      more() { shown += 50; $('#grid').innerHTML = grid(); },
      del(b) { if (!confirm('Remove this entry?')) return; s[b.dataset.l].splice(+b.dataset.i, 1); dirty = true; draw(); },
      addLicence() { s.licences.push({ form: 'Form 21', number: '', issued: '', validTill: '' }); dirty = true; draw(); },
      addPharmacist() { s.pharmacists.push({ name: '', reg: '', council: 'UP State Pharmacy Council', qualification: '', shift: '', onDuty: true, photo: '' }); dirty = true; draw(); },
      // Saves everything on this page, so neither button discards the other section.
      async settings() { await post('/api/admin/settings', st.settings); await post('/api/admin/store', { id, data: s }); await refresh(); toast('Website settings saved'); },
      async addStore() { if (!safe()) return; const n = $('#newId').value.trim().toLowerCase(); await post('/api/admin/addStore', { id: n, name: $('#newName').value, type: $('#newType').value }); id = n; tab = 'checklist'; await refresh(); toast('Store added'); },
      async deleteStore() { if (!safe() || !confirm(`Remove ${s.name} from the website? Its QR code will stop working.`)) return; await post('/api/admin/deleteStore', { id }); tab = 'checklist'; await refresh(); toast('Store removed'); },
      async password() { if (!safe()) return; await post('/api/admin/password', { old: $('#old').value, next: $('#next').value }); alert('Password changed. Please sign in again.'); dirty = false; location.reload(); },
      async logout() { if (!safe()) return; dirty = false; await post('/api/logout'); location.reload(); },
    };
    document.addEventListener('click', async e => {
      const t = e.target.closest('[data-tab]'), b = e.target.closest('[data-a]');
      if (t) { if (safe()) { tab = t.dataset.tab; if (dirty) await refresh(); else draw(); scrollTo(0, 0); } }
      if (b) { b.disabled = true; try { await A[b.dataset.a](b); } catch (x) { toast(x.message, true); } b.disabled = false; }
    });
    document.addEventListener('input', e => {
      const n = e.target;
      if (n.dataset.f) { const p = n.dataset.f.split('.'), k = p.pop(); p.reduce((o, x) => o[x], s)[k] = n.type === 'checkbox' ? n.checked : n.value; mark(); }
      if (n.id === 'siteUrl') { st.settings.siteUrl = n.value; mark(); }
      if (n.name === 'design') { st.settings.design = +n.value; mark(); }
      if (n.id === 'previewBar') { st.settings.previewBar = n.checked; mark(); }
      if (n.dataset.k) { rows[n.dataset.r][n.dataset.k] = n.value; mark(); }
      if (n.id === 'find') { find = n.value; shown = 50; $('#grid').innerHTML = grid(); }
    });
    document.addEventListener('change', async e => {
      const n = e.target;
      try {
        if (n.id === 'store') { if (safe()) { id = n.value; await refresh(); } else n.value = id; }
        if (n.id === 'file' && n.files[0]) {
          const buf = await n.files[0].arrayBuffer();
          let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
          if (text.startsWith('PK')) throw new Error('That is an Excel file. In Excel choose Save As, then CSV, and upload that.');
          await take(text);
        }
        if (n.dataset.photo && n.files[0]) {
          const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(n.files[0]); });
          s.pharmacists[n.dataset.photo].photo = (await post('/api/admin/photo', { data })).photo; dirty = true; draw(); toast('Photo added. Save changes to publish it.');
        }
      } catch (x) { toast(x.message, true); }
    });
    addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
    refresh().catch(x => { $('#app').textContent = x.message; });
  }
}
