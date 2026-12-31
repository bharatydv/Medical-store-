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
    let me = { owner: true };
    const TABS = [['checklist', 'Checklist'], ['alerts', 'Alerts'], ['details', 'Pharmacy and licence'], ['pharmacists', 'Pharmacists'], ['stock', 'Weekly stock'], ['notices', 'Hours and notices'], ['more', 'Services and help'], ['poster', 'Counter QR'], ['website', 'Website and design']];
    const COLS = [['name', 'Brand name'], ['generic', 'Generic name'], ['manufacturer', 'Manufacturer'], ['type', 'Type'], ['status', 'Status'], ['qty', 'Quantity'], ['batch', 'Batch'], ['expiry', 'Expiry (YYYY-MM)'], ['mrp', 'MRP'], ['ptr', 'PTR'], ['ptc', 'PTC'], ['min', 'Minimum'], ['rx', 'Schedule'], ['jan', 'Low-cost generic']];
    const OPTS = { rx: ['', 'H', 'H1', 'X'], jan: ['', 'Yes'], type: ['Medicine', 'Medical device', 'Nutraceutical'], status: ['Available', 'Low stock', 'Out of stock'] };
    let st, id, tab = 'checklist', s, dirty = false, rows = [], msgs = null, fileMs = null, find = '', shown = 50;
    const when = v => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
    const toast = (t, bad) => { const n = $('#toast'); n.textContent = t; n.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => { n.className = ''; }, bad ? 7000 : 3500); };
    const safe = () => !dirty || confirm('You have changes that are not saved. Leave them?');
    const refresh = async () => { st = await post('/api/admin/state'); me = st.me; if (!me.owner && !['stock', 'alerts'].includes(tab)) tab = 'stock'; pick(id); };
    const pick = i => { s = st.stores.find(x => x.id === i) || st.stores[0]; id = s.id; rows = s.stock.map(r => ({ ...r })); msgs = null; fileMs = null; dirty = false; find = ''; shown = 50; draw(); };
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
        ${field('Issuing authority', 'authority', s.authority)}${field("Licence holder's name", 'holder', s.holder)}${field("Licence holder's address", 'holderAddress', s.holderAddress, { area: 2 })}${field('Licensed premises address', 'address', s.address, { area: 2 })}${field('Opening hours', 'hours', s.hours, { area: 2, hint: 'Used only if the daily times under "Hours and notices" are empty.' })}${field('Phone', 'phone', s.phone, { type: 'tel' })}${field('WhatsApp number', 'whatsapp', s.whatsapp, { type: 'tel', hint: 'Shown to the public. Adds an "Ask on WhatsApp" link to every medicine. Leave empty to hide it.' })}${field('Email', 'email', s.email, { type: 'email' })}</div>
        <h3>Drug licences</h3>${s.licences.map((l, i) => `<fieldset><div class="grid four">${field('Form', `licences.${i}.form`, l.form)}${field('Licence number', `licences.${i}.number`, l.number)}${field('Issue date', `licences.${i}.issued`, l.issued, { type: 'date' })}${field('Valid till', `licences.${i}.validTill`, l.validTill, { type: 'date' })}</div><button data-a="del" data-l="licences" data-i="${i}">Remove licence</button></fieldset>`).join('')}<button data-a="addLicence">Add a licence</button>
        <h3>Sample notice</h3>${check('This store still shows sample data. Untick once every detail is real.', 'sample', s.sample)}${bar()}`,
      alerts() {
        const a = s.alerts, group = (t, f) => { const l = a.expiry.filter(f); return l.length ? `<h4>${t} (${l.length})</h4><div class="scroll"><table><thead><tr><th>Item</th><th>Batch</th><th>Quantity</th><th>Expiry</th><th>Days left</th></tr></thead><tbody>${l.map(r => `<tr><td><b>${esc(r.name)}</b><br>${esc(r.manufacturer)}</td><td>${esc(r.batch)}</td><td>${esc(r.qty)}</td><td>${esc(r.expiry)}</td><td>${r.days < 0 ? 'Expired' : r.days}</td></tr>`).join('')}</tbody></table></div>` : ''; };
        return `<h2>Alerts</h2><p>Worked out from the last published stock list. Customers cannot see this page.</p>
        <fieldset><h3>Drug licences</h3>${a.licences.length ? a.licences.map(l => `<p class="errs"><b>${esc(l.form)} ${esc(l.number)}</b> ${l.days < 0 ? 'has passed its validity date' : `is valid for ${l.days} more day${l.days === 1 ? '' : 's'}`} (${esc(l.validTill)}).</p>`).join('') : '<p>No licence reaches its validity date in the next 90 days.</p>'}</fieldset>
        <fieldset><h3>Expiry in the next 90 days</h3>${a.expiry.length ? group('Expired, remove from the shelf', r => r.days < 0) + group('Within 30 days', r => r.days >= 0 && r.days <= 30) + group('31 to 60 days', r => r.days > 30 && r.days <= 60) + group('61 to 90 days', r => r.days > 60) : '<p>Nothing expires in the next 90 days.</p>'}</fieldset>
        <fieldset><h3>Low stock</h3><p>Items at or below their minimum, or marked low or out of stock. Set a minimum for each item in the last column of the stock draft${me.owner ? ', or one for all items here' : ''}.</p>${me.owner ? `<div class="row">${field('Minimum for items without their own', 'minDefault', s.minDefault)}<button data-a="save">Save</button></div>` : ''}
        ${a.low.length ? `<div class="scroll"><table><thead><tr><th>Item</th><th>Manufacturer</th><th>In stock</th><th>Minimum</th></tr></thead><tbody>${a.low.map(r => `<tr><td><b>${esc(r.name)}</b><br>${esc(r.generic)}</td><td>${esc(r.manufacturer)}</td><td>${esc(r.qty)}</td><td>${esc(r.min)}</td></tr>`).join('')}</tbody></table></div>` : '<p>No items are low.</p>'}<p><a class="btn" href="/admin/reorder?store=${id}" target="_blank">Print the reorder list</a></p></fieldset>
        <fieldset><h3>Inspection report</h3><p>Licence, pharmacists and the history of weekly updates on one printable page.</p><a class="btn" href="/admin/report?store=${id}" target="_blank">Open the report</a></fieldset>`;
      },
      notices: () => `<h2>Hours and notices</h2><fieldset><h3>Opening times</h3><p>The website uses these to show "Open now" or "Closed now". For 24 hours, enter the same time twice. If you close after midnight, enter that closing time.</p>
        ${[1, 2, 3, 4, 5, 6, 0].map(d => `<div class="day"><b>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}</b>${field('Opens', `week.${d}.open`, s.week[d].open, { type: 'time' })}${field('Closes', `week.${d}.close`, s.week[d].close, { type: 'time' })}${check('Closed', `week.${d}.closed`, s.week[d].closed)}</div>`).join('')}<button data-a="copyDay">Copy Monday to every day</button></fieldset>
        <fieldset><h3>Holidays</h3><p>Shown from 14 days before.</p>${s.holidays.map((h, i) => `<div class="row">${field('Date', `holidays.${i}.date`, h.date, { type: 'date' })}${field('Reason', `holidays.${i}.reason`, h.reason)}<button data-a="del" data-l="holidays" data-i="${i}">Remove</button></div>`).join('')}<button data-a="addHoliday">Add a holiday</button></fieldset>
        <fieldset><h3>Notices</h3><p>For health camps, recall alerts and other news. They appear at the top of the website.</p>${s.notices.map((n, i) => `<div class="note"><div class="grid">${field('Notice', `notices.${i}.text`, n.text, { area: 2 })}${field('Same notice in Hindi (optional)', `notices.${i}.hi`, n.hi, { area: 2 })}${field('Hide after (optional)', `notices.${i}.until`, n.until, { type: 'date' })}</div>${check('Urgent, show in red', `notices.${i}.urgent`, n.urgent)}<button data-a="del" data-l="notices" data-i="${i}">Remove notice</button></div>`).join('')}<button data-a="addNotice">Add a notice</button></fieldset>${bar()}`,
      more: () => `<h2>Services and help</h2><p>Anything left empty stays hidden on the website.</p>
        <fieldset><h3>Services</h3>${field('One service on each line', 'services', s.services, { area: 5, hint: 'For example: BP check. List only services you are permitted to offer.' })}</fieldset>
        <fieldset><h3>Shop photos</h3><p>Up to 6, such as the shop front and counter. Avoid showing customers or prescriptions.</p>${s.shopPhotos.map((p, i) => `<div class="ph"><div class="pic"><img src="/photos/${esc(p.photo)}" alt="Shop photo ${i + 1}"></div>${field('Caption', `shopPhotos.${i}.caption`, p.caption)}<button data-a="del" data-l="shopPhotos" data-i="${i}">Remove</button></div>`).join('')}${s.shopPhotos.length < 6 ? '<label>Add a photo<input type="file" accept="image/jpeg,image/png,image/webp" id="shopPhoto"></label>' : ''}</fieldset>
        <fieldset><h3>Help and complaints</h3><div class="grid">${field('Contact person at your store', 'helpName', s.helpName)}${field('Phone for complaints', 'helpPhone', s.helpPhone, { type: 'tel' })}${field('Email for complaints', 'helpEmail', s.helpEmail, { type: 'email' })}${field('Name of the official helpline', 'officialName', s.officialName, { hint: 'For example: FSDA helpline' })}${field('Official helpline number', 'officialPhone', s.officialPhone, { type: 'tel', hint: 'Get the current number from your Drug Inspector.' })}</div></fieldset>${bar()}`,
      pharmacists: () => `<h2>Registered pharmacists</h2><p>Update this the same day a pharmacist changes. Ask each pharmacist before publishing their photo.</p>
        ${s.pharmacists.map((p, i) => `<fieldset><div class="ph"><div class="pic">${p.photo ? `<img src="/photos/${esc(p.photo)}" alt="Current photo">` : '<span>No photo</span>'}</div><label>Photograph<input type="file" accept="image/jpeg,image/png,image/webp" data-photo="${i}"><small>Clear, recent, face visible. JPG, PNG or WebP.</small></label></div>
        <div class="grid">${field('Full name', `pharmacists.${i}.name`, p.name)}${field('Registration number', `pharmacists.${i}.reg`, p.reg)}${field('Registered with', `pharmacists.${i}.council`, p.council)}${field('Qualification', `pharmacists.${i}.qualification`, p.qualification)}${field('Shift', `pharmacists.${i}.shift`, p.shift)}</div>${check('Currently appointed for duty', `pharmacists.${i}.onDuty`, p.onDuty)}<button data-a="del" data-l="pharmacists" data-i="${i}">Remove pharmacist</button></fieldset>`).join('')}<button data-a="addPharmacist">Add a pharmacist</button>${bar()}`,
      stock: () => `<h2>Weekly stock</h2><p>${s.updatedAt ? `Last published ${when(s.updatedAt)}. Publish again by ${when(Date.parse(s.updatedAt) + 7 * 864e5)}.` : 'Nothing published yet.'}</p>
        <fieldset><h3>1. Bring in your list</h3><p>Upload an Excel (.xlsx) or CSV file, or copy the cells and paste them below. It needs a row of headings. This replaces the draft below, not the public list. <a href="/admin/template.csv?store=${id}">Download a template</a></p>
        ${s.waiting ? `<p class="warn">New file from your billing software: <b>${esc(s.waiting)}</b> <button data-a="importFile">Load it into the draft</button></p>` : ''}${s.importError ? `<p class="errs">Automatic import stopped. ${esc(s.importError)}</p>` : ''}<label>Excel or CSV file<input type="file" id="file" accept=".xlsx,.csv,.txt,.tsv,text/csv"></label><label>Or paste from Excel<textarea id="paste" rows="3"></textarea></label><button data-a="paste">Use pasted rows</button></fieldset>
        <div id="msgs">${notes()}</div>
        <fieldset><h3>2. Check the draft</h3><p>Choose schedule H, H1 or X to show "Prescription needed" on the website. Labels and minimums are remembered by medicine name for your next upload.</p><div class="row"><label>Find an item<input type="search" id="find" value="${esc(find)}"></label><button data-a="addRow">Add an item</button></div><div id="grid">${grid()}</div></fieldset>
        <fieldset><h3>3. Publish</h3><p>This puts the list on the website, sets the "Last updated" date to now and saves a dated copy. If nothing changed this week, check the shelves and publish the same list again.</p>${st.live.available ? '<p>Then press <b>Update public website</b> at the top. The public site does not change until you do.</p>' : ''}<label>Note for your own records (optional)<input id="note" maxlength="120"></label>${bar('Publish stock list', 'publish')}</fieldset>
        ${me.owner ? `<fieldset><h3>Billing software</h3><p>Set Marg, Tally or other software to export stock as Excel or CSV into this folder:</p><p><code>${esc(s.importFolder)}</code></p>${check('Publish new files automatically. Each file is checked first. If it has errors, or far fewer items than now, it waits for you.', 'autoImport', s.autoImport)}<button data-a="saveShow">Save</button></fieldset>
        <fieldset><h3>Columns shown to the public</h3>${check('Quantity', 'show.qty', s.show.qty)}${check('Batch number', 'show.batch', s.show.batch)}${check('Expiry', 'show.expiry', s.show.expiry)}${check('MRP', 'show.mrp', s.show.mrp)}<button data-a="saveShow">Save columns</button></fieldset>` : passwordBox()}
        <h3>Dated copies</h3><p>Keep these as proof of weekly updates. The files are in the data/archive folder on the server.</p><table><thead><tr><th>Published</th><th>Items</th><th>By</th><th>Note</th><th>File</th></tr></thead><tbody>${s.log.map(l => `<tr><td>${when(l.at)}</td><td>${l.count}</td><td>${esc(l.by)}</td><td>${esc(l.note)}</td><td><a href="/admin/archive?store=${id}&file=${encodeURIComponent(l.file)}">Download</a></td></tr>`).join('')}</tbody></table>`,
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
        <fieldset><h3>Staff logins</h3><p>Staff can update stock and see alerts. They cannot change licence details, pharmacists or website settings.</p>${st.users.map((n, i) => `<div class="row"><b class="grow">${esc(n)}</b><button data-a="removeUser" data-i="${i}">Remove</button></div>`).join('')}<div class="grid"><label>Staff name<input id="userName" autocomplete="off"></label><label>Password for them<input type="password" id="userPass" autocomplete="new-password"><small>At least 10 characters.</small></label></div><button data-a="addUser">Add staff login</button></fieldset>
        ${passwordBox()}`,
    };
    const passwordBox = () => '<fieldset><h3>Change password</h3><div class="grid"><label>Current password<input type="password" id="old" autocomplete="current-password"></label><label>New password<input type="password" id="next" autocomplete="new-password"><small>At least 10 characters.</small></label></div><button data-a="password">Change password</button></fieldset>';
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
      $('#app').innerHTML = `<header><b>Store admin</b><label>Store<select id="store">${st.stores.map(x => `<option value="${x.id}"${x.id === id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><a href="/s/${id}" target="_blank">${st.live.available ? 'Preview' : 'View website'}</a>${st.live.available ? `<button data-a="goLive" class="${st.live.stale ? 'due' : ''}">Update public website</button>` : ''}<button data-a="logout">Sign out</button></header>
      <div class="body"><nav>${TABS.filter(([k]) => me.owner || k === 'stock' || k === 'alerts').map(([k, l]) => `<button data-tab="${k}"${k === tab ? ' aria-current="page"' : ''}>${l}${k === 'alerts' && s.alerts.expiry.length + s.alerts.low.length + s.alerts.licences.length ? ` (${s.alerts.expiry.length + s.alerts.low.length + s.alerts.licences.length})` : ''}</button>`).join('')}</nav><main>${st.live.stale && st.live.available ? '<p class="warn">Your latest changes are not on the public website yet. Press <b>Update public website</b>.</p>' : ''}${s.alerts.licences.map(l => `<p class="errs"><b>${esc(l.form)} licence ${l.days < 0 ? 'has passed its validity date' : `ends in ${l.days} days`}.</b> Renew it, then enter the new date.</p>`).join('')}${s.age !== null && s.age >= 6 ? `<p class="errs"><b>${s.age >= 7 ? 'Weekly stock update is overdue.' : 'Weekly stock update is due tomorrow.'}</b> Last published ${s.age} days ago.</p>` : ''}${V[tab]()}</main></div>`;
    };
    const dataUrl = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
    // Shrinks the photo, which also removes any location the phone saved in it.
    const picture = async f => {
      let b; try { b = await createImageBitmap(f); } catch { throw new Error('Use a JPG, PNG or WebP photo'); }
      const k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    };
    const saveStore = async () => { await post('/api/admin/store', { id, data: s }); await refresh(); toast('Saved'); };
    const take = async r => {
      if (r.rows.length) { rows = r.rows; fileMs = r.ms ?? null; dirty = true; }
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
        await post('/api/admin/publish', { id, rows, show: s.show, note: $('#note').value, ms: fileMs }); await refresh(); toast('Stock list published and dated copy saved');
      },
      async paste() { take(await post('/api/admin/parse', { id, text: $('#paste').value })); },
      async importFile() { take(await post('/api/admin/importFile', { id })); },
      async goLive() {
        if (dirty) throw new Error('Save or publish your changes on this page first.');
        toast('Sending to GitHub...');
        const r = await post('/api/admin/goLive'); await refresh(); toast(r.changed ? 'Sent. The public website updates in a minute or two.' : 'The public website already has the latest details.');
      },
      copyDay() { s.week = s.week.map(() => ({ ...s.week[1] })); dirty = true; draw(); },
      addHoliday() { s.holidays.push({ date: '', reason: '' }); dirty = true; draw(); },
      addNotice() { s.notices.push({ text: '', hi: '', until: '', urgent: false }); dirty = true; draw(); },
      async addUser() { if (!safe()) return; await post('/api/admin/addUser', { name: $('#userName').value, password: $('#userPass').value }); await refresh(); toast('Staff login added'); },
      async removeUser(b) { const name = st.users[b.dataset.i]; if (!safe() || !confirm(`Remove the login for ${name}?`)) return; await post('/api/admin/removeUser', { name }); await refresh(); toast('Staff login removed'); },
      addRow() { rows.unshift({ name: '', generic: '', manufacturer: '', type: 'Medicine', status: 'Available', qty: '', batch: '', expiry: '', mrp: '', ptr: '', ptc: '', min: '', rx: '', jan: '' }); find = $('#find').value = ''; $('#grid').innerHTML = grid(); mark(); $('#grid input').focus(); },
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
          if (n.files[0].size > 8.5e6) throw new Error('That file is too large (limit 8 MB)');
          await take(await post('/api/admin/file', { id, data: await dataUrl(n.files[0]) }));
        }
        if (n.id === 'shopPhoto' && n.files[0]) {
          s.shopPhotos.push({ photo: (await post('/api/admin/photo', { data: await picture(n.files[0]) })).photo, caption: '' }); dirty = true; draw(); toast('Photo added. Save changes to keep it.');
        }
        if (n.dataset.photo && n.files[0]) {
          const data = await picture(n.files[0]);
          s.pharmacists[n.dataset.photo].photo = (await post('/api/admin/photo', { data })).photo; dirty = true; draw(); toast('Photo added. Save changes to publish it.');
        }
      } catch (x) { toast(x.message, true); }
    });
    addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
    refresh().catch(x => { $('#app').textContent = x.message; });
  }
}
