// Hand-drawn shopfront. Light comes from the upper left.
const pick = (a, i) => a[i % a.length];
function shelf(y, seed) {
  let x = 128, out = '';
  const c = ['#e4572e', '#fff6e0', '#2f8f9d', '#f2b134', '#f7f3ea', '#c23b22', '#8fc7c4'];
  for (let i = 0; x < 418; i++) {
    const w = pick([22, 14, 30, 18, 26], i + seed), h = pick([38, 48, 30, 44, 34], i * 2 + seed), f = pick(c, i * 3 + seed);
    out += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="2" fill="${f}"/><rect x="${x + w - 5}" y="${y - h}" width="5" height="${h}" fill="#063b40" opacity=".18"/><rect x="${x + 3}" y="${y - h + 9}" width="${w - 10}" height="5" fill="#063b40" opacity=".35"/>`;
    x += w + 5;
  }
  return out + `<rect x="120" y="${y}" width="310" height="7" fill="#d79a45"/><rect x="120" y="${y + 7}" width="310" height="6" fill="#052f33" opacity=".5"/>`;
}
const shop = sign => `<svg viewBox="0 0 640 520" role="img" aria-label="Illustration of a pharmacy shopfront with a QR code on the counter">
<defs><linearGradient id="in" x2="0" y2="1"><stop stop-color="#fbe3a4"/><stop offset="1" stop-color="#e9b45f"/></linearGradient></defs>
<path d="M0 470V210h52v-46h64v306zM560 470V150h80v320z" fill="#e79a22"/><path d="M14 236h22v30H14zm0 56h22v30H14zM68 190h24v30H68zM586 180h30v36h-30zm0 66h30v36h-30zm0 66h30v36h-30z" fill="#f8c65a"/>
<path d="M-3000 468h7000v52h-7000z" fill="#b8651b"/><path d="M80 468h500l40 26H60z" fill="#7d3f12" opacity=".45"/>
<path d="M86 70h470v402H86z" fill="#0d5c63"/><path d="M530 70h26v402h-26z" fill="#063b40"/>
<path d="M110 176h420v230H110z" fill="url(#in)"/><path d="M110 176h420v26H110z" fill="#063b40" opacity=".3"/>
${shelf(256, 0)}${shelf(316, 3)}${shelf(376, 5)}
<path d="M432 190h84v216h-84z" fill="#f4d58f"/><circle cx="474" cy="270" r="22" fill="#a9683f"/><path d="M451 268c-2-34 48-36 46-2-10-12-30-14-46 2z" fill="#22191a"/><path d="M438 406v-66c0-26 14-40 36-40s36 14 36 40v66z" fill="#fff"/><path d="M490 304c14 6 20 18 20 36v66h-14z" fill="#c9d6d4"/><path d="M466 300h16l-8 18z" fill="#2f8f9d"/><path d="M484 344h16v12h-16z" fill="#e4572e"/>
<path d="M72 400h500v18H72z" fill="#ffe9bd"/><path d="M84 418h476v54H84z" fill="#c23b22"/><path d="M84 418h476v10H84z" fill="#6d1a0d" opacity=".5"/><path d="M536 418h24v54h-24z" fill="#8f2413"/>
<path d="M352 342h58v60h-58z" fill="#fff"/><path d="M404 342h6v60h-6z" fill="#c9d6d4"/><path d="M359 349h14v14h-14zm28 0h13v14h-13zm-28 27h14v14h-14zm19-26h5v8h-5zm0 14h9v6h-9zm12 4h10v5h-10zm-12 10h6v11h-6zm10 0h11v5h-11zm6 7h6v6h-6z" fill="#14292b"/>
<path d="M78 88h486v66H78z" fill="#fff"/><path d="M78 146h486v8H78z" fill="#c9d6d4"/><path d="M92 112h14V98h14v14h14v14h-14v14h-14v-14H92z" fill="#d62f1f"/><text x="342" y="131" text-anchor="middle" textLength="${sign.length > 14 ? 380 : 340}" lengthAdjust="spacingAndGlyphs" font-family="'Baloo 2',sans-serif" font-weight="700" font-size="38" fill="#0d5c63">${sign}</text>
<path d="M70 154h502l22 40H48z" fill="#fff6e0"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${70 + i * 84} 154h42l${i < 3 ? 0 : 4} 40h-${i < 3 ? 48 : 46}z" fill="#d62f1f"/>`).join('')}<path d="M48 194h546v8H48z" fill="#7d150b" opacity=".6"/>
<path d="M574 420h34l-5 50h-24z" fill="#7d3f12"/><path d="M590 424c-34-20-34-52-26-64 14 12 24 30 26 64zm0 0c-4-40 8-66 26-78 8 24 0 58-26 78z" fill="#2f7d4a"/><path d="M590 424c8-26 22-38 40-40-2 22-16 36-40 40z" fill="#49a363"/></svg>`;
const person = '<svg viewBox="0 0 240 300" aria-hidden="true"><rect width="240" height="300" fill="#dfe5e6"/><circle cx="120" cy="116" r="46" fill="#a9b6b8"/><path d="M28 300c0-78 38-116 92-116s92 38 92 116z" fill="#a9b6b8"/></svg>';
module.exports = { shop, person };
