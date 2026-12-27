const test = require('node:test');
const assert = require('node:assert');
const SIM = require('../app/sim.js');
const WORLD = require('../app/world.js');
const COAST = require('../app/coast.js');
const REGIONS = require('../app/regions.js');
const CHARTS = require('../app/charts.js');
const ARENA = require('../app/arena.js');

test('Zu jedem Seegebiet gehört eine Küste und umgekehrt', () => {
  assert.deepEqual(Object.keys(REGIONS).sort(), [...COAST.ids].sort());
});

test('Der Abstand zur Küste stimmt mit den Umrissen überein', () => {
  const field = COAST.field('messina'), lines = COAST.outline('messina').flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]]));
  for (let x = 250; x < 10000; x += 950) for (let y = 250; y < 10000; y += 950) {
    let near = 1e9, land = false;
    for (const [a, b] of lines) {
      const dx = b[0] - a[0], dy = b[1] - a[1], t = SIM.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      near = Math.min(near, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
      if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / dy) * dx) land = !land;
    }
    assert.ok(Math.abs(Math.abs(field(x, y)) - near) < 60, `${x} ${y}`); assert.equal(field(x, y) < 0, land, `${x} ${y}`);
  }
});

for (const [id, r] of Object.entries(REGIONS)) test(`${id}: Hafen, Rundkurse und Arcade-Revier liegen im tiefen Wasser`, () => {
  const c = CHARTS.region(id);
  CHARTS.on(c, () => {
    assert.ok(SIM.depthAt(r.harbour.x, r.harbour.y) > 25);
    for (const route of r.routes) { const path = SIM.makePath(route); for (let d = 0; d < path.length; d += 20) { const p = SIM.pathPoint(path, d); assert.ok(SIM.depthAt(p.x, p.y) > 40, `${Math.round(p.x)} ${Math.round(p.y)}`); } }
  });
  assert.deepEqual(CHARTS.problems(c).multi, []);
  assert.deepEqual(CHARTS.problems(CHARTS.template(id, 'Test')), { solo: [], multi: [] });
  for (const slots of [[0, 1], [0, 1, 2, 3, 4, 5]]) for (const p of ARENA.newArena(slots, { chart: c }).players) assert.ok(SIM.depthAt(p.boat.x, p.boat.y) > 40);
  WORLD.use(null);
});

test('Küste und Hafenname gelten nur auf ihrer Karte, die Küste übersteht Speichern und Senden', () => {
  const c = CHARTS.read(JSON.parse(JSON.stringify(CHARTS.region('orkney'))));
  assert.equal(c.coast, 'orkney');
  CHARTS.on(c, () => { assert.equal(WORLD.harbour.name, 'Thurso'); assert.ok(WORLD.places.length); assert.ok(SIM.depthAt(3700, 4100) < 0); });
  assert.equal(WORLD.coast, null); assert.equal(WORLD.places.length, 0); assert.equal(WORLD.harbour.name, 'Eikhaven');
  CHARTS.on({ ...c, harbour: { x: 1500, y: 2000 } }, () => assert.equal(WORLD.harbour.name, 'Eikhaven')); // verlegter Hafen
  for (const bad of ['weg', '__proto__', 5]) assert.equal('coast' in CHARTS.read({ ...c, coast: bad }), false);
});
