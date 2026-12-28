const test = require('node:test');
const assert = require('node:assert');
const WORLD = require('../app/world.js');
const SIM = require('../app/sim.js');
const CHARTS = require('../app/charts.js');
const ARENA = require('../app/arena.js');
const { play } = require('../tools/autoplay.js');

// Wiederholbarer Zufall
const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const isle = (x, y, r, seed) => ({ x, y, r, seed });
const make = (more = {}) => ({ ...CHARTS.blank('Test'), ...more });
const none = { solo: [], multi: [] };

test('Karten überstehen Speichern und Laden, fremde Werte werden begrenzt', () => {
  const c = CHARTS.classic('Nebel');
  assert.deepEqual(CHARTS.read(JSON.parse(JSON.stringify(c))), c);
  for (const bad of [null, 5, {}, { version: 1 }, { ...c, version: 2 }, { ...c, islands: 'x' }, { ...c, harbour: { x: 'a', y: 1 } }]) assert.equal(CHARTS.read(bad), null);
  const wild = CHARTS.read({ ...c, id: '<b>', name: 'x'.repeat(99), goal: 1e9, time: 'constructor', fog: 'ja', harbour: { x: -5, y: 1e9 },
    islands: [...Array(99).fill(isle(1, 1, 1e9, 7)), null], ships: [null, { id: '__proto__', x: 1, y: 1 }, { id: 'tanker', x: 1e9, y: 0, path: [...Array(50).fill([5, 5]), 'x'] }, { id: 'tanker', x: 1, y: 1 }] });
  assert.match(wild.id, /^\w+$/); assert.equal(wild.name.length, CHARTS.LIMITS.name);
  assert.equal(wild.islands.length, CHARTS.LIMITS.islands); assert.equal(new Set(wild.islands.map((i) => i.seed)).size, wild.islands.length);
  assert.ok(wild.islands.every((i) => i.r === CHARTS.LIMITS.r[1]));
  assert.equal(wild.ships.length, 1); assert.equal(wild.ships[0].path.length, CHARTS.LIMITS.path);
  assert.deepEqual([wild.time, wild.fog, wild.goal], [0, false, CHARTS.CARGO.length]);
  assert.deepEqual(CHARTS.read(wild), wild);
});

test('Die Spielwelt kommt nach einer eigenen Karte unverändert zurück', () => {
  const depth = SIM.depthAt(5000, 4600), harbour = WORLD.harbour;
  SIM.newGame('standard', CHARTS.toPlan(make({ ships: [{ id: 'tanker', x: 6000, y: 3000, path: [] }] })));
  assert.equal(SIM.depthAt(5000, 4600), 90);
  SIM.newGame();
  assert.equal(SIM.depthAt(5000, 4600), depth); assert.equal(WORLD.harbour, harbour); assert.equal(WORLD.chart, null);
});

test('Prüfung nennt, was dem Spielen im Weg steht', () => {
  const tanker = { id: 'tanker', x: 6000, y: 3000, path: [] };
  assert.deepEqual(CHARTS.problems(make({ ships: [tanker] })), none);
  assert.deepEqual(CHARTS.problems(make()), { solo: ['chNoCargo'], multi: [] });
  assert.deepEqual(CHARTS.problems(make({ ships: [{ ...tanker, id: 'wachboot' }] })).solo, ['chNoCargo']);
  assert.deepEqual(CHARTS.problems(make({ ships: [tanker], islands: [isle(6000, 3000, 400, 1)] })), { solo: ['chShipLand'], multi: ['chShipLand'] });
  assert.deepEqual(CHARTS.problems(make({ ships: [{ ...tanker, path: [[8000, 3000]] }], islands: [isle(7000, 3000, 400, 1)] })).solo, ['chShipLand']);
  assert.deepEqual(CHARTS.problems(make({ ships: [tanker], islands: [isle(1600, 8400, 400, 1)] })).solo, ['chHarbourLand']);
  assert.deepEqual(CHARTS.problems(make({ ships: [{ ...tanker, x: 9000, y: 9000 }], islands: [isle(5000, 5000, 1200, 1), isle(5000, 3200, 1200, 2), isle(5000, 6800, 1200, 3), isle(3300, 5000, 1200, 4), isle(6700, 5000, 1200, 5)] })).multi, ['chNoRoom']);
  // Ein Ring aus Inseln schließt das Schiff ein
  const ring = Array.from({ length: 12 }, (_, i) => isle(Math.round(6000 + Math.sin(i * Math.PI / 6) * 1500), Math.round(3000 + Math.cos(i * Math.PI / 6) * 1500), 600, i + 1));
  assert.deepEqual(CHARTS.problems(make({ ships: [tanker], islands: ring })).solo, ['chNoWay']);
  assert.equal(WORLD.chart, null);
});

test('Liegt auf dem Rückweg Land, fährt das Schiff denselben Weg zurück', () => {
  const c = make({ islands: [isle(5000, 3000, 500, 1)] }), ship = { id: 'tanker', x: 4000, y: 3000, path: [[5000, 1800], [6000, 3000]] };
  assert.equal(CHARTS.on(c, () => CHARTS.routeOf(ship)).length, 4);
  assert.equal(CHARTS.routeOf({ ...ship, path: [[5000, 1800], [6000, 1500]] }).length, 3);
  assert.ok(CHARTS.on(c, () => CHARTS.shipOk(ship)));
});

