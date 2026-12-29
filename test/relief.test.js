const test = require('node:test');
const assert = require('node:assert');
for (const f of ['relief', 'art']) require(`../app/${f}.js`);
const { RELIEF, ART } = globalThis;

test('Relief: Normalen haben Länge 1 und zeigen immer zum Betrachter', () => {
  for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) {
    const n = RELIEF.tone(x, y).match(/\d+/g).map((v) => v / 127.5 - 1);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 0.02 && n[2] > 0);
  }
  assert.equal(RELIEF.tone(0, 0), 'rgb(128,128,255)');
});

test('Relief: Licht steht richtig zum Blick', () => {
  const sun = [{ bearing: 70, up: 20, color: '#ffffff', power: 1 }], at = (brg, more) => RELIEF.toward(sun, brg, more)[0];
  assert.ok(at(70).z < -0.8, 'Blick zur Sonne: Gegenlicht');
  assert.ok(at(250).z > 0.8, 'Sonne im Rücken: Licht von vorn');
  assert.ok(at(340).x > 0.8 && at(160).x < -0.8, 'rechts und links');
  assert.ok(at(70, { floor: true }).y > 0.8 && at(70, { floor: true }).z > 0, 'Deck: Sonne voraus kommt im Bild von oben');
  for (const brg of [0, 70, 200]) assert.ok(Math.abs(Math.hypot(at(brg).x, at(brg).y, at(brg).z) - 1) < 1e-9);
  assert.equal(RELIEF.toward([{ ...sun[0], power: 0 }], 0).length, 0);
  const q = RELIEF.turned([{ x: 0, y: 0, z: 1 }], 90)[0]; assert.ok(Math.abs(q.x + 1) < 1e-9 && Math.abs(q.z) < 1e-9);
});

test('Relief: Ohne WebGL 2 zeichnen Schiffe wie bisher', () => {
  let drawn = 0;
  const g = { canvas: { width: 300, height: 200 }, fillRect() { drawn++; }, drawImage() {}, getTransform: () => ({ a: 1, e: 0, f: 0 }) };
  assert.equal(RELIEF.ready(), false);
  RELIEF.lit(RELIEF.DAYLIGHT, () => ART.ship(g, 'cargo', 120, 150, 150, 1.5, 90, 0, true));
  assert.ok(drawn > 100); assert.equal(RELIEF.given, null);
});

test('Relief: Karten, Anzeigen und Tafeln sind als flach angemeldet, Griffe nicht', () => {
  require('../app/table.js');
  const g = { canvas: {} }, flat = (marks, x, y) => { for (const [a, b, w, h] of [...marks].reverse()) if (h ? x >= a && y >= b && x < a + Math.abs(w) && y < b + Math.abs(h) : Math.hypot(x - a, y - b) <= Math.abs(w)) return w > 0; return false; };
  RELIEF.flat(g, 10, 10, 50, 40); RELIEF.raised(g, 30, 30, 8); RELIEF.flat(g, 30, 30, 3);
  assert.deepEqual([[12, 12], [35, 30], [30, 30], [5, 5]].map(([x, y]) => flat(g.canvas.marks, x, y)), [true, false, true, false]);
  const sheet = globalThis.TABLE.flats(100, 80, 400);
  assert.ok(flat(sheet, 300, 280) && flat(sheet, 100, 280), 'Kartenbogen samt Rand');
  assert.ok(!flat(sheet, 94, 74) && !flat(sheet, 506, 486), 'Bleigewichte');
  assert.ok(!flat(sheet, 60, 300), 'Tisch');
});
