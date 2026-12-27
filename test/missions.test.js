const test = require('node:test');
const assert = require('node:assert');
const SIM = require('../app/sim.js');
const CHARTS = require('../app/charts.js');
const { MISSIONS, ROUTES, PLACES, HOME, LEVELS, free, find } = require('../app/missions.js');
const { play } = require('../tools/autoplay.js');

test('Alle Wege liegen im tiefen Wasser, alle Ziele sind erreichbar', () => {
  for (const [id, route] of Object.entries(ROUTES)) {
    const path = SIM.makePath(route);
    for (let d = 0; d < path.length; d += 20) { const p = SIM.pathPoint(path, d); assert.ok(SIM.depthAt(p.x, p.y) > 40, `${id} ${d}`); }
  }
  for (const m of MISSIONS) CHARTS.on(m.chart, () => {
    for (const q of m.goals) if (q.type === 'visit') assert.ok(SIM.depthAt(q.x, q.y) > 25, m.id);
    for (const q of m.groups) { const path = SIM.pathOf(q); for (let d = 0; d < path.length; d += 20) { const p = SIM.pathPoint(path, d); assert.ok(SIM.depthAt(p.x, p.y) > 40, `${m.id} ${d}`); } }
  });
});

test('Einsätze sind vollständig, eindeutig und lassen sich speichern', () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    const s = SIM.newGame('standard', m), ids = s.ships.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, m.id);
    for (const q of [...m.goals, m.bonus]) for (const id of q.ids || []) assert.ok(ids.includes(id), `${m.id} ${id}`);
    const copy = SIM.upgrade(JSON.parse(JSON.stringify(s)));
    assert.ok(SIM.usable(copy), m.id);
    for (let i = 0; i < 400; i++) { SIM.step(s, 0.25, null); SIM.step(copy, 0.25, null); }
    assert.deepEqual(copy, JSON.parse(JSON.stringify(s)), m.id);
  }
});

for (const m of MISSIONS) test(`Einsatz ${m.id} ist zu schaffen`, () => {
  const s = play(SIM.newGame('standard', m));
  assert.equal(s.status, 'won', `${s.reason || 'Zeit'}, versenkt ${s.sunk}, Rumpf ${s.boat.hull}`);
});

test('Freie Fahrten sind immer gültig und auf „ruhig“ zu schaffen', () => {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const p = free(i % LEVELS, random), s = SIM.newGame('standard', p);
    assert.ok(SIM.usable(JSON.parse(JSON.stringify(s))));
    assert.equal(SIM.targetCount(s), 3 + p.level);
    assert.equal(s.ships.length, 4 + 2 * p.level);
    SIM.step(s, 0.25, null);
  }
  let won = 0;
  for (let i = 0; i < 6; i++) if (play(SIM.newGame('standard', free(0, random))).status === 'won') won++;
  assert.ok(won >= 4, `${won} von 6`);
});

test('Freie Fahrt: Jedes Seegebiet lässt sich wählen', () => {
  for (const place of PLACES) { const p = free(1, Math.random, place); assert.equal(p.place, place); assert.equal(p.chart?.coast, place === HOME ? undefined : place); }
  assert.ok(PLACES.includes(free(1, Math.random, 'weg').place));
});

test('Entkommt das Ziel, ist der Einsatz gescheitert', () => {
  const s = SIM.newGame('standard', find('mail'));
  for (let i = 0; i < 16000 && s.status === 'playing'; i++) SIM.step(s, 0.25, null);
  assert.equal(s.status, 'lost'); assert.equal(s.reason, 'escaped');
});

test('Funk: erst der Befehl, dann nur die Peilung zum Ziel', () => {
  const s = SIM.newGame('standard', find('mail')); let news = null;
  for (let i = 0; i < 400 && !news; i++) news = SIM.step(s, 0.25, null).find((e) => e.kind === 'report');
  const lead = s.ships.find((x) => x.id === 'post');
  assert.deepEqual(s.radio.map((q) => q.kind), ['orders', 'report']);
  assert.ok(Math.abs(SIM.angleDiff(s.radio[1].bearing, SIM.bearing(s.boat, lead))) < 0.5);
  assert.deepEqual(Object.keys(s.radio[1]).sort(), ['bearing', 'got', 'kind', 't', 'x', 'y']); // keine Entfernung
  // Spielstände von früher kennen nur eine einzelne Meldung und bekommen den Befehl nachgereicht
  const { radio, heard, ...old } = s, now = SIM.upgrade({ ...old, report: { bearing: 5, t: 1 } });
  assert.deepEqual([now.radio, now.heard, now.report], [[], [], undefined]);
  SIM.step(now, 0.25, null); assert.equal(now.radio[0].kind, 'orders');
});

test('Funk reicht nur bis Periskoptiefe, danach kommt der Spruch nach', () => {
  const s = SIM.newGame('standard', find('mail')); s.boat.depth = 45; s.boat.depthOrder = 2;
  for (let i = 0; i < 400; i++) { s.boat.depth = 45; SIM.step(s, 0.25, null); }
  assert.equal(s.radio.length, 0);
  s.boat.depth = 12; s.boat.depthOrder = 1; SIM.step(s, 0.25, null); SIM.step(s, 0.25, null);
  assert.deepEqual(s.radio.map((q) => q.kind), ['orders', 'report']);
});

test('Nach erfülltem Auftrag kommt der Rückruf, und die Liste bleibt kurz', () => {
  const s = SIM.newGame('standard', find('mail')); s.ships = s.ships.filter((x) => x.id === 'post');
  for (let i = 0; i < 4000; i++) { SIM.step(s, 0.25, null); }
  assert.deepEqual(s.radio.map((q) => q.kind), ['orders', 'report', 'report', 'report']);
  const post = s.ships[0]; post.sunkAt = s.time; Object.assign(s.boat, { x: post.x, y: post.y }); // nicht im Hafen, sonst endet die Fahrt
  for (let i = 0; i < 60; i++) SIM.step(s, 0.25, null);
  assert.equal(s.radio.at(-1).kind, 'home');
});
