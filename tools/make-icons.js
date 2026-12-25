// Zeichnet das App-Symbol auf 64 × 64 Pixel und speichert es vergrößert als PNG.
// Aufruf: node tools/make-icons.js
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const N = 64, px = Array.from({ length: N * N }, () => '#000000');
const rect = (x, y, w, h, c) => { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) if (i >= 0 && j >= 0 && i < N && j < N) px[j * N + i] = c; };
const sky = ['#5d5f86', '#86708f', '#b98291', '#e59d86', '#f8c48c'], sea = ['#2f6a6c', '#1d4f55', '#143a42', '#0e2930'];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const set = y < 36 ? sky : sea, v = (y < 36 ? y / 36 : (y - 36) / 28) * (set.length - 1), i = Math.floor(v);
  px[y * N + x] = set[Math.min(set.length - 1, i + (v - i > ((x + y) % 2 ? 0.66 : 0.33) ? 1 : 0))];
}
for (let y = -14; y <= 14; y++) { const h = Math.round(Math.sqrt(205 - y * y)); if (28 + y < 36) rect(32 - h, 28 + y, h * 2, 1, '#fff0bf'); }
rect(29, 13, 2, 10, '#5e7a74'); rect(29, 12, 6, 2, '#b6c8b6');
rect(24, 22, 17, 1, '#b6c8b6'); rect(23, 23, 19, 9, '#8ea79b'); rect(23, 26, 19, 2, '#a5382b'); rect(36, 24, 3, 1, '#ffd27a');
for (let y = -7; y <= 8; y++) {
  const h = 24 * Math.pow(1 - Math.pow(Math.abs(y) / 9, 2.4), 0.5);
  rect(32 - h, 38 + y, h * 2, 1, y < -5 ? '#b6c8b6' : y < 1 ? '#8ea79b' : y < 3 ? '#f3e8cf' : y < 6 ? '#a5382b' : '#7f2b22');
}
for (const x of [18, 28, 38]) { rect(x, 34, 6, 4, '#12262a'); rect(x + 1, 35, 4, 2, '#ffd27a'); }
for (let x = 0; x < N; x++) if (x < 9 || x > 54 || x % 5 < 2) rect(x, 41 + Math.round(Math.sin(x / 4)), 1, 1, '#cfe3d2');

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4);
  let c = ~0; for (const b of body) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  out.writeUInt32BE(~c >>> 0, body.length + 4);
  return out;
}
for (const k of [3, 8]) {
  const S = N * k, raw = Buffer.alloc(S * (S * 3 + 1));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) raw.writeUIntBE(parseInt(px[Math.floor(y / k) * N + Math.floor(x / k)].slice(1), 16), y * (S * 3 + 1) + 1 + x * 3, 3);
  const head = Buffer.alloc(13); head.writeUInt32BE(S, 0); head.writeUInt32BE(S, 4); head[8] = 8; head[9] = 2;
  fs.writeFileSync(path.join(__dirname, `../icons/icon-${S}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
