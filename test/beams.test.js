const test = require('node:test');
const assert = require('node:assert');
const { governor, project, open, sun, cone } = require('../app/beams.js');

const run = (g, n, dt, where = 'look') => { for (let i = 0; i < n; i++) g.frame(typeof dt === 'function' ? dt(g.on) : dt, where); };

test('Licht: Bei flüssigem Bild bleibt es an', () => { const g = governor(); run(g, 1000, 1 / 60); assert.ok(g.on); });
test('Licht: Bremst es, schaltet es sich ab', () => { const g = governor(); run(g, 1000, (on) => (on ? 1 / 25 : 1 / 50)); assert.ok(!g.on); run(g, 1000, 1 / 60); assert.ok(!g.on); });
test('Licht: Ist etwas anderes langsam, bleibt es an', () => { const g = governor(); run(g, 1000, 1 / 30); assert.ok(g.on); });
test('Licht: Ansichtswechsel und Pausen verfälschen die Messung nicht', () => {
  const g = governor(); run(g, 91, 1 / 20); assert.ok(!g.on, 'Versuch ohne Licht läuft'); g.frame(1 / 60, 'control'); assert.ok(g.on, 'Versuch abgebrochen');
  const h = governor(); run(h, 1000, 3); assert.ok(h.on); run(h, 1000, 1 / 10, null); assert.ok(h.on);
});

test('Scheinwerfer: Kegel liegt dort im Bild, wo Schiff und Ziel sind', () => {
  const eye = { x: 0, y: 0, bearing: 90, f: 400 }, ship = { x: 800, y: 0, up: 17, reach: 300, spread: 3 };
  const left = project(eye, 200, 150, { ...ship, bearing: 0 }); // nach Norden, beim Blick nach Osten also nach links
  assert.ok(Math.abs(left.x0 - 200) < 1e-6 && left.x1 < left.x0 && left.y0 < 150 && left.y1 > 150 && left.pool > 0); assert.equal(left.glare, 0);
  const near = project(eye, 200, 150, { ...ship, bearing: 270, reach: 900 }); // genau auf die Kamera
  assert.ok(near.part < 1 && near.glare > 0.99 && near.pool === 0 && Number.isFinite(near.r1));
  assert.equal(project(eye, 200, 150, { ...ship, x: -800, bearing: 90 }), null, 'hinter der Kamera');
});

test('Licht: Ohne WebGL 2 zeichnet es nichts und meldet das', () => {
  globalThis.document = { createElement: () => ({ getContext: () => null }) };
  try { assert.equal(open('look', 10, 10), null); assert.equal(sun({}, 10, 10, 0, 0, {}), false); assert.equal(cone({}, 10, 10, 0, 0, {}), false); } finally { delete globalThis.document; }
});
