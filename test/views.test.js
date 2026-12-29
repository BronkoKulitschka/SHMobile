const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'optics', 'views']) require(`../app/${f}.js`);
const { VIEWS } = globalThis;

test('Zentrale: Der Hintergrund springt bei Tempoänderungen nicht, auch spät am Tag', () => {
  const dt = 1 / 60;
  let time = 3000, speed = 0, last = VIEWS.travel(time, speed);
  const drive = (want, frames) => {
    const from = last;
    for (let i = 0; i < frames; i++) {
      time += dt; speed += Math.max(-0.35 * dt, Math.min(0.35 * dt, want - speed));
      const now = VIEWS.travel(time, speed);
      assert.ok(Math.abs(now - last) <= 8 * 1.4 * dt + 1e-6, `Sprung um ${now - last} Bildpunkte`);
      last = now;
    }
    return last - from;
  };
  assert.ok(drive(8, 1800) > 0);
  drive(0, 1800);
  assert.ok(drive(-2, 600) < 0, 'rückwärts läuft er andersherum');
});

test('Zentrale: Eine neue Fahrt oder ein Stationswechsel verschiebt den Hintergrund nicht', () => {
  const at = VIEWS.travel(5000, 8);
  assert.equal(VIEWS.travel(100, 8), at);
  assert.equal(VIEWS.travel(900, 8), at);
});

test('Zentrale: U-Boote haben Turm und Sehrohr aus demselben Modell wie die Bootsauswahl', () => {
  const { ART, CRAFT } = globalThis;
  for (const type of CRAFT.submarines) {
    const plan = ART.planOf(type), parts = ART.craft(type, '#123456').parts, tower = parts.find((q) => q[5] === 't');
    assert.ok(Math.abs(plan.tower[1] / (plan.stern + plan.nose) - tower[1]) < 0.01, `${type}: Turmbreite`);
    assert.equal(parts.filter((q) => q[6] === 'scope').length, 2, `${type}: Sehrohr`);
    assert.ok(plan.scope <= plan.water, `${type}: Sehrohr passt ins Bild`);
  }
});

test('Zoomstufen: Periskop und Fernglas haben je eigene, + und − gehen Stufe für Stufe bis zum Anschlag', () => {
  const { OPTICS } = globalThis;
  for (const surfaced of [false, true]) {
    const list = OPTICS.zooms(surfaced); assert.ok(list.length >= 4); assert.equal(list[0], 1);
    let z = 1; for (const want of [...list.slice(1), list.at(-1)]) { z = OPTICS.closer(z, 1, surfaced); assert.equal(z, want); }
    for (const want of [...list.slice(0, -1).reverse(), 1]) { z = OPTICS.closer(z, -1, surfaced); assert.equal(z, want); }
  }
  assert.equal(OPTICS.fit(8, true), 7); assert.equal(OPTICS.fit(10, false), 8); assert.equal(OPTICS.fit(1, true), 1);
});

test('Zoomstufen: Zwei Finger springen an der Grenze nicht hin und her', () => {
  const { OPTICS } = globalThis, edge = Math.sqrt(2 * 4);
  assert.equal(OPTICS.pinch(2, edge * 1.03, false), 2); assert.equal(OPTICS.pinch(4, edge * 0.97, false), 4);
  assert.equal(OPTICS.pinch(2, 3.6, false), 4); assert.equal(OPTICS.pinch(1, 40, false), 8); assert.equal(OPTICS.pinch(8, 0.1, false), 1);
});
