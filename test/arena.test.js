const test = require('node:test');
const assert = require('node:assert');
const SIM = require('../app/sim.js');
const ARENA = require('../app/arena.js');
const { RULES } = ARENA;

// Zwei Boote mit festem Platz: Boot 1 steht aufgetaucht 800 m nördlich von Boot 0
function duel(depth = 0) {
  const a = ARENA.newArena([0, 1], { goal: 3, random: () => 0 }), [p, o] = a.players;
  a.zone = RULES.zone; // die Orte unten liegen im großen Revier
  for (const [q, y] of [[p, 7000], [o, 6200]]) { Object.assign(q.boat, { x: 5000, y, heading: 90, targetHeading: 90 }); q.safeUntil = 0; }
  Object.assign(o.boat, { depth, depthOrder: depth > 13 ? 2 : depth ? 1 : 0 });
  return a;
}
const run = (a, seconds) => { for (let t = 0; t < seconds && !a.over; t += 1 / 30) ARENA.step(a, 1 / 30); };

test('Alle Plätze starten im tiefen Wasser, im Revier und mit Abstand', () => {
  const a = ARENA.newArena([0, 1, 2, 3, 4, 5]);
  assert.equal(a.players.length, RULES.players);
  assert.equal(ARENA.BOATS.length, RULES.players);
  for (const p of a.players) {
    assert.ok(SIM.depthAt(p.boat.x, p.boat.y) > 40);
    assert.ok(SIM.dist(p.boat, a.zone) < a.zone.r);
    for (const o of a.players) if (o !== p) assert.ok(SIM.dist(p.boat, o.boat) > 600);
  }
});

test('Treffer zählt, versenktes Boot kommt nach der Pause anderswo zurück', () => {
  const a = duel();
  assert.equal(ARENA.fire(a, 0, 0), true);
  assert.equal(ARENA.fire(a, 0, 0), false, 'erst nachladen');
  run(a, 18);
  assert.equal(a.players[0].score, 1);
  assert.ok(ARENA.takeEvents(a, 0).some((e) => e.key === 'evHit' && e.ship === 'boot1'));
  const v = ARENA.viewFor(a, 1);
  assert.ok(v.arcade.down > 0 && v.arcade.by === 'boot0');
  run(a, RULES.down / RULES.pace);
  assert.equal(ARENA.viewFor(a, 1).arcade.down, 0);
  assert.ok(SIM.dist(a.players[0].boat, a.players[1].boat) > 1500);
});

test('Tief getauchte und frisch gestartete Boote werden nicht getroffen', () => {
  const deep = duel(45);
  ARENA.fire(deep, 0, 0); run(deep, 18);
  assert.equal(deep.players[0].score, 0);
  const fresh = duel();
  fresh.players[1].safeUntil = 1e6;
  ARENA.fire(fresh, 0, 0); run(fresh, 18);
  assert.equal(fresh.players[0].score, 0);
});

test('Die Sicht verrät keine Orte, die das Boot nicht bemerkt', () => {
  const a = duel(45);
  run(a, 0.5);
  const ship = ARENA.viewFor(a, 0).ships[0];
  assert.ok(SIM.dist(ship, a.players[0].boat) > 1e5);
  const open = duel();
  run(open, 0.5);
  assert.ok(SIM.dist(ARENA.viewFor(open, 0).ships[0], open.players[1].boat) < 5);
  assert.ok(ARENA.viewFor(open, 1).suspicion > 0.3);
});

test('Getaucht und langsam hört man fahrende Boote nur als Richtung', () => {
  const a = duel(12), [p, o] = a.players;
  Object.assign(p.boat, { depth: 12, depthOrder: 1 });
  o.boat.throttle = 4; o.boat.speed = 3;
  run(a, 0.5);
  const v = ARENA.viewFor(a, 0);
  assert.equal(v.contacts.boot1.heard, true);
  assert.ok(SIM.dist(v.ships[0], p.boat) > 1e5);
  assert.ok(Math.abs(SIM.angleDiff(SIM.bearing(v.boat, v.ships[0]), SIM.bearing(p.boat, o.boat))) < 1);
});

test('Befehle werden geprüft, Unsinn richtet nichts an', () => {
  const a = duel(), b = a.players[0].boat;
  ARENA.order(a, 0, { n: 1, throttle: 99, depthOrder: -5, targetHeading: 'x', waypoint: { x: 9e9, y: null } });
  assert.deepEqual([b.throttle, b.depthOrder, b.targetHeading, a.players[0].waypoint], [4, 0, 90, null]);
  ARENA.order(a, 0, { n: 2, waypoint: { x: 100, y: 100 } });
  assert.ok(SIM.dist(a.players[0].waypoint, a.zone) <= a.zone.r);
  for (const bad of [null, 7, {}, { n: 'a' }]) ARENA.order(a, 0, bad);
  ARENA.order(a, 5, { n: 1 }); ARENA.look(a, 0, NaN);
  assert.equal(ARENA.fire(a, 0, NaN), false);
  run(a, 1);
  assert.ok(Number.isFinite(b.x) && Number.isFinite(b.heading));
});

test('Niemand verlässt das Revier', () => {
  const a = duel(), p = a.players[0];
  ARENA.order(a, 0, { n: 1, throttle: 4, targetHeading: 180, waypoint: null });
  run(a, 40);
  assert.ok(SIM.dist(p.boat, a.zone) <= a.zone.r + 1);
  assert.ok(ARENA.takeEvents(a, 0).some((e) => e.key === 'arcEdge'));
});

