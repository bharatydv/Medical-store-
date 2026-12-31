const { shop, person } = require('./art');
const { today } = require('./alerts');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TZ = 'Asia/Kolkata', PER = 25;
const day = v => v ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(v)) : '';
const stamp = v => v ? `${day(v)}, ${new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(v))}` : 'Not published yet';
const mon = v => v ? new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'short', year: 'numeric' }).format(new Date(v + '-01')) : '';
const inr = v => v === null || v === '' || v === undefined ? '' : '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const or = (v, t = 'Not provided') => v ? esc(v).replace(/\n/g, '<br>') : `<span class="none">${t}</span>`;
const dl = rows => `<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

const FONTS = {
  1: 'family=Baloo+2:wght@600;700&family=Mukta:wght@400;600',
  2: 'family=Archivo:wdth,wght@100..112,400..800',
  3: 'family=Outfit:wght@400..700',
};

function head(title, css, fonts, extra = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${extra}${fonts ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">` : ''}<link rel="icon" href="/assets/icon.svg">${css.map(c => `<link rel="stylesheet" href="/assets/${c}.css">`).join('')}</head>`;
}

// ---- Shared content blocks ----
const licence = s => `<div class="facts">${dl([
  ['Registered pharmacy name', or(s.name)],
  ...s.licences.map(l => [`Drug licence, ${esc(l.form) || 'form not given'}`, `<b class="num">${or(l.number)}</b><small>Issued ${l.issued ? day(l.issued) : 'date not provided'}<br>Valid till ${l.validTill ? day(l.validTill) : 'date not provided'}</small>`]),
  ['Issuing authority', or(s.authority)],
  ["Licence holder's name", or(s.holder)],
  ["Licence holder's address", or(s.holderAddress)],
  ['Licensed premises', or(s.address)],
])}</div>`;

const pharmacists = s => `<div class="people">${s.pharmacists.map(p => `<article class="person">
  <div class="photo">${p.photo ? `<img src="/photos/${esc(p.photo)}" alt="Photograph of ${esc(p.name)}" width="240" height="300">` : `${person}<span>Photo not added yet</span>`}</div>
  <div><h3>${or(p.name, 'Name not provided')}</h3><p class="duty ${p.onDuty ? 'on' : ''}">${p.onDuty ? 'Currently appointed for duty' : 'Not on current duty'}</p>
  ${dl([['Registration number', `<b class="num">${or(p.reg)}</b>`], ['Registered with', or(p.council)], ['Qualification', or(p.qualification)], ['Shift', or(p.shift)]])}</div></article>`).join('')}</div>`;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = t => { const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
const known = w => w.closed || (w.open && w.close);
const hours = s => s.week.some(known) ? `<span class="week">${[1, 2, 3, 4, 5, 6, 0].filter(d => known(s.week[d])).map(d => { const w = s.week[d]; return `<span>${DAYS[d]}</span><span>${w.closed ? 'Closed' : w.open === w.close ? 'Open 24 hours' : `${clock(w.open)} to ${clock(w.close)}`}</span>`; }).join('')}</span>` : or(s.hours);

// Opening status, holidays and notices. site.js hides what is out of date, because a GitHub page is only rebuilt when published.
function info(s) {
  const now = today(), days = s.holidays.filter(h => h.date >= now), notes = s.notices.filter(n => !n.until || n.until >= now);
  const open = s.week.some(known) ? `<p class="open" data-week="${esc(JSON.stringify(s.week))}" data-holidays="${esc(JSON.stringify(days.map(h => h.date)))}" hidden></p>` : '';
  if (!open && !days.length && !notes.length) return '';
  return `<div class="info"><div class="wrap">${open}${notes.map(n => `<p class="notice${n.urgent ? ' urgent' : ''}" data-until="${n.until}">${n.hi ? `<span class="en">${esc(n.text)}</span><span class="hi" lang="hi">${esc(n.hi)}</span>` : esc(n.text)}</p>`).join('')}${days.map(h => `<p data-holiday="${h.date}"><b>Closed on ${day(h.date)}</b>${h.reason ? ` <span translate="no">(${esc(h.reason)})</span>` : ''}</p>`).join('')}</div></div>`;
}

const wa = (s, text) => `https://wa.me/${s.whatsapp}?text=${encodeURIComponent(text)}`;

