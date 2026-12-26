const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'art', 'fleet', 'water', 'views']) require(`../app/${f}.js`);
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