test('Der entscheidende Treffer beendet die Runde kurz danach, weitere zählen nicht', () => {
  assert.equal(ARENA.newArena([0, 1]).goal, 1);
  const a = duel(); a.goal = 1;
  ARENA.fire(a, 0, 0);
  while (!a.players[0].score) ARENA.step(a, 1 / 30);
  assert.equal(a.over, false);
  assert.equal(ARENA.viewFor(a, 1).arcade.won, true);
  assert.equal(ARENA.fire(a, 0, 0), false);
  run(a, RULES.finale / RULES.pace + 0.1);
  assert.equal(a.over, true);
  assert.deepEqual(ARENA.scores(a), [{ slot: 0, score: 1 }, { slot: 1, score: 0 }]);
});

test('Ohne Treffer läuft die Runde weiter, mit nur einem Boot endet sie', () => {
  const a = duel(45); run(a, 400);
  assert.equal(a.over, false);
  const b = ARENA.newArena([0, 2, 3]);
  ARENA.leave(b, 2); assert.equal(b.over, false);
  ARENA.leave(b, 0); assert.equal(b.over, true);
  assert.deepEqual(ARENA.scores(b), [{ slot: 3, score: 0 }]);
});

test('Sonar: ungefährer Ort für den Rufer, Richtung für die anderen, dann Wartezeit', () => {
  const a = duel(12), [p, o] = a.players;
  Object.assign(p.boat, { depth: 12, depthOrder: 1 });
  run(a, 0.2);
  assert.equal(ARENA.viewFor(a, 0).contacts.boot1, undefined);
  assert.equal(ARENA.sonar(a, 0), true);
  assert.equal(ARENA.sonar(a, 0), false);
  run(a, 0.2);
  const mine = ARENA.viewFor(a, 0), theirs = ARENA.viewFor(a, 1);
  assert.equal(mine.contacts.boot1.echo, true);
  assert.ok(SIM.dist(mine.contacts.boot1, o.boat) <= RULES.sonar.error + 1);
  assert.ok(SIM.dist(mine.ships[0], p.boat) > 1e5, 'der genaue Ort bleibt geheim');
  assert.equal(theirs.contacts.boot0.heard, true);
  assert.equal(theirs.contacts.boot0.echo, undefined);
  assert.ok(ARENA.takeEvents(a, 0).some((e) => e.key === 'arcEcho') && ARENA.takeEvents(a, 1).some((e) => e.key === 'arcPinged'));
  run(a, RULES.sonar.trace / RULES.pace + 1);
  assert.equal(ARENA.viewFor(a, 1).contacts.boot0.heard, false);
  run(a, RULES.sonar.wait / RULES.pace);
  assert.equal(ARENA.sonar(a, 0), true);
});

test('Sonar reicht nicht überall hin, tief getauchte Boote sind schwerer zu finden', () => {
  const far = duel(45), [p] = far.players;
  Object.assign(p.boat, { x: 5000, y: 7050 }); far.players[1].boat.y = 7050 - RULES.sonar.deep + 400;
  ARENA.sonar(far, 0); assert.ok(far.players[0].contacts.boot1);
  const deep = duel(45); Object.assign(deep.players[0].boat, { x: 3300, y: 6400 }); Object.assign(deep.players[1].boat, { x: 3300, y: 6400 - RULES.sonar.deep - 100 });
  ARENA.sonar(deep, 0); assert.equal(deep.players[0].contacts.boot1, undefined);
});

test('Zu zweit ist das Revier kleiner und die Startplätze haben freie Bahn zueinander', () => {
  assert.equal(ARENA.newArena([0, 1, 2]).zone, RULES.zone);
  for (let i = 0; i < 40; i++) {
    const a = ARENA.newArena([0, 1]), [p, o] = a.players;
    assert.equal(a.zone, RULES.duel);
    assert.deepEqual(ARENA.viewFor(a, 0).zone, RULES.duel);
    for (const q of [p, o]) assert.ok(SIM.depthAt(q.boat.x, q.boat.y) > 40 && SIM.dist(q.boat, a.zone) < a.zone.r);
    assert.ok(SIM.dist(p.boat, o.boat) > 2500);
  }
});

test('Zusammenstoß zweier Spieler: gleicher Schaden, keine Punkte, einmal je Stoß', () => {
  const a = ARENA.newArena([0, 1], { random: () => 0.5, crafts: { 0: 'cruiser', 1: 'speedboat' } }), [p, q] = a.players;
  a.time = 100; p.safeUntil = q.safeUntil = 0;
  Object.assign(p.boat, { x: 3000, y: 4200, heading: 90, targetHeading: 90, throttle: 4, speed: 8 });
  Object.assign(q.boat, { x: 3300, y: 4200, heading: 270, targetHeading: 270, throttle: 4, speed: 8 });
  for (let i = 0; i < 40; i++) ARENA.step(a, 0.25);
  for (const o of [p, q]) { assert.equal(o.boat.hull, o.boat.maxHull - ARENA.RULES.damage.ram); assert.equal(o.score, 0); assert.equal(o.events.filter((e) => e.key === 'evRam').length, 1); }
  // Ein zweiter Stoß mit schwachem Rumpf versenkt, ohne dass jemand gewinnt
  p.boat.hull = 1; a.rammed.clear(); Object.assign(q.boat, { x: p.boat.x + 30, y: p.boat.y });
  ARENA.step(a, 0.1);
  assert.ok(p.sunkAt !== null); assert.equal(q.score, 0); assert.equal(a.endAt, null); assert.equal(ARENA.viewFor(a, 0).arcade.ram, true);
});