// Two brands count as the same medicine only when the full generic text matches, including strength and form.
const FORM = /\b(tablet|capsule|syrup|suspension|injection|inhaler|cream|ointment|gel|drops|solution|lotion|powder|sachet|spray)\b/;
function same(r) {
  if (r.type !== 'Medicine') return '';
  const k = r.generic.toLowerCase().replace(/\b(tablets?|tabs?)\b/g, 'tablet').replace(/\b(capsules?|caps?)\b/g, 'capsule').replace(/\b(injections?|inj)\b/g, 'injection').replace(/(\d)\s+(?=mg|mcg|ml|gm?|iu|%)/g, '$1').replace(/[^a-z0-9.%+/]+/g, ' ').trim();
  return /\d/.test(k) && FORM.test(k) ? k : '';
}
function others(s) {
  const by = new Map(), now = today().slice(0, 7);
  for (const r of s.stock) { const k = same(r); if (k && r.status !== 'Out of stock' && !(r.expiry && r.expiry < now)) by.set(k, [...(by.get(k) || []), r]); }
  return r => {
    const seen = new Set([r.name.toLowerCase()]);
    const list = (by.get(same(r)) || []).filter(o => { const n = o.name.toLowerCase(); return !seen.has(n) && seen.add(n); });
    if (!list.length) return '';
    if (s.show.mrp) list.sort((a, b) => (a.mrp ?? Infinity) - (b.mrp ?? Infinity));
    return `<details class="alt"><summary>${list.length} other brand${list.length === 1 ? '' : 's'} with the same medicine</summary><ul>${list.slice(0, 8).map(o => `<li>${esc(o.name)}${o.manufacturer ? `, ${esc(o.manufacturer)}` : ''}${s.show.mrp && o.mrp !== null ? `, MRP ${inr(o.mrp)}` : ''}</li>`).join('')}</ul><p>MRP is for the pack each company sells, so pack sizes can differ. Ask your doctor or pharmacist before changing brand.</p></details>`;
  };
}

const contact = s => dl([
  ['Phone', s.phone ? `<a href="tel:${esc(s.phone.replace(/[^\d+]/g, ''))}">${esc(s.phone)}</a>` : or('')],
  ['Email', s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : or('')],
  ...(s.whatsapp ? [['WhatsApp', `<a href="${esc(wa(s, `Hello ${s.name}`))}" rel="noopener" target="_blank">Message us on WhatsApp</a>`]] : []),
  ['Opening hours', hours(s)],
  ['Address', or(s.address) + (s.address ? `<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(`${s.name}, ${s.address}`)}" rel="noopener" target="_blank">Open in Google Maps</a>` : '')],
]);

