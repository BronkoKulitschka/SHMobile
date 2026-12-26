const test = require('node:test');
const assert = require('node:assert');
const SIM = require('../app/sim.js');
const WORLD = require('../app/world.js');
const CAREER = require('../app/career.js');
const { MISSIONS, find } = require('../app/missions.js');

function finished(id, change = () => {}) {
  const s = SIM.newGame('standard', find(id));
  s.status = 'won'; change(s);
  return s;
}
const sink = (s, ...ids) => { for (const x of s.ships) if (ids.includes(x.id)) { x.sunkAt = 1; s.sunk++; } };

test('Sterne, Ansehen und nächster Einsatz', () => {
  const c = CAREER.fresh();
  assert.equal(CAREER.unlocked(c, 'first'), true); assert.equal(CAREER.unlocked(c, 'watch'), false);
  const r = CAREER.record(c, finished('first', (s) => sink(s, 'kohle')));
  assert.equal(r.stars, 3); assert.equal(r.gained, 340); assert.equal(r.promoted, true); assert.equal(r.opened.id, 'watch');
  assert.equal(CAREER.unlocked(c, 'watch'), true);
});

test('Ein schlechteres Ergebnis nimmt nichts weg, ein Fehlschlag bringt nichts', () => {
  const c = CAREER.fresh();
  CAREER.record(c, finished('first', (s) => sink(s, 'kohle')));
  const worse = CAREER.record(c, finished('first', (s) => { sink(s, 'kohle'); s.fired = 9; s.boat.hull = 1; }));
  assert.equal(worse.stars, 1); assert.equal(worse.gained, 0); assert.equal(CAREER.total(c), 340);
  CAREER.record(c, finished('watch', (s) => { s.status = 'lost'; }));
  assert.equal(CAREER.stars(c, 'watch'), 0);
});

test('Ausbauten kosten Ansehen, wirken aufs Boot und ändern den Rang nicht', () => {
  const c = CAREER.fresh();
  assert.equal(CAREER.buy(c, 'hull'), false);
  c.best.first = { stars: 3, points: 340 };
  const rank = CAREER.rank(CAREER.total(c));
  assert.equal(CAREER.buy(c, 'hull'), true); assert.equal(CAREER.free(c), 190); assert.equal(CAREER.buy(c, 'hull'), false);
  assert.equal(CAREER.rank(CAREER.total(c)), rank);
  assert.equal(SIM.newGame('standard', find('first'), CAREER.mods(c)).boat.maxHull, SIM.newGame().boat.maxHull + 3);
});

test('Beschädigte Karriere wird bereinigt, der höchste Rang ist erreichbar', () => {
  for (const bad of [null, 5, {}, { version: 1, best: { first: { stars: 'x' }, weg: { stars: 3 } }, upgrades: { hull: -2, weg: 1 } }]) assert.deepEqual(CAREER.read(bad), CAREER.fresh());
  const most = MISSIONS.reduce((n, m) => { const s = finished(m.id); sink(s, ...s.ships.filter((x) => !SIM.isEscort(x.id)).map((x) => x.id)); return n + 300 + CAREER.score(s).points - CAREER.score(s).stars * 100; }, 0);
  assert.ok(most >= CAREER.RANKS.at(-1), String(most));
});

test('Wasserbomben beschädigen getauchte Boote, die Besatzung repariert', () => {
  const s = SIM.newGame(); Object.assign(s.boat, { x: 2600, y: 4100, depth: 12, depthOrder: 1 }); // nicht im Hafen, dort wird sofort repariert
  s.charges.push({ x: s.boat.x, y: s.boat.y, t: s.time });
  const events = []; for (let i = 0; i < 40; i++) events.push(...SIM.step(s, 0.25, null));
  assert.ok(events.some((e) => e.key === 'evHurt')); assert.ok(s.boat.hull < s.boat.maxHull);
  const broken = SIM.repairing(s); assert.ok(broken);
  for (let i = 0; i < 400; i++) SIM.step(s, 0.25, null);
  assert.equal(s.damage[broken], 0);
});

test('Köder lenkt die Suche ab, geht aber nur getaucht', () => {
  const s = SIM.newGame();
  assert.equal(SIM.dropDecoy(s), false);
  s.boat.depth = 45; s.boat.depthOrder = 2; s.suspicion = 0.9;
  assert.equal(SIM.dropDecoy(s), true); assert.equal(SIM.dropDecoy(s), false);
  const at = { ...s.lastKnown }; Object.assign(s.boat, { throttle: 4 });
  Object.assign(s.ships[3], { x: s.boat.x + 150, y: s.boat.y });
  for (let i = 0; i < 80; i++) SIM.step(s, 0.25, null);
  assert.deepEqual(s.lastKnown, at); assert.ok(s.suspicion < 0.9);
});

test('Spielstand der vorigen Fassung läuft weiter', () => {
  const old = SIM.newGame(); old.convoy = 2000;
  for (const k of ['plan', 'seed', 'alarm', 'began', 'lost', 'charges', 'blasts', 'shells', 'damage', 'decoys']) delete old[k];
  for (const x of old.ships) { delete x.group; delete x.offset; }
  delete old.boat.hull; delete old.boat.maxHull;
  assert.ok(SIM.usable(old));
  const s = SIM.upgrade(JSON.parse(JSON.stringify(old)));
  for (let i = 0; i < 40; i++) SIM.step(s, 0.25, null);
  assert.equal(s.status, 'playing'); assert.equal(s.boat.hull, s.boat.maxHull); assert.ok(s.ships.every((x) => Number.isFinite(x.x)));
  assert.equal(SIM.dist(s.ships[0], SIM.routePoint(s.convoy[0])) < 1, true); assert.ok(WORLD.ships.length === 3);
});
