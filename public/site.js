{
  document.documentElement.classList.add("js");
  // Live search. Without JavaScript the same forms work as normal page loads.
  const swap = async (kind, url, scroll) => {
    const box = document.querySelector(`[data-results="${kind}"]`);
    const mine = box.dataset.req = String(Math.random());
    try {
      const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
      if (box.dataset.req !== mine) return;
      box.innerHTML = doc.querySelector(`[data-results="${kind}"]`).innerHTML;
      if (scroll) document.getElementById(kind).scrollIntoView();
    } catch { location.href = url; }
  };
  // On GitHub Pages there is no server, so search the rows already in the page.
  const fixed = 'fixed' in document.body.dataset, PER = 25;
  if (fixed) for (const f of document.querySelectorAll('[data-live]')) {
    const box = document.querySelector(`[data-results="${f.dataset.live}"]`), body = box.querySelector('tbody');
    if (!body) continue;
    const all = [...body.rows], count = box.querySelector('.count'), table = box.querySelector('.scroll');
    const [text, type, status] = ['input[type=search]', 'select[id$=t]', '#sa'].map(q => f.querySelector(q));
    const none = Object.assign(document.createElement('p'), { className: 'empty', textContent: 'Nothing matches this search. Check the spelling, try the generic name, or ask at the counter.' });
    const nav = document.createElement('nav'); nav.className = 'pages'; nav.setAttribute('aria-label', 'List pages');
    box.append(none, nav);
    let page = 1;
    const show = () => {
      const words = text.value.toLowerCase().split(/\s+/).filter(Boolean);
      const hit = all.filter(r => words.every(w => r.dataset.q.includes(w)) && (!type.value || r.dataset.type === type.value) && (!status?.value || r.dataset.status === status.value));
      const pages = Math.max(1, Math.ceil(hit.length / PER));
      page = Math.min(page, pages);
      body.replaceChildren(...hit.slice((page - 1) * PER, page * PER));
      count.textContent = hit.length === all.length ? `${all.length} items` : `${hit.length} of ${all.length} items match`;
      table.hidden = !hit.length; none.hidden = !!hit.length; nav.hidden = pages < 2;
      const step = (label, n, ok) => { const b = document.createElement(ok ? 'a' : 'span'); if (ok) { b.href = '#' + f.dataset.live; b.textContent = label; b.onclick = () => { page = n; show(); }; } return b; };
      const at = document.createElement('span'); at.textContent = `Page ${page} of ${pages}`;
      nav.replaceChildren(step('Previous', page - 1, page > 1), at, step('Next', page + 1, page < pages));
    };
    const q = new URLSearchParams(location.search).get(text.name);
    if (q) text.value = q;
    f.addEventListener('input', () => { page = 1; show(); });
    f.addEventListener('submit', e => { e.preventDefault(); page = 1; show(); });
    show();
  }
  if (!fixed) for (const f of document.querySelectorAll('[data-live]')) {
    let t;
    const go = () => swap(f.dataset.live, f.action.split('#')[0].split('?')[0] + '?' + new URLSearchParams(new FormData(f)));
    f.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 180); });
    f.addEventListener('submit', e => { e.preventDefault(); clearTimeout(t); go(); });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('.pages a');
    if (a && !fixed) { e.preventDefault(); swap(a.closest('[data-results]').dataset.results, a.href, true); }
  });
  // Drag to turn the 3D pack.
  const stage = document.querySelector('[data-spin]');
  if (stage) {
    let x = 0, y = 0, ry = -32, rx = -14, down = false;
    stage.addEventListener('pointerdown', e => { down = true; x = e.clientX; y = e.clientY; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); });
    stage.addEventListener('pointermove', e => {
      if (!down) return;
      ry += (e.clientX - x) * 0.6; rx = Math.max(-50, Math.min(30, rx - (e.clientY - y) * 0.4)); x = e.clientX; y = e.clientY;
      stage.style.setProperty('--ry', ry + 'deg'); stage.style.setProperty('--rx', rx + 'deg');
    });
    for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => { down = false; stage.classList.remove('drag'); });
  }
}
