const test = require('node:test');
const assert = require('node:assert');
const CRAFT = require('../app/craft.js');
const SIM = require('../app/sim.js');
const ARENA = require('../app/arena.js');
const I18N = require('../app/i18n.js');
const { RULES } = ARENA;

// Platz 0 fährt type 0, Platz 1 liegt north Meter nördlich davon
function duel(types, north = 800, depth = 0) {
  const a = ARENA.newArena([0, 1], { goal: 3, random: () => 0, crafts: { ...types } }), [p, o] = a.players;
  a.zone = RULES.zone; // die Orte unten liegen im großen Revier
  for (const [q, y] of [[p, 7000], [o, 7000 - north]]) { Object.assign(q.boat, { x: 5000, y, heading: 90, targetHeading: 90 }); q.safeUntil = 0; }
  Object.assign(o.boat, { depth, depthOrder: depth > 13 ? 2 : depth ? 1 : 0 });
  return a;
}
// seconds: Sekunden bei vierfacher Zeit, unabhängig von RULES.pace
const run = (a, seconds) => { for (let t = 0; t < seconds && !a.over; t += 1 / 30) ARENA.step(a, 4 / RULES.pace / 30); };

test('Jeder Typ hat Namen und Beschreibung in beiden Sprachen, Unbekanntes wird zum Standardboot', () => {
  for (const id of CRAFT.ids) {
    assert.ok(CRAFT.of(id).name.de && CRAFT.of(id).name.en, id);
    assert.ok(I18N.TEXTS.de['craft_' + id] && I18N.TEXTS.en['craft_' + id], id);
  }
  for (const odd of [undefined, null, 'toString', '__proto__', 5]) assert.equal(CRAFT.of(odd), CRAFT.TYPES.standard);
  assert.equal(ARENA.newArena([0, 1], { crafts: { 0: 'quatsch' } }).players[0].type, 'standard');
});

test('Einsatz: Typ bestimmt Torpedos und Fahrt, alte Spielstände laufen weiter', () => {
  for (const id of CRAFT.submarines) assert.equal(SIM.newGame(id).ammo, CRAFT.of(id).ammo);
  const far = (type) => { const s = SIM.newGame(type); s.boat.throttle = 4; for (let i = 0; i < 160; i++) SIM.step(s, 0.25, null); return s.boat.speed; };
  assert.ok(far('cruiser') > far('standard'));
  const old = SIM.newGame(); delete old.boat.type;
  const s = SIM.upgrade(JSON.parse(JSON.stringify(old)));
  SIM.step(s, 0.25, null); assert.equal(SIM.fire(s, 0), true); assert.ok(Number.isFinite(s.boat.x));
});

test('Überwasserschiffe tauchen nicht und verbrauchen keine Batterie', () => {
  const a = duel(['corvette', 'standard']), b = a.players[0].boat;
  ARENA.order(a, 0, { n: 1, throttle: 4, depthOrder: 2 });
  run(a, 10);
  assert.equal(b.depth, 0); assert.equal(b.battery, 1); assert.ok(b.speed > 5);
});

test('Kanone trifft aufgetauchte Ziele, getauchte nicht', () => {
  const up = duel(['corvette', 'standard']);
  assert.equal(ARENA.fire(up, 0, 0), true); run(up, 6);
  assert.equal(up.players[1].boat.hull, 6 - RULES.damage.shell);
  assert.ok(ARENA.takeEvents(up, 0).some((e) => e.key === 'arcDamage') && ARENA.takeEvents(up, 1).some((e) => e.key === 'arcHurt'));
  const low = duel(['corvette', 'standard'], 800, 12);
  ARENA.fire(low, 0, 0); run(low, 8);
  assert.equal(low.players[1].boat.hull, 6); assert.equal(low.shells.length, 0);
});

test('Wasserbomben treffen getauchte Boote je nach Abstand, auch auf „Tief“, aber nie aufgetauchte oder den Werfer', () => {
  const lost = (north, depth) => { const a = duel(['corvette', 'standard'], north, depth); assert.equal(ARENA.bomb(a, 0), true); run(a, 2.5); assert.equal(a.players[0].boat.hull, a.players[0].boat.maxHull); return 6 - a.players[1].boat.hull; };
  assert.deepEqual([lost(20, 45), lost(70, 45), lost(110, 12), lost(200, 45), lost(20, 0)], [4, 2, 1, 0, 0]);
});

test('U-Boote haben keine Wasserbomben, der Vorrat der Schiffe ist begrenzt und füllt sich wieder', () => {
  const a = duel(['speedboat', 'standard'], 1500);
  assert.equal(ARENA.bomb(a, 1), false);
  assert.equal(ARENA.bomb(a, 0), true); assert.equal(ARENA.bomb(a, 0), false, 'erst nachladen');
  run(a, 2); assert.equal(ARENA.bomb(a, 0), true); run(a, 2); assert.equal(ARENA.bomb(a, 0), false);
  run(a, 16); assert.ok(a.players[0].bombs > 0);
});

