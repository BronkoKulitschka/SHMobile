const test = require('node:test');
const assert = require('node:assert');
const SIM = require('../app/sim.js');
const WORLD = require('../app/world.js');
const I18N = require('../app/i18n.js');
const BOOK = require('../app/shipbook.js');
const { find, MISSIONS } = require('../app/missions.js');

// Einsatz mit einem Schiff querab im Glas, d Meter weg. turned: Kurs relativ zum Blick
function facing(mission, id, d = 1000, turned = 90) {
  const s = SIM.newGame('standard', find(mission)), ship = s.ships.find((x) => x.id === id);
  s.ships = [ship];
  Object.assign(s.boat, { x: 5000, y: 5000, depth: 12, depthOrder: 1, scopeUp: true, throttle: 1 });
  WORLD.use(null); s.plan = { ...s.plan, chart: undefined, groups: s.plan.groups.map((q) => ({ ...q, speed: 0, route: [[0, 0], [1, 0]] })) };
  s.boat.x = 6500; s.boat.y = 2600; // freies Wasser der Inselwelt
  const look = () => { Object.assign(ship, { x: 6500 + d, y: 2600, heading: 90 + turned }); return { bearing: 90, zoom: 4 }; };
  const hold = (seconds = 2) => { for (let t = 0; t < seconds; t += 0.25) { look(); stepOnly(s, ship, look); } };
  return { s, ship, hold };
}
// Nur Entdecken und Skizze zählen hier, die Schiffe sollen stehen bleiben
function stepOnly(s, ship, look) { ship.offset = 0; const p = s.plan.groups[ship.group]; p.route = [[ship.x, ship.y], [ship.x + Math.sin(ship.heading * Math.PI / 180), ship.y - Math.cos(ship.heading * Math.PI / 180)]]; s.plan.groups[ship.group] = { ...p, loop: false }; s.convoy[ship.group] = 0; SIM.step(s, 0.25, look()); }

test('Ein entdecktes Schiff heißt nur Kontakt, bis der Spieler es bestimmt, auch falsch', () => {
  I18N.lang = 'de';
  const { s, hold } = facing('tanker', 'tanker');
  assert.equal(SIM.identify(s, 'tanker', 'tanker'), false, 'ohne Skizze geht es nicht');
  hold();
  assert.ok(s.contacts.tanker.seen); assert.equal(SIM.knownAs(s, 'tanker'), null); assert.match(BOOK.nameOf(s, 'tanker'), /^Kontakt \d$/);
  assert.equal(SIM.identify(s, 'tanker', 'quatsch'), false);
  assert.ok(SIM.identify(s, 'tanker', 'grosstanker')); assert.match(BOOK.nameOf(s, 'tanker'), /Morgenrot/);
  assert.ok(SIM.identify(s, 'tanker', 'tanker')); assert.match(BOOK.nameOf(s, 'tanker'), /Bernstein/);
  assert.ok(SIM.identify(s, 'tanker', null)); assert.match(BOOK.nameOf(s, 'tanker'), /^Kontakt/);
});

test('Ein Handelsschiff steht nur bei einem Kontakt, Wachboote bei mehreren', () => {
  const s = SIM.newGame('standard', find('tanker'));
  for (const x of s.ships) s.sketches[x.id] = { a: 90, d: 500, q: 1 };
  SIM.identify(s, 'tanker', 'tanker'); SIM.identify(s, 'grosstanker', 'tanker'); assert.deepEqual(s.known, { grosstanker: 'tanker' });
  SIM.identify(s, 'dachs', 'wachboot'); SIM.identify(s, 'wachboot', 'wachboot'); assert.equal(s.known.dachs, 'wachboot');
  I18N.lang = 'de'; assert.equal(BOOK.nameOf(s, 'dachs'), 'Wachboot');
});

