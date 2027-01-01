const test = require('node:test');
const assert = require('node:assert');
const { double } = require('../app/fine.js');
const grow = (rows) => { const w = rows[0].length, h = rows.length, out = double(Uint32Array.from(rows.join(''), Number), w, h); return Array.from({ length: h * 2 }, (_, y) => [...out.slice(y * w * 2, (y + 1) * w * 2)].join('')); };

test('Verdoppeln: gerade Kanten und Rasterung bleiben, wie sie sind', () => {
  assert.deepEqual(grow(['11', '22']), ['1111', '1111', '2222', '2222']);
  const dots = ['1111', '1211', '1112', '1111'];
  assert.deepEqual(grow(dots), dots.flatMap((r) => { const q = [...r].map((c) => c + c).join(''); return [q, q]; }));
});

test('Verdoppeln: Treppen an schrägen Kanten werden halb so grob', () => {
  const out = grow(['1111', '1122', '1222', '2222']);
  assert.equal(out[2][4], '1', 'die vordere Ecke der Stufe ist abgerundet');
  assert.equal(out[3][4], '2');
});
