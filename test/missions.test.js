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
    assert.equal(s.ships.length, 5 + 2 * p.level);
    const wanted = p.goals[0].ids, looks = s.ships.filter((x) => !SIM.isEscort(x.id)).map((x) => SIM.defs[x.id].look);
    assert.equal(wanted.length, p.level > 1 ? 2 : 1); assert.ok(wanted.every((id) => s.ships.some((x) => x.id === id)));
    if (p.level) assert.ok(looks.filter((v) => v === SIM.defs[wanted[0]].look).length > 1, 'ein ähnliches Schiff fährt mit');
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

test('Funk bringt nur Befehle, nie eine Peilung', () => {
  const s = SIM.newGame('standard', find('mail')); s.ships = s.ships.filter((x) => x.id === 'post');
  for (let i = 0; i < 4000; i++) SIM.step(s, 0.25, null);
  assert.equal(s.radio.length, 1);
  assert.deepEqual(Object.keys(s.radio[0]).sort(), ['got', 'kind', 't']);
  const post = s.ships[0]; post.sunkAt = s.time; Object.assign(s.boat, { x: post.x, y: post.y }); // nicht im Hafen, sonst endet die Fahrt
  for (let i = 0; i < 60; i++) SIM.step(s, 0.25, null);
  assert.deepEqual(s.radio.map((q) => q.kind), ['orders', 'home']);
});

test('Ältere Spielstände verlieren Funkpeilungen und bekommen den Befehl nachgereicht', () => {
  const { radio, heard, ...old } = SIM.newGame('standard', find('mail'));
  old.time += 100; old.report = { bearing: 5, t: 1 };
  const a = SIM.upgrade(old);
  assert.deepEqual([a.radio, a.heard, a.report], [[], [], undefined]);
  SIM.step(a, 0.25, null); assert.equal(a.radio[0].kind, 'orders');
  const b = SIM.upgrade({ ...old, radio: [{ kind: 'orders', t: 3, got: 1 }, { kind: 'report', bearing: 7, t: 20, got: 1 }], table: { lines: [], crosses: [], sights: {}, fixes: { radio: { x: 1, y: 1, t: 20 } } } });
  assert.deepEqual([b.radio.map((q) => q.kind), b.table.fixes], [['orders'], {}]);
});

test('Funk reicht nur bis Periskoptiefe, danach kommt der Spruch nach', () => {
  const s = SIM.newGame('standard', find('mail')); s.boat.depthOrder = 2;
  for (let i = 0; i < 400; i++) { s.boat.depth = 45; SIM.step(s, 0.25, null); }
  assert.equal(s.radio.length, 0);
  s.boat.depth = 12; s.boat.depthOrder = 1; SIM.step(s, 0.25, null);
  assert.deepEqual(s.radio.map((q) => q.kind), ['orders']);
});

test('Sektoren: A1 liegt im Nordwesten, E5 im Südosten, der Rand gehört dazu', () => {
  for (const [x, y, name] of [[0, 0, 'A1'], [1999, 2000, 'A2'], [5000, 7000, 'C4'], [10000, 10000, 'E5'], [-300, 9999, 'A5']]) assert.equal(SIM.sectorOf({ x, y }), name);
});

test('Der Befehl nennt die Sektoren, in denen die Ziele beim Ablegen stehen', () => {
  const plans = [...MISSIONS, ...PLACES.flatMap((place) => [0.1, 0.6, 0.9].map((r) => free(1, () => r, place)))];
  for (const plan of plans) {
    const s = SIM.newGame('standard', plan), { visit, ships } = SIM.sectors(plan), wanted = plan.goals.flatMap((q) => q.ids || []), all = plan.goals.some((q) => q.type === 'sink' && !q.ids);
    assert.ok(visit.length + ships.length, plan.id);
    const at = s.ships.filter((x) => !SIM.isEscort(x.id) && (all || wanted.includes(x.id))).map((x) => SIM.sectorOf(x));
    assert.deepEqual([...new Set(at)].sort(), [...ships].sort(), `${plan.id} ${plan.place || ''}`);
  }
  assert.deepEqual(SIM.sectors(find('pickup')), { visit: ['D4'], ships: [] });
});

// Peilungen gibt es nur am Horchgerät, und das hört weder weit noch durch Land. Trotzdem muss jedes Ziel zu finden sein.
function listener(plan) {
  const s = SIM.newGame('standard', plan), home = { ...s.boat }, ids = plan.goals.flatMap((q) => q.ids || []), sector = SIM.sectors(plan).ships[0];
  return {
    s, home, middle: sector && { x: ('ABCDE'.indexOf(sector[0]) + 0.5) * SIM.SECTOR, y: (sector[1] - 0.5) * SIM.SECTOR },
    hears: (p) => SIM.hydrophone({ ...s, boat: { ...home, x: p.x, y: p.y, depth: 12, speed: 0 } }, 0).some((q) => (ids.length ? ids.includes(q.id) : !SIM.isEscort(q.id))),
    wait: (seconds) => { for (let i = 0; i < seconds; i++) { Object.assign(s.boat, home); s.suspicion = 0; SIM.step(s, 1, null); } },
  };
}

test('Jeder Einsatz: Auf dem geraden Weg zum genannten Sektor ist das Ziel mehrere Minuten lang zu hören', () => {
  for (const m of MISSIONS) {
    const { home, middle, hears, wait } = listener(m);
    if (!middle) continue;
    let heard = 0;
    for (let t = 0; t < 1800; t += 10) {
      const k = Math.min(1, (t * 5) / SIM.dist(home, middle));
      if (hears({ x: home.x + (middle.x - home.x) * k, y: home.y + (middle.y - home.y) * k })) heard += 10;
      wait(10);
    }
    assert.ok(heard >= 240, `${m.id}: ${heard} s`);
  }
});

test('Freie Fahrt: Im genannten Sektor ist an den meisten Stellen bald etwas zu hören', () => {
  for (const place of PLACES) for (const r of [0.1, 0.6, 0.9]) {
    const { home, middle, hears, wait } = listener(free(1, () => r, place)), spots = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const p = { x: middle.x + i * 400, y: middle.y + j * 400 }; if (SIM.depthAt(p.x, p.y) > 20) spots.push(p); }
    const start = SIM.dist(home, middle) / 5, found = new Set();
    wait(Math.round(start));
    for (let t = 0; t < 1500; t += 60) { spots.forEach((p) => { if (!found.has(p) && hears(p)) found.add(p); }); wait(60); }
    assert.ok(found.size >= spots.length / 2, `${place} ${r}: ${found.size} von ${spots.length}`);
  }
});

test('Freie Fahrt: Kein Begleitboot startet an Land, sonst käme es nie los', () => {
  let seed = 5; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (const place of PLACES) for (let i = 0; i < 14; i++) for (const x of SIM.newGame('standard', free(2, rnd, place)).ships) assert.ok(SIM.depthAt(x.x, x.y) > 4, `${place} ${x.id}`);
});