const tel = n => `<a href="tel:${esc(n.replace(/[^\d+]/g, ''))}">${esc(n)}</a>`;
function more(s) {
  const services = s.services.split('\n').map(x => x.trim()).filter(Boolean);
  const own = [...(s.helpName ? [['Contact person', esc(s.helpName)]] : []), ...(s.helpPhone ? [['Phone', tel(s.helpPhone)]] : []), ...(s.helpEmail ? [['Email', `<a href="mailto:${esc(s.helpEmail)}">${esc(s.helpEmail)}</a>`]] : [])];
  const official = s.officialPhone ? [[esc(s.officialName) || 'Drug department helpline', tel(s.officialPhone)]] : [];
  return `<div class="more wrap">
  ${services.length ? `<section id="services"><h2>Services</h2><ul class="services">${services.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
  ${s.shopPhotos.length ? `<section id="photos"><h2>Our shop</h2><div class="shots">${s.shopPhotos.map(p => `<figure><img src="/photos/${esc(p.photo)}" alt="${esc(p.caption || `Photo of ${s.name}`)}" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('')}</div></section>` : ''}
  ${own.length || official.length ? `<section id="help"><h2>Help and complaints</h2><p>If something is wrong with a medicine, a bill or our service, please tell us. Keep the medicine pack and the bill.</p>${dl([...own, ...official])}</section>` : ''}
  <section id="privacy"><h2>Your privacy</h2><p>This website has no customer accounts and does not ask for your personal details. Your language and text size are saved only on your own device. Like most websites, the hosting company and Google Fonts receive basic technical details such as your IP address.</p>${s.whatsapp ? '<p>If you message us on WhatsApp, we receive your number and message through WhatsApp.</p>' : ''}</section></div>`;
}

const log = s => `<ol class="log">${s.log.slice(0, 12).map((l, i) => `<li><time datetime="${l.at}">${stamp(l.at)}</time><span>${l.count} items${i ? '' : ', current list'}</span></li>`).join('') || '<li>No updates published yet</li>'}</ol>`;

const updated = s => `<p class="updated"><span>Last updated</span> <time datetime="${s.updatedAt || ''}">${stamp(s.updatedAt)}</time></p>`;

function list(s, kind, q, ctx) {
  const price = kind === 'prices', k = price ? 'p' : 's';
  const text = (q.get(k + 'q') || '').trim().slice(0, 80), type = q.get(k + 't') || '', status = price ? '' : q.get('sa') || '';
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = s.stock.filter(r => {
    const t = `${r.name} ${r.generic} ${r.manufacturer}`.toLowerCase();
    return words.every(w => t.includes(w)) && (!type || r.type === type) && (!status || r.status === status);
  });
  const per = ctx.fixed ? Infinity : PER, pages = Math.max(1, Math.ceil(hit.length / per)), page = Math.min(pages, Math.max(1, parseInt(q.get(k + 'p')) || 1));
  const alt = price ? () => '' : others(s);
  const cols = [
    ['Brand name', r => `<div><b>${esc(r.name)}</b>${r.rx ? ` <span class="tag rx">Prescription needed</span>` : ''}${r.jan ? ' <span class="tag jan">Low-cost generic</span>' : ''}${alt(r)}</div>`, 'name'], ['Generic name', r => or(r.generic)], ['Manufacturer', r => or(r.manufacturer)],
    ...(price ? [['Type', r => esc(r.type)], ['PTR', r => or(inr(r.ptr)), 'n'], ['PTC', r => `<b>${or(inr(r.ptc))}</b>`, 'n']] : [
      ['Availability', r => `<span class="st ${r.status[0].toLowerCase()}">${esc(r.status)}</span>`],
      ...(s.show.qty ? [['Quantity', r => r.qty ?? '', 'n']] : []), ...(s.show.batch ? [['Batch', r => esc(r.batch)]] : []),
      ...(s.show.expiry ? [['Expiry', r => mon(r.expiry), 'n']] : []), ...(s.show.mrp ? [['MRP', r => inr(r.mrp), 'n']] : []),
      ...(s.whatsapp ? [['Ask', r => `<a class="wa" href="${esc(wa(s, `Hello ${s.name}, is ${r.name}${r.generic ? ` (${r.generic})` : ''} available?`))}" rel="noopener" target="_blank">Ask on WhatsApp</a>`]] : []),
    ]),
  ];
  const link = n => { const u = new URLSearchParams(ctx.d ? { d: ctx.d } : {}); for (const [a, b] of [['q', text], ['t', type]]) if (b) u.set(k + a, b); if (status) u.set('sa', status); u.set(k + 'p', n); return `${ctx.path}?${esc(u)}#${kind}`; };
  const opt = (v, cur, l = v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`;
  return `<form class="find" method="get" action="${ctx.path}#${kind}" data-live="${kind}">${ctx.d ? `<input type="hidden" name="d" value="${ctx.d}">` : ''}
    <label class="grow">Search by brand, generic or manufacturer<input type="search" id="${k}q" name="${k}q" value="${esc(text)}" placeholder="For example, paracetamol" autocomplete="off"></label>
    <label>Type<select id="${k}t" name="${k}t">${opt('', type, 'All types')}${['Medicine', 'Medical device', 'Nutraceutical'].map(t => opt(t, type)).join('')}</select></label>
    ${price ? '' : `<label>Availability<select id="sa" name="sa">${opt('', status, 'All')}${['Available', 'Low stock', 'Out of stock'].map(t => opt(t, status)).join('')}</select></label>`}
    <button>Search</button></form>
  <div data-results="${kind}"><p class="count" role="status">${hit.length === s.stock.length ? `${hit.length} items` : `${hit.length} of ${s.stock.length} items match`}</p>
    ${hit.length ? `<div class="scroll"><table class="${price ? 'prices' : 'stock'}"><thead><tr>${cols.map(c => `<th scope="col"${c[2] === 'n' ? ' class="n"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${(ctx.fixed ? hit : hit.slice((page - 1) * per, page * per)).map(r => `<tr${ctx.fixed ? ` data-q="${esc(`${r.name} ${r.generic} ${r.manufacturer}`.toLowerCase())}" data-type="${esc(r.type)}" data-status="${esc(r.status)}"` : ''}>${cols.map(c => `<td data-l="${c[0]}"${c[2] ? ` class="${c[2]}"` : ''}>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      : `<p class="empty">${s.stock.length ? 'Nothing matches this search. Check the spelling, try the generic name, or ask at the counter.' : 'The stock list has not been published yet.'}</p>`}
    ${pages > 1 ? `<nav class="pages" aria-label="${price ? 'Price' : 'Stock'} pages">${page > 1 ? `<a href="${link(page - 1)}">Previous</a>` : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? `<a href="${link(page + 1)}">Next</a>` : '<span></span>'}</nav>` : ''}</div>`;
}

const priceNote = 'PTR is the price to retailer, which is what the pharmacy pays. PTC is the price to consumer, which is what the patient is billed.';
const count = (s, st) => s.stock.filter(r => r.status === st).length;

// ---- Three layouts ----
const layouts = {
  1: (s, x) => `
  <header class="hero"><div class="wrap">
    <div class="say"><p class="kind">${x.kind}</p><h1>${esc(s.name)}</h1><p class="where">${or(s.address)}</p>
      <p class="acts"><a class="btn" href="#stock">Check medicine stock</a><a class="btn alt" href="#licence">See our licence</a></p>${updated(s)}</div>
    <div class="art">${shop(s.type === 'hospital' ? 'HOSPITAL PHARMACY' : 'MEDICAL STORE')}</div></div></header>
  <main>
  <section id="stock" class="wrap"><div class="top"><div><h2>Medicine stock</h2>${updated(s)}</div><a href="${x.csv}">Download full list (CSV)</a></div>${x.stock}</section>
  ${x.prices ? `<section id="prices" class="tint"><div class="wrap"><h2>Patient price table</h2><p class="lead">${priceNote}</p>${x.prices}</div></section>` : ''}
  <section id="pharmacist" class="teal"><div class="wrap"><h2>Your registered pharmacist${s.pharmacists.length > 1 ? 's' : ''}</h2>${pharmacists(s)}</div></section>
  <section id="licence" class="wrap"><h2>Drug licence details</h2>${licence(s)}</section>
  <section id="visit" class="sun"><div class="wrap duo"><div><h2>Visit or call</h2>${contact(s)}</div><div><h2>Stock update log</h2>${log(s)}</div></div></section></main>`,

  2: (s, x) => `
  <header class="hero wrap"><p class="kind">${x.kind}</p><h1>${esc(s.name)}</h1>
    <div class="board">${s.licences.map(l => `<div><span>${esc(l.form)} licence</span><b>${or(l.number)}</b><span>Valid till ${l.validTill ? day(l.validTill) : 'date not provided'}</span></div>`).join('')}
    <div class="red"><span>Stock last updated</span><b>${s.updatedAt ? day(s.updatedAt) : 'Not yet'}</b><span>${s.stock.length} items listed</span></div></div></header>
  <main class="wrap">
  <section id="stock"><div class="side"><h2>Stock</h2><p class="big">${count(s, 'Available') + count(s, 'Low stock')}</p><p>items in stock, ${count(s, 'Out of stock')} out of stock</p>${updated(s)}<a href="${x.csv}">Download CSV</a></div><div>${x.stock}</div></section>
  ${x.prices ? `<section id="prices"><div class="side"><h2>Prices</h2><p>${priceNote}</p></div><div>${x.prices}</div></section>` : ''}
  <section id="pharmacist"><div class="side"><h2>Pharmacist</h2><p>Registered and appointed at this premises.</p></div><div>${pharmacists(s)}</div></section>
  <section id="licence"><div class="side"><h2>Licence</h2><p>As recorded on the drug licence.</p></div><div>${licence(s)}</div></section>
  <section id="visit"><div class="side"><h2>Contact</h2></div><div>${contact(s)}</div></section>
  <section id="log"><div class="side"><h2>Update log</h2><p>Each stock list published, newest first.</p></div><div>${log(s)}</div></section></main>`,

  3: (s, x) => `
  <header class="hero"><div class="wrap">
    <div class="say"><p class="kind">${x.kind}</p><h1>${esc(s.name)}</h1><p class="where">${or(s.address)}</p>
      <form class="quick" method="get" action="${x.path}#stock">${x.d ? `<input type="hidden" name="d" value="${x.d}">` : ''}<label for="hq">Is my medicine in stock?</label><div><input id="hq" type="search" name="sq" placeholder="Brand or generic name"><button>Check</button></div></form></div>
    <div class="stage" data-spin aria-hidden="true"><div class="carton">
      <div class="f front"><i></i><b>${esc(s.name)}</b><span>${x.kind}</span><em></em></div>
      <div class="f back"><b>${esc(s.name)}</b></div>
      <div class="f right"><span>Drug licence</span>${s.licences.slice(0, 2).map(l => `<b>${esc(l.number)}</b>`).join('')}</div>
      <div class="f left"><span>Pharmacist reg. no.</span><b>${esc(s.pharmacists[0]?.reg)}</b></div>
      <div class="f lid"><span>Stock updated ${day(s.updatedAt)}</span></div><div class="f base"></div></div>
      <div class="strip">${'<i></i>'.repeat(10)}</div></div></div></header>
  <main>
  <div class="wrap tiles"><a href="#stock"><b>${s.stock.length}</b><span>items on the stock list</span></a><a href="#stock"><b>${s.updatedAt ? new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(s.updatedAt)) : 'None'}</b><span>last stock update</span></a><a href="#pharmacist"><b>${s.pharmacists.length}</b><span>registered pharmacist${s.pharmacists.length === 1 ? '' : 's'}</span></a><a href="#licence"><b>${s.licences.length}</b><span>drug licence${s.licences.length === 1 ? '' : 's'} on display</span></a></div>
  <section id="stock" class="wrap"><div class="top"><div><h2>Stock list</h2>${updated(s)}</div><a href="${x.csv}">Download full list (CSV)</a></div>${x.stock}</section>
  ${x.prices ? `<section id="prices" class="wrap"><h2>Patient price table</h2><p class="lead">${priceNote}</p>${x.prices}</section>` : ''}
  <section class="wrap pair"><div id="licence" class="label"><h2>Drug licence</h2>${licence(s)}</div><div id="pharmacist" class="label blue"><h2>Registered pharmacist${s.pharmacists.length > 1 ? 's' : ''}</h2>${pharmacists(s)}</div></section>
  <section id="visit" class="orange"><div class="wrap duo"><div><h2>Visit or call</h2>${contact(s)}</div><div><h2>Stock update log</h2>${log(s)}</div></div></section></main>`,
};
const NAMES = { 1: 'Shopfront', 2: 'Register', 3: '3D pack' };

// fixed: a page with no server behind it (GitHub Pages). It holds every row and site.js does the searching.
function page(s, db, q, staff, fixed) {
  const want = +q.get('d'), d = (db.settings.previewBar || staff) && layouts[want] ? want : db.settings.design;
  const keep = d === db.settings.design ? '' : d, path = `/s/${s.id}`, qs = keep ? `?d=${keep}` : '';
  const ctx = { d: keep, path, fixed };
  const x = { ...ctx, kind: s.type === 'hospital' ? 'Hospital pharmacy' : 'Retail medical store', csv: `${path}/stock.csv`, stock: list(s, 'stock', q, ctx), prices: s.type === 'hospital' ? list(s, 'prices', q, ctx) : '' };
  const links = [['stock', 'Stock'], ...(x.prices ? [['prices', 'Prices']] : []), ['pharmacist', 'Pharmacist'], ['licence', 'Licence'], ['visit', 'Contact']];
  return `${head(`${s.name}, stock and licence details`, ['base', 'd' + d], FONTS[d], `<meta name="description" content="Licence, registered pharmacist and weekly medicine stock for ${esc(s.name)}.">${s.sample ? '<meta name="robots" content="noindex">' : ''}`)}
<body class="d${d}"${fixed ? ' data-fixed' : ''}><a class="skip" href="#stock">Skip to stock list</a>
${s.sample ? '<p class="sample">Sample data. This is not a real pharmacy, licence or price list.</p>' : ''}
<div class="bar"><div class="wrap"><a class="brand" href="${path}${qs}">${esc(s.name)}</a><nav aria-label="Page sections">${links.map(([a, b]) => `<a href="#${a}">${b}</a>`).join('')}</nav><div class="tools"><button class="size" type="button" aria-label="Larger text" aria-pressed="false" hidden>A+</button><button class="lang" type="button" hidden></button></div></div></div>
${db.stores.length > 1 ? `<nav class="branches" aria-label="Our stores"><div class="wrap"><span>Our stores</span>${db.stores.map(b => `<a href="/s/${b.id}${qs}"${b === s ? ' aria-current="page"' : ''}>${esc(b.name)}</a>`).join('')}</div></nav>` : ''}
${info(s)}
${layouts[d](s, x)}
${more(s)}
<footer><div class="wrap"><b>${esc(s.name)}</b><p>This page is for public information only. Take prescription medicines only on a registered doctor's advice. Stock can change during the day, so please confirm at the counter.</p>${fixed ? '' : '<a href="/admin">Staff sign in</a>'}</div></footer>
${db.settings.previewBar && !fixed ? `<nav class="designs" aria-label="Compare designs"><span>Design</span>${[1, 2, 3].map(n => `<a href="${path}?d=${n}"${n === d ? ' aria-current="true"' : ''}>${NAMES[n]}</a>`).join('')}</nav>` : ''}
<script src="/assets/site.js" defer></script><script src="/assets/hi.js" defer></script></body></html>`;
}

const AF = 'family=Schibsted+Grotesk:wght@400..700';
const login = setup => `${head(setup ? 'Set up admin' : 'Staff sign in', ['admin'], AF)}<body class="login"><form id="login" data-setup="${setup ? 1 : ''}"><h1>${setup ? 'Set up your admin password' : 'Staff sign in'}</h1>
${setup ? '<p>Enter the setup code shown in the server window, then choose a password.</p><label>Setup code<input name="code" id="code" inputmode="numeric" autocomplete="off" required></label>' : '<label>Name<input name="name" autocomplete="username" placeholder="Leave empty if you are the owner"></label>'}
<label>${setup ? 'New password (at least 10 characters)' : 'Password'}<input type="password" name="password" id="password" autocomplete="${setup ? 'new-password' : 'current-password'}" ${setup ? 'minlength="10"' : ''} required></label>
<p class="err" role="alert"></p><button class="main">${setup ? 'Save and continue' : 'Sign in'}</button><a href="/">Back to the website</a></form><script src="/assets/admin.js" defer></script></body></html>`;
const admin = () => `${head('Store admin', ['admin'], AF)}<body><div id="app"><p class="load">Loading...</p></div><div id="toast" role="status"></div><script src="/assets/admin.js" defer></script></body></html>`;

const poster = (s, url, svg) => `${head(`Counter poster, ${s.name}`, ['poster'], AF)}<body><p class="tools"><button id="print">Print this poster</button> <a href="/admin">Back to admin</a>${/^https:/.test(url) ? '' : '<strong>Do not print yet. Set your https:// website address in admin first, because phones cannot open this link.</strong>'}</p>
<main><h1>${esc(s.name)}</h1><p class="hi" lang="hi">लाइसेंस, फार्मासिस्ट और दवा स्टॉक की जानकारी के लिए स्कैन करें</p><p>Scan for our licence, pharmacist and medicine stock details</p><div class="qr">${svg}</div><p class="url">${esc(url)}</p><dl>${s.licences.map(l => `<div><dt>Drug licence, ${esc(l.form)}</dt><dd>${esc(l.number)}</dd></div>`).join('')}</dl>${s.sample ? '<p class="warn">SAMPLE, not a real pharmacy</p>' : ''}</main><script src="/assets/poster.js"></script></body></html>`;
const print = (title, s, inner) => `${head(`${title}, ${s.name}`, ['report'], AF)}<body><p class="tools"><button id="print">Print or save as PDF</button> <a href="/admin">Back to admin</a></p><main><h1>${title}</h1><p><b>${esc(s.name)}</b><br>${or(s.address)}</p><p>Prepared ${stamp(new Date())}</p>${s.sample ? '<p class="warn">SAMPLE DATA, not a real pharmacy</p>' : ''}${inner}</main><script src="/assets/poster.js"></script></body></html>`;
const table = (heads, rows) => `<div class="scroll"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function report(s) {
  const gap = i => s.log[i + 1] ? Math.floor((Date.parse(s.log[i].at) - Date.parse(s.log[i + 1].at)) / 864e5) : null;
  return print('Inspection report', s, `<h2>Pharmacy and drug licence</h2>${licence(s)}
    <h2>Registered pharmacists</h2>${table(['Name', 'Registration', 'Qualification', 'Shift', 'On duty'], s.pharmacists.map(p => [or(p.name), `${or(p.reg)}<br>${esc(p.council)}`, or(p.qualification), or(p.shift), p.onDuty ? 'Yes' : 'No']))}
    <h2>Current stock list</h2><p>${s.stock.length} items: ${count(s, 'Available')} available, ${count(s, 'Low stock')} low, ${count(s, 'Out of stock')} out of stock.</p>
    <h2>Stock updates (${s.log.length} in total)</h2>${table(['Published', 'Items', 'Days since previous', 'By', 'File check (SHA-256)'], s.log.slice(0, 60).map((l, i) => [stamp(l.at), l.count, gap(i) === null ? 'First' : gap(i) > 7 ? `<span class="warn">${gap(i)}</span>` : gap(i), esc(l.by || ''), l.sha256.slice(0, 16)]))}${s.log.length > 60 ? '<p>Showing the latest 60.</p>' : ''}
    <div class="sign"><span>Registered pharmacist</span><span>Licence holder</span></div>`);
}
const reorder = (s, low) => print('Reorder list', s, low.length ? table(['Item', 'Manufacturer', 'In stock', 'Minimum', 'Order quantity'], low.map(r => [`<b>${esc(r.name)}</b><br>${esc(r.generic)}`, esc(r.manufacturer), r.qty ?? '', r.min ?? '', '<div class="write"></div>'])) : '<p>No items are low.</p>');
const notFound = () => `${head('Page not found', ['admin'], AF)}<body class="login"><form><h1>Page not found</h1><p>This address does not exist on this website.</p><a href="/">Go to the main page</a></form></body></html>`;

module.exports = { report, reorder, page, login, admin, poster, notFound };