test('Zufallskarten sind solo und im Arcade-Modus spielbar', () => {
  for (let i = 1; i <= 12; i++) {
    const c = CHARTS.random('Z', dice(i));
    assert.deepEqual(CHARTS.problems(c), none, String(i));
    assert.deepEqual(CHARTS.read(c), c);
  }
});

test('Eigene Karten lassen sich solo gewinnen und unterwegs speichern', () => {
  for (const seed of [2, 5]) {
    const c = CHARTS.random('Z', dice(seed)), plan = CHARTS.toPlan({ ...c, goal: 1, fog: false }, dice(seed));
    const saved = JSON.parse(JSON.stringify(SIM.newGame('standard', plan)));
    SIM.newGame();
    assert.ok(SIM.usable(saved));
    assert.equal(play(SIM.upgrade(saved), 20000).status, 'won', String(seed));
  }
});

test('Arcade: Startplätze und Regeln passen zur eigenen Karte', () => {
  const c = CHARTS.classic('N'), a = ARENA.newArena([0, 1, 2, 3, 4, 5], { chart: c });
  for (const p of a.players) { assert.ok(SIM.depthAt(p.boat.x, p.boat.y) > 40); assert.ok(SIM.dist(p.boat, a.zone) < a.zone.r); }
  assert.deepEqual([a.zone.x, a.zone.y], [c.zone.x, c.zone.y]);
  assert.equal(a.goal, ARENA.RULES.points.goal);
  assert.equal(ARENA.newArena([0, 1], { chart: make() }).goal, ARENA.RULES.goal);
  // Schiffe außerhalb des Reviers fahren nicht mit
  assert.equal(ARENA.newArena([0, 1], { chart: make({ ships: [{ id: 'tanker', x: 500, y: 500, path: [] }] }) }).ships.length, 0);
  // Die Prüfung rechnet mit denselben Revieren wie die Runde
  for (const z of [ARENA.RULES.zone, ARENA.RULES.duel]) assert.ok(CHARTS.ZONES.some((q) => q.r === z.r && q.start === z.start));
});

// Boot 0 liegt 700 m südlich eines ankernden Schiffs
function meet(id, depth = 0) {
  const a = ARENA.newArena([0, 1], { chart: make({ ships: [{ id, x: 5000, y: 4300, path: [] }] }), random: () => 0.5 }), [p, o] = a.players;
  Object.assign(p.boat, { x: 5000, y: 5000, heading: 90, targetHeading: 90, depth, depthOrder: depth > 13 ? 2 : depth ? 1 : 0 }); p.safeUntil = 0;
  Object.assign(o.boat, { x: 5000, y: 6900 });
  return a;
}
// seconds: Sekunden bei vierfacher Zeit, unabhängig von RULES.pace
const run = (a, seconds) => { for (let t = 0; t < seconds && !a.over; t += 1 / 30) ARENA.step(a, 4 / ARENA.RULES.pace / 30); };

test('Arcade: Ein versenktes Schiff bringt einen Punkt, ein Mitspieler zwei', () => {
  const a = meet('tanker', 12);
  ARENA.fire(a, 0, 0); run(a, 16);
  assert.equal(a.players[0].score, 1); assert.equal(a.over, false);
  const v = ARENA.viewFor(a, 0);
  assert.ok(v.arcade.points && v.ships.some((s) => s.id === 'tanker' && s.sunkAt));
  const o = a.players[1];
  Object.assign(o.boat, { x: 5000, y: 5700, heading: 90, targetHeading: 90, depth: 0, depthOrder: 0, speed: 0 }); o.safeUntil = 0; o.waypoint = null;
  Object.assign(a.players[0].boat, { x: 5000, y: 5000 }); a.players[0].reload = 0;
  ARENA.fire(a, 0, 180); run(a, 16);
  assert.equal(a.players[0].score, 3); assert.ok(a.endAt !== null);
});

test('Arcade: Begleitboote greifen U-Boote an, bekommen aber keine Punkte', () => {
  for (const depth of [0, 12]) {
    const a = meet('wachboot', depth), p = a.players[0];
    if (depth) p.boat.y = 4550;
    let hurt = false;
    for (let i = 0; i < 60 && !hurt; i++) { run(a, 1); hurt = p.boat.hull < p.boat.maxHull || p.sunkAt !== null; }
    assert.ok(hurt, `Tiefe ${depth}`);
    run(a, 60);
    assert.ok(a.players.every((q) => q.score === 0)); assert.equal(a.over, false);
  }
});

test('Arcade: Schiffe der Karte verraten sich nur, wenn das Boot sie bemerkt', () => {
  const a = meet('tanker', 45);
  run(a, 0.5);
  assert.ok(SIM.dist(ARENA.viewFor(a, 0).ships.find((s) => s.id === 'tanker'), a.players[0].boat) > 1e5);
});

test('Jede Karte hat eine eigene Kennung, auch Kopien und doppelte aus alten Ständen', () => {
  const c = CHARTS.blank('A'), copy = CHARTS.read({ ...JSON.parse(JSON.stringify(c)), id: null });
  assert.equal(typeof copy.id, 'string'); assert.notEqual(copy.id, 'null'); assert.notEqual(copy.id, c.id);
  const list = CHARTS.readAll(JSON.parse(JSON.stringify([c, c, { ...c, id: null }, { ...c, id: null }])));
  assert.equal(new Set(list.map((q) => q.id)).size, 4); assert.equal(list[0].id, c.id);
});