test('Skizze: nah und von der Seite gut, spitz oder fern schlecht, die beste bleibt', () => {
  const q = (d, turned) => { const f = facing('tanker', 'tanker', d, turned); f.hold(3); return f.s.sketches.tanker.q; };
  assert.ok(q(1000, 90) >= SIM.SKETCH.good); assert.ok(q(1000, 5) < SIM.SKETCH.good); assert.ok(q(2700, 90) < SIM.SKETCH.good);
});

test('Messen verrät die ungefähre Länge', () => {
  const { s, hold } = facing('tanker', 'tanker'); hold();
  assert.equal(s.sketches.tanker.len, undefined);
  SIM.setRange(s, SIM.dist(s.boat, s.ships.find((x) => x.id === 'tanker')) * 1.1); assert.ok(SIM.measure(s, 'tanker')); assert.ok(Math.abs(s.sketches.tanker.len - 130) <= 15);
});

test('Beobachten: zählt erst, wenn alle Einträge stimmen, und verrät keinen falschen', () => {
  const s = SIM.newGame('standard', find('watch')), goal = s.plan.goals[0], state = () => { const g = SIM.goalState(s, goal); return `${g.have}/${g.need}`; };
  for (const id of goal.ids) s.sketches[id] = { a: 90, d: 500, q: 1 };
  assert.equal(state(), '0/3');
  SIM.identify(s, 'frachter', 'kohle'); assert.equal(state(), '1/3');
  SIM.identify(s, 'tanker', 'tanker'); SIM.identify(s, 'dampfer', 'dampfer'); assert.equal(state(), '2/3'); assert.ok(!SIM.met(s, goal));
  SIM.identify(s, 'frachter', 'frachter'); assert.equal(state(), '3/3');
});

test('Das falsche Schiff zu versenken bringt den Auftrag nicht voran', () => {
  const s = SIM.newGame('standard', find('tanker'));
  assert.ok(SIM.wanted(s, 'tanker') && SIM.wanted(s, 'dampfer') && SIM.wanted(s, 'dachs')); assert.ok(!SIM.wanted(s, 'grosstanker'));
  s.ships.find((x) => x.id === 'grosstanker').sunkAt = s.time; s.sunk = 1;
  assert.ok(!SIM.goalsMet(s)); assert.equal(SIM.knownAs(s, 'grosstanker'), 'grosstanker', 'gesunken ist es bekannt');
});

test('Jedes Schiff im Buch hat ein Merkmal, und jeder Einsatz mit Versenken nennt sein Ziel', () => {
  for (const id of SIM.BOOK) assert.ok(SIM.defs[id].mark?.de && SIM.defs[id].mark?.en && (SIM.isEscort(id) || SIM.defs[id].look), id);
  for (const id of Object.keys(SIM.defs).filter((k) => !/^boot/.test(k))) assert.ok(SIM.BOOK.includes(SIM.bookOf(id)), id);
  for (const m of MISSIONS) for (const q of m.goals) if (q.type === 'sink') assert.ok(q.ids?.length, m.id);
});

test('In Übungen und Arcade sind Schiffe bekannt, in der Übung zum Bestimmen nicht', () => {
  assert.equal(SIM.knownAs(SIM.newDrill('scope'), 'tanker'), 'tanker');
  const s = SIM.newDrill('identify'); assert.equal(SIM.knownAs(s, 'tanker'), null);
  for (const id of ['tanker', 'grosstanker']) for (let i = 0; i < 40; i++) { s.boat.scopeUp = true; SIM.step(s, 0.25, { bearing: SIM.bearing(s.boat, s.ships.find((x) => x.id === id)), zoom: 4 }); }
  assert.equal(s.drill.step, 1);
  SIM.identify(s, 'tanker', 'grosstanker'); SIM.step(s, 0.25, null); assert.equal(s.status, 'playing');
  SIM.identify(s, 'tanker', 'tanker'); SIM.identify(s, 'grosstanker', 'grosstanker'); SIM.step(s, 0.25, null); assert.equal(s.status, 'won');
});
