// Zeichnet das App-Symbol auf 64 × 64 Pixel und speichert es vergrößert als PNG.
// Aufruf: node tools/make-icons.js
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const N = 64, root = path.join(__dirname, '..');
const sky = ['#5d5f86', '#86708f', '#b98291', '#e59d86', '#f8c48c'], sea = ['#2f6a6c', '#1d4f55', '#143a42', '#0e2930'];

// Bild mit Rand rundherum. Android schneidet das Symbol zu und braucht deshalb mehr Fläche. null ist durchsichtig.
function picture(margin) {
  const size = N + margin * 2, px = Array(size * size).fill(null);
  const rect = (x, y, w, h, c) => { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) { const a = i + margin, b = j + margin; if (a >= 0 && b >= 0 && a < size && b < size) px[b * size + a] = c; } };
  return { size, px, rect, margin };
}
function background({ rect, margin }) {
  for (let y = -margin; y < N + margin; y++) for (let x = -margin; x < N + margin; x++) {
    const set = y < 36 ? sky : sea, v = Math.min(1, Math.max(0, y < 36 ? y / 36 : (y - 36) / 28)) * (set.length - 1), i = Math.floor(v);
    rect(x, y, 1, 1, set[Math.min(set.length - 1, i + (v - i > ((x + y) & 1 ? 0.66 : 0.33) ? 1 : 0))]);
  }
  for (let y = -14; y <= 14; y++) { const h = Math.round(Math.sqrt(205 - y * y)); if (28 + y < 36) rect(32 - h, 28 + y, h * 2, 1, '#fff0bf'); }
}
function boat({ rect }) {
  rect(29, 13, 2, 10, '#5e7a74'); rect(29, 12, 6, 2, '#b6c8b6');
  rect(24, 22, 17, 1, '#b6c8b6'); rect(23, 23, 19, 9, '#8ea79b'); rect(23, 26, 19, 2, '#a5382b'); rect(36, 24, 3, 1, '#ffd27a');
  for (let y = -7; y <= 8; y++) {
    const h = 24 * Math.pow(1 - Math.pow(Math.abs(y) / 9, 2.4), 0.5);
    rect(32 - h, 38 + y, h * 2, 1, y < -5 ? '#b6c8b6' : y < 1 ? '#8ea79b' : y < 3 ? '#f3e8cf' : y < 6 ? '#a5382b' : '#7f2b22');
  }
  for (const x of [18, 28, 38]) { rect(x, 34, 6, 4, '#12262a'); rect(x + 1, 35, 4, 2, '#ffd27a'); }
}
function waves({ rect, margin }) { for (let x = -margin; x < N + margin; x++) if (x < 9 || x > 54 || x % 5 < 2) rect(x, 41 + Math.round(Math.sin(x / 4)), 1, 1, '#cfe3d2'); }

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4);
  let c = ~0; for (const b of body) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  out.writeUInt32BE(~c >>> 0, body.length + 4);
  return out;
}
// alpha: mit Transparenz speichern
function save(file, { size, px }, k, alpha) {
  const S = size * k, n = alpha ? 4 : 3, raw = Buffer.alloc(S * (S * n + 1));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = px[Math.floor(y / k) * size + Math.floor(x / k)], at = y * (S * n + 1) + 1 + x * n;
    if (c) { raw.writeUIntBE(parseInt(c.slice(1), 16), at, 3); if (alpha) raw[at + 3] = 255; }
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(S, 0); head.writeUInt32BE(S, 4); head[8] = 8; head[9] = alpha ? 6 : 2;
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
const icon = picture(0); background(icon); boat(icon); waves(icon);
for (const k of [3, 8]) save(`icons/icon-${N * k}.png`, icon, k);
for (const lang of ['de-DE', 'en-US']) save(`store/${lang}/images/icon.png`, icon, 8, true);

// Android: 108 dp große Ebenen, sichtbar sind die mittleren 72 dp. mono nutzt Android für einfarbige Symbole.
const back = picture(16), front = picture(16), mono = picture(16), res = 'android/app/src/main/res/drawable-xxxhdpi/';
background(back); waves(back); boat(front); boat(mono);
mono.px = mono.px.map((c) => (c === null || ['#12262a', '#ffd27a', '#a5382b'].includes(c) ? null : '#ffffff'));
save(res + 'icon_back.png', back, 4); save(res + 'icon_front.png', front, 4, true); save(res + 'icon_mono.png', mono, 4, true);
