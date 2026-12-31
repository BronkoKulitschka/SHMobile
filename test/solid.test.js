const test = require('node:test'), assert = require('node:assert');
globalThis.KIT = require('../app/kit.js');
globalThis.ART = { SHIPS: { cargo: KIT.build('cargo') } };
const SOLID = require('../app/solid.js');

const cargo = () => SOLID.model('cargo', 110);
const close = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} statt ${b}`);

test('Das 3D-Modell behält Länge und höchste Stelle aus dem Baukasten, damit die Entfernungsmessung stimmt', () => {
  const m = cargo(), us = m.hull.filter((_, i) => i % 6 === 0);
  close(Math.max(...us) - Math.min(...us), 110, 0.01);
  const top = (list) => Math.max(...list.map((q) => q[1] + q[4]));
  close(Math.max(top(m.boxes), top(m.tubes)), Math.max(...ART.SHIPS.cargo.parts.map((q) => q[2] + q[3])));
});

test('Jedes Teil steht über dem Rumpf und das Schiff ist auf beiden Seiten gleich', () => {
  const m = cargo();
  for (const list of [m.boxes, m.tubes, m.boats]) for (const [u, , v, a, , c] of list) {
    assert.ok([u, v, a, c].every(Number.isFinite));
    assert.ok(Math.abs(v) + c <= m.beam / 2 + 0.01, 'ragt seitlich heraus');
    if (v) assert.ok(list.some((q) => q[0] === u && q[2] === -v), 'fehlt auf der anderen Seite');
  }
  assert.ok(m.hull.every(Number.isFinite));
});

test('Von der Seite und in der Mitte gilt derselbe Maßstab wie beim flachen Schiff', () => {
  const eye = SOLID.camera(110, 200, 100, 2, 90, 800), bow = eye.at(55, 0, 0), top = eye.at(0, 30, 0);
  close(bow.x, 310, 0.5); close(bow.y, 100, 0.5); /* der Kurs rastet in feinen Schritten */ close(top.x, 200); close(top.y, 40);
});

test('Kommt der Bug näher, wird er größer und reicht höchstens um dip unter die Wasserlinie', () => {
  const eye = SOLID.camera(110, 200, 100, 4, 180, 300), bow = eye.at(55, 0, 0), stern = eye.at(-55, 0, 0);
  assert.ok(bow.k > 4 && stern.k < 4);
  assert.ok(bow.y > 100 && bow.y <= 100 + SOLID.dip(110, 4, 300)); assert.ok(stern.y < 100);
});

test('Ganz nah bleibt die Perspektive begrenzt', () => {
  for (const away of [0.1, 10, 60]) assert.ok(SOLID.camera(110, 0, 0, 1, 180, away).at(55, 0, 0).k < 1.4);
});

test('Ohne Grafikkarte zeichnet das Spiel das Schiff flach', () => {
  assert.equal(SOLID.ready(), false);
  assert.equal(SOLID.draw(null, 'cargo', 110, 0, 0, 1, 90, 0, 500, null), false);
});
