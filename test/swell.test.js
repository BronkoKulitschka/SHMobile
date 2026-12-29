const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'optics', 'views']) require(`../app/${f}.js`);
const { SIM, SWELL, VIEWS } = globalThis;
const MISSIONS = require('../app/missions.js');
const times = Array.from({ length: 3000 }, (_, i) => i * 0.1);
const most = (level, surfaced, zoom, key) => Math.max(...times.map((t) => Math.abs(SWELL.at(level, surfaced, zoom, t)[key])));

test('Je rauer die See, desto stärker schwankt der Blick, auf Periskoptiefe weniger', () => {
  for (const key of ['yaw', 'roll', 'heave']) {
    assert.ok(most(0, true, 1, key) < most(1, true, 1, key) && most(1, true, 1, key) < most(2, true, 1, key), key);
    assert.ok(most(2, false, 1, key) < most(2, true, 1, key) / 2, key);
  }
});

test('Das Schwanken bleibt im mitgezeichneten Rand, und das Ziel bleibt bei jedem Zoom im Bild', () => {
  const W = 200, focal = W / 2 / Math.tan(21 * Math.PI / 180);
  for (const level of [0, 1, 2]) for (const zoom of [1, 2, 4, 7, 10, 16]) {
    const room = SWELL.margin(level, W, focal, zoom > 1);
    for (const t of times) {
      const q = SWELL.at(level, true, zoom, t), side = Math.abs(Math.tan(q.yaw * Math.PI / 180) * focal * zoom);
      assert.ok(Math.round(side) <= room.x && side < W * 0.2, `Stufe ${level}, ${zoom}×: ${side}`);
      assert.ok(Math.abs(q.heave) + Math.abs(Math.tan(q.roll * Math.PI / 180)) * W / 2 + 0.5 <= room.y);
    }
  }
});

test('Das Fadenkreuz zeigt dorthin, wohin der Blick gerade schwankt', () => {
  Object.assign(VIEWS.scope, { bearing: 359, zoom: 4, sway: { yaw: 1.5, roll: 0, heave: 0 } });
  assert.ok(Math.abs(VIEWS.bearingAt(100, 200) - 0.5) < 1e-9);
  VIEWS.scope.sway = SWELL.STILL;
  assert.ok(Math.abs(VIEWS.bearingAt(100, 200) - 359) < 1e-9);
});

test('Seegang kommt aus dem Einsatz, Übungen und alte Spielstände sind ruhig', () => {
  for (const m of MISSIONS.MISSIONS) assert.equal(SIM.swell(SIM.newGame('standard', m)), m.swell, m.id);
  assert.equal(SIM.swell(SIM.newGame()), 0);
  assert.equal(SIM.swell({ plan: { swell: 2 }, arcade: {} }), 0);
  assert.equal(SIM.swell({ plan: { swell: 2 }, drill: {} }), 0);
  for (let i = 0; i < 40; i++) assert.ok(MISSIONS.free(0).swell < 2, 'ruhige Fahrt ohne Sturm');
  assert.ok(Array.from({ length: 200 }, () => MISSIONS.free(2).swell).includes(2));
});

test('Bei Seegang misst die Mannschaft ungenauer', () => {
  const error = (swell, depth) => {
    const s = SIM.newGame(); s.plan.swell = swell; s.boat.depth = depth; s.boat.scopeUp = true;
    const x = s.ships.find((q) => !SIM.isEscort(q.id)); Object.assign(x, { x: s.boat.x + 1000, y: s.boat.y });
    s.contacts[x.id] = { seen: true };
    return SIM.measure(s, 90, 1).r - 1000;
  };
  assert.ok(error(2, 0) > error(1, 0) && error(1, 0) > error(0, 0));
  assert.ok(error(2, 12) < error(2, 0));
});