test('Die Sicht nennt eigenes Fahrzeug und Rumpf, verrät aber keinen unbekannten Gegner', () => {
  const a = duel(['corvette', 'small'], 800, 45);
  run(a, 0.5);
  const v = ARENA.viewFor(a, 0);
  assert.deepEqual([v.boat.type, v.boat.hull, v.bombs], ['corvette', 8, 6]);
  assert.equal(v.ships[0].type, undefined); assert.ok(SIM.dist(v.ships[0], v.boat) > 1e5);
  assert.equal(SIM.defs.boot1.length, CRAFT.of('small').length);
});

test('Zufällige Runden mit allen Typen bleiben gültig', () => {
  let n = 7; const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647;
  const a = ARENA.newArena([0, 1, 2, 3, 4, 5], { goal: 1e9, random: rnd, crafts: { ...CRAFT.ids } });
  for (let i = 0; i < 6000; i++) {
    for (const p of a.players) if (rnd() < 0.1) {
      ARENA.order(a, p.slot, { n: i, throttle: rnd() * 5, depthOrder: rnd() * 3, targetHeading: rnd() * 360 });
      ARENA.look(a, p.slot, rnd() * 360); ARENA.fire(a, p.slot, rnd() * 360); ARENA.bomb(a, p.slot); ARENA.plane(a, p.slot, { x: rnd() * 1e4, y: rnd() * 1e4 }); ARENA.sonar(a, p.slot);
    }
    ARENA.step(a, 0.1);
    if (i === 3000) ARENA.leave(a, 2);
    if (i % 50 === 0) for (const p of a.players) {
      assert.ok([p.boat.x, p.boat.y, p.boat.heading, p.boat.battery].every(Number.isFinite));
      assert.ok(p.boat.hull >= 0 && p.boat.hull <= p.boat.maxHull && p.ammo >= 0 && p.bombs >= 0);
      assert.ok(JSON.stringify(ARENA.viewFor(a, p.slot)).length < 16000);
    }
  }
});

test('Suchflugzeug: nur manche Schiffe, nur langsam, meldet ungefähr und warnt das Boot', () => {
  const start = (type, depth, over = {}) => {
    const a = duel(['corvette', type], 1500, depth); a.random = () => 0.1; a.players[0].planeWait = 0; Object.assign(a.players[0].boat, over);
    const ok = ARENA.plane(a, 0, { x: 5000, y: 5500 }); return [a, ok];
  };
  assert.equal(start('standard', 12, { speed: 6 })[1], false);
  const sub = duel(['standard', 'corvette']); sub.players[0].planeWait = 0; assert.equal(ARENA.plane(sub, 0, { x: 5000, y: 6000 }), false);
  for (const bad of [null, {}, { x: 'a', y: 1 }, { x: NaN, y: 1 }]) assert.equal(ARENA.plane(start('standard', 45)[0], 0, bad), false);
  const [a, ok] = start('standard', 12); assert.equal(ok, true); assert.equal(ARENA.plane(a, 0, { x: 5000, y: 5500 }), false, 'nur eins');
  const seen = new Set(); let spot = null;
  for (let i = 0; i < 2400 && (a.players[0].plane || i < 5); i++) {
    ARENA.step(a, 1 / 30); for (const e of ARENA.takeEvents(a, 1)) seen.add(e.key);
    const c = a.players[0].contacts.boot1; assert.ok(!c?.seen); assert.equal(a.players[0].recorded.boot1, undefined);
    if (c?.echo && !spot) { spot = { ...c }; assert.ok(SIM.dist(c, a.players[1].boat) <= c.r + 5); }
  }
  assert.ok(spot && seen.has('arcPlaneNear'));
  assert.equal(a.players[0].plane, null); assert.ok(a.players[0].planeWait > 0);
  const [deep] = start('standard', 45); deep.players[1].boat.battery = 1; run(deep, 25);
  assert.equal(deep.players[0].contacts.boot1?.echo, undefined);
});

test('Der Fischkutter hört auch bei „Klein“ mit, wie es in der Auswahl steht', () => {
  const s = SIM.newGame('trawler'); Object.assign(s.boat, { throttle: 2 });
  for (let i = 0; i < 80; i++) SIM.step(s, 0.25, null);
  assert.equal(SIM.listening(s), true);
  s.boat.throttle = 3; for (let i = 0; i < 80; i++) SIM.step(s, 0.25, null);
  assert.equal(SIM.listening(s), false);
});
