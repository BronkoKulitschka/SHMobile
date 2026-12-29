const test = require('node:test');
const assert = require('node:assert');
for (const f of ['art', 'normals', 'water']) require(`../app/${f}.js`);
const { NORMALS, WATER } = globalThis;

test('Normal Maps: Länge 1, im Mittel aufrecht und an den Rändern nahtlos', () => {
  const size = NORMALS.SIZE;
  for (const kind of [0, 1]) {
    const m = NORMALS.map(kind), sum = [0, 0], at = (x, y, c) => m[(y * size + x) * 4 + c];
    let most = 0, seam = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const n = [0, 1, 2].map((c) => at(x, y, c) / 127.5 - 1);
      assert.ok(Math.abs(Math.hypot(...n) - 1) < 0.02 && n[2] > 0.4); sum[0] += n[0]; sum[1] += n[1];
      if (x) most = Math.max(most, Math.abs(at(x, y, 0) - at(x - 1, y, 0)));
      if (y) most = Math.max(most, Math.abs(at(x, y, 1) - at(x, y - 1, 1)));
    }
    for (let i = 0; i < size; i++) seam = Math.max(seam, Math.abs(at(0, i, 0) - at(size - 1, i, 0)), Math.abs(at(i, 0, 1) - at(i, size - 1, 1)));
    assert.ok(seam <= most, `Karte ${kind}: Kante ${seam}, sonst höchstens ${most}`);
    for (const v of sum) assert.ok(Math.abs(v / size ** 2) < 0.03);
  }
});

test('Wasser: Die Wellen bleiben auf dem Meer stehen, wenn das Boot fährt', () => {
  const wrap = (v) => Math.abs(v - Math.round(v));
  for (const layer of NORMALS.LAYERS) {
    const a = NORMALS.drift(layer, 0, 0, 7), b = NORMALS.drift(layer, 30, 40, 7), way = Math.hypot(30, 40) / layer[1];
    const turn = layer[2] * Math.PI / 180, want = [(Math.cos(turn) * 30 - Math.sin(turn) * 40) / layer[1], (Math.sin(turn) * 30 + Math.cos(turn) * 40) / layer[1]];
    assert.ok(Math.abs(Math.hypot(...want) - way) < 1e-9);
    for (const i of [0, 1]) { assert.ok(b[i] >= 0 && b[i] < 1); assert.ok(wrap(b[i] - a[i] - want[i]) < 1e-9); }
  }
});

test('Wasser: Ohne WebGL 2 zeichnet die einfachere See', () => {
  let drawn = 0;
  const context = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} };
  globalThis.document = { createElement: () => ({ getContext: (type) => (type === '2d' ? context : null) }) };
  try { assert.equal(WATER.sea({ drawImage() { drawn++; } }, 'test', 16, 12, 0, 0, ['#111111', '#222222', '#333333', '#444444', '#555555'], 0, 1, 0), false); } finally { delete globalThis.document; }
  assert.equal(drawn, 1);
});
