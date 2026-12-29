const test = require('node:test');
const assert = require('node:assert');
const WORLD = require('../app/world.js');
const SIM = require('../app/sim.js');
const { DRILLS } = require('../app/drills.js');

function run(s, seconds, view, each) {
  const events = [];
  for (let t = 0; t < seconds && s.status === 'playing'; t += 0.25) {
    events.push(...SIM.step(s, 0.25, typeof view === 'function' ? view(s) : view));
    if (each) each(s);
  }
  return events;
}
const place = (s, x, y) => { s.boat.x = x; s.boat.y = y; };

test('Hafen, Start und Geleitzugkurs liegen im tiefen Wasser', () => {
  assert.ok(SIM.depthAt(WORLD.start.x, WORLD.start.y) > 8);
  assert.ok(SIM.depthAt(WORLD.harbour.x, WORLD.harbour.y) > 8);
  for (let d = 0; d < SIM.routeLength; d += 20) {
    const p = SIM.routePoint(d);
    assert.ok(SIM.depthAt(p.x, p.y) > 10, `Route bei ${d}`);
  }
});

test('Wachboot bleibt eine ganze Runde beim Geleitzug und im Wasser', () => {
  const s = SIM.newGame();
  run(s, SIM.routeLength / WORLD.convoySpeed, null, () => {
    const e = s.ships.find((x) => x.id === 'wachboot');
    assert.ok(SIM.depthAt(e.x, e.y) > 4);
    assert.ok(Math.min(...s.ships.filter((x) => x !== e).map((x) => SIM.dist(x, e))) < 1500);
  });
  assert.equal(s.status, 'playing');
});

test('Boot folgt Kurs, Fahrt und Tiefe', () => {
  const s = SIM.newGame();
  Object.assign(s.boat, { targetHeading: 90, throttle: 4 });
  run(s, 60);
  assert.ok(Math.abs(s.boat.heading - 90) < 0.5);
  assert.ok(s.boat.speed > 7.9 && s.boat.x > 1900);
  s.boat.depthOrder = 1;
  run(s, 40);
  assert.ok(Math.abs(s.boat.depth - 12) < 0.1 && s.boat.speed < 3.6);
});

test('Kurs dreht auf dem kürzeren Weg über Nord', () => {
  assert.equal(SIM.angleDiff(10, 350), 20);
  assert.equal(SIM.angleDiff(350, 10), -20);
});

test('Batterie sinkt in der Tiefe und lädt oben', () => {
  const s = SIM.newGame();
  s.boat.depthOrder = 2; s.boat.throttle = 4;
  run(s, 300);
  const low = s.boat.battery;
  assert.ok(low < 0.95);
  s.boat.depthOrder = 0;
  run(s, 60);
  assert.ok(s.boat.battery > low);
});

test('Schnorchel: Auf Periskoptiefe lädt die Batterie langsamer als oben, auch leer fährt das Boot voll', () => {
  const s = SIM.newGame();
  Object.assign(s.boat, { depth: 12, depthOrder: 1, throttle: 4, battery: 0.5 });
  run(s, 200);
  assert.ok(s.boat.battery > 0.55 && s.boat.battery < 0.5 + 200 * 0.0015 * 0.6);
  s.boat.battery = 0;
  run(s, 30);
  assert.ok(s.boat.speed > 3);
  Object.assign(s.boat, { depth: 45, depthOrder: 2, battery: 0 });
  assert.equal(SIM.snorkeling(s), false);
  run(s, 30);
  assert.ok(s.boat.speed < 1);
});

test('Wegpunkt wird erreicht und stoppt das Boot', () => {
  const s = SIM.newGame();
  s.waypoint = { x: 2600, y: 8000 }; s.boat.throttle = 4;
  const ev = run(s, 400);
  assert.ok(ev.some((e) => e.type === 'waypoint'));
  assert.equal(s.waypoint, null);
  assert.equal(s.boat.throttle, 1);
});

test('Boot läuft vor Land auf und kommt rückwärts wieder frei', () => {
  const s = SIM.newGame();
  s.waypoint = { x: 700, y: 9100 }; s.boat.throttle = 4;
  assert.ok(run(s, 400).some((e) => e.type === 'aground'));
  assert.ok(SIM.depthAt(s.boat.x, s.boat.y) >= 5);
  s.boat.throttle = 0;
  run(s, 60);
  assert.equal(s.aground, false);
});

test('Flaches Wasser begrenzt die Tauchtiefe', () => {
  const s = SIM.newGame();
  let x = WORLD.start.x;
  while (SIM.depthAt(x, 8900) > 15) x -= 5;
  place(s, x, 8900); s.boat.depthOrder = 2;
  run(s, 60);
  assert.ok(s.boat.depth < 12);
});

test('Aufgetaucht neben dem Wachboot wird man gestellt, tief und still nicht', () => {
  const loud = SIM.newGame();
  place(loud, loud.ships[3].x + 500, loud.ships[3].y);
  run(loud, 240);
  assert.equal(loud.status, 'lost');
  const quiet = SIM.newGame();
  quiet.boat.depth = 45; quiet.boat.depthOrder = 2;
  run(quiet, 120, null, (s) => { const e = s.ships[3]; place(s, e.x + 500, e.y); });
  assert.equal(quiet.status, 'playing');
  assert.equal(quiet.suspicion, 0);
});

test('Ganzer Einsatz ist mit normalen Befehlen zu schaffen', () => {
  const s = SIM.newGame();
  s.waypoint = { x: 3500, y: 7300 }; s.boat.throttle = 4;
  for (let i = 0; i < 4000 && s.waypoint; i++) SIM.step(s, 0.25, null);
  s.boat.depthOrder = 1; s.waypoint = { x: 4300, y: 6500 }; s.boat.throttle = 3;
  for (let i = 0; i < 8000 && s.waypoint; i++) SIM.step(s, 0.25, null);
  assert.equal(s.status, 'playing');
  // Lauern und nur bei geringer Entfernung das Periskop ausfahren
  for (let i = 0; i < 24000 && !s.sunk && s.status === 'playing'; i++) {
    const ship = s.ships.find((x) => x.id !== 'wachboot' && SIM.dist(x, s.boat) < 1500);
    s.boat.scopeUp = !!ship;
    const ready = ship && s.recorded[ship.id] >= 1, lead = ready ? SIM.leadBearing(s.boat, ship) : null;
    if (lead !== null) { SIM.setRange(s, SIM.dist(ship, s.boat)); SIM.fire(s, lead); }
    SIM.step(s, 0.25, ship ? { bearing: lead ?? SIM.bearing(s.boat, ship) } : null);
  }
  assert.ok(s.sunk >= 1, `Status ${s.status}`);
  assert.equal(s.status, 'playing');
  // Abtauchen und wegschleichen, bis niemand mehr sucht
  Object.assign(s.boat, { scopeUp: false, depthOrder: 2, throttle: 3, targetHeading: 200 });
  for (let i = 0; i < 2400; i++) SIM.step(s, 0.25, null);
  assert.equal(s.status, 'playing');
  for (const [x, y, depthOrder] of [[3500, 7300, 1], [1650, 8300, 0]]) {
    Object.assign(s.boat, { depthOrder, throttle: depthOrder ? 3 : 4 }); s.waypoint = { x, y };
    for (let i = 0; i < 8000 && s.waypoint && s.status === 'playing'; i++) SIM.step(s, 0.25, null);
  }
  assert.equal(s.status, 'won');
});

test('Wegpunkt hinter einer Insel wird als versperrt erkannt', () => {
  assert.equal(SIM.pathClear(WORLD.start, { x: 3500, y: 7300 }), true);
  assert.equal(SIM.pathClear(WORLD.start, { x: 2400, y: 4500 }), false);
});

test('Torpedo: Nachladen, Vorrat, Reichweite und Tiefe', () => {
  const s = SIM.newGame();
  assert.equal(SIM.fire(s, 0), true);
  assert.equal(SIM.fire(s, 0), false);
  const events = [];
  for (let i = 0; i < 1200; i++) events.push(...SIM.step(s, 0.25, null));
  assert.ok(events.some((e) => e.type === 'miss'));
  assert.equal(s.torpedoes.length, 0);
  s.boat.depth = 45;
  assert.equal(SIM.fire(s, 0), false);
});

test('Alter Spielstand ohne Torpedos lässt sich fortsetzen', () => {
  const old = SIM.newGame();
  for (const k of ['torpedoes', 'ammo', 'reload', 'fired', 'sunk']) delete old[k];
  const s = SIM.upgrade(JSON.parse(JSON.stringify(old)));
  SIM.step(s, 0.25, null);
  assert.equal(s.ammo, SIM.TORPEDO.count);
  assert.equal(s.sunk, 0);
});

test('Torpedo-Funktionen arbeiten mit beliebigen Startpunkten und Zielen', () => {
  const from = { x: 2600, y: 4100 }, target = { x: 3000, y: 3700, heading: 200, v: 3, length: 60 };
  const t = SIM.launch(from, SIM.leadBearing(from, target));
  let hit = false;
  while (!hit && SIM.moveTorpedo(t, 0.25)) {
    target.x += Math.sin(200 * Math.PI / 180) * 0.75; target.y -= Math.cos(200 * Math.PI / 180) * 0.75;
    hit = SIM.torpedoHits(t, target);
  }
  assert.ok(hit);
});

test('Inseln verdecken die Sicht: kein Erfassen und kein Entdecken durch Land', () => {
  const s = SIM.newGame(), isle = WORLD.islands.find((i) => i.name === 'Langskär');
  const ship = s.ships.find((x) => x.id === 'tanker');
  while (Math.abs(ship.x - isle.x) > 150) SIM.step(s, 0.25, null);
  place(s, isle.x, isle.y + 1300);
  assert.ok(SIM.dist(s.boat, ship) < SIM.RANGE.bridge);
  s.contacts = {};
  assert.equal(SIM.lineClear(s.boat, ship), false);
  const events = SIM.step(s, 0.01, { bearing: SIM.bearing(s.boat, ship) });
  assert.equal(s.contacts.tanker?.seen ?? false, false);
  assert.equal(s.aim, null);
  assert.ok(!events.some((e) => e.type === 'recorded'));
  // Getaucht verrät auch das Horchgerät nichts, erst neben der Insel
  const listen = (x, y) => { place(s, x, y); Object.assign(s.boat, { depth: 45, depthOrder: 2, speed: 0, throttle: 1 }); s.contacts = {}; SIM.step(s, 0.01, null); return !!s.contacts.tanker?.heard; };
  assert.equal(listen(isle.x, isle.y + 1300), false);
  assert.equal(listen(ship.x, ship.y - 1000), true);
});

test('Beschädigte Spielstände werden erkannt', () => {
  assert.equal(SIM.usable(JSON.parse(JSON.stringify(SIM.newGame()))), true);
  for (const bad of [null, 7, {}, { version: 1, status: 'playing' }, { ...SIM.newGame(), ships: [{ id: 'unbekannt' }] }, { ...SIM.newGame(), boat: null }, { ...SIM.newGame(), status: 'won' }]) assert.equal(SIM.usable(bad), false);
});

test('Sperrt eine schmale Landzunge den Weg, fällt das auch im groben Raster auf', () => {
  // Zum Vergleich wird jede Strecke in Schritten von 5 m abgetastet
  let land = 0;
  for (let i = 0; i < 400; i++) {
    const at = (n) => ({ x: 200 + (n * 2654435761 % 9600), y: 200 + (n * 1597334677 % 9600) }), a = at(i * 2 + 1), b = at(i * 2 + 2), d = SIM.dist(a, b);
    if (SIM.depthAt(a.x, a.y) < 5 || SIM.depthAt(b.x, b.y) < 5) continue;
    let low = Infinity;
    for (let q = 20; q < d; q += 5) low = Math.min(low, SIM.depthAt(a.x + (b.x - a.x) * q / d, a.y + (b.y - a.y) * q / d));
    if (low < 4) { land++; assert.equal(SIM.pathClear(a, b), false, `${i}: ${low}`); }
    if (low > 6) assert.equal(SIM.pathClear(a, b), true, `${i}: ${low}`);
  }
  assert.ok(land > 20);
});

test('Ein festgefahrenes Boot kommt durch Drehen wieder frei', () => {
  const s = SIM.newGame(), h = WORLD.harbour;
  let a = 0, d = 0;
  for (; a < 360 && !d; a += 5) for (let r = 100; r < 3000 && !d; r += 20) if (SIM.depthAt(h.x + Math.sin(a / 57.3) * r, h.y - Math.cos(a / 57.3) * r) < 5) d = r;
  a -= 5;
  s.boat.heading = s.boat.targetHeading = a; s.boat.throttle = 3;
  const hit = run(s, 600, null).filter((e) => e.key === 'evAground');
  assert.ok(hit.length >= 1);
  const from = s.boat.heading;
  s.boat.targetHeading = SIM.norm(a + 180);
  run(s, 200, null);
  assert.ok(Math.abs(SIM.angleDiff(s.boat.heading, from)) > 170, 'dreht nicht');
  s.boat.throttle = 3;
  run(s, 60, null);
  assert.equal(s.aground, false);
});

test('Am Kartenrand gibt es einmal Bescheid', () => {
  const s = SIM.newGame(); s.ships = s.ships.slice(0, 1);
  let y = 200; while (SIM.depthAt(9900, y) < 20 || SIM.depthAt(9990, y) < 20) y += 50;
  place(s, 9900, y); s.boat.heading = s.boat.targetHeading = 90; s.boat.throttle = 3;
  assert.equal(run(s, 120, null).filter((e) => e.key === 'evEdge').length, 1);
});

// Fahrt mit einem einzigen Schiff, das vor dem Boot quer liegt. depth: 0 oben, 1 Periskop, 2 tief
function ahead(depth, gap = 300) {
  const s = SIM.newGame(), ship = s.ships.find((x) => !SIM.isEscort(x.id)); s.ships = [ship];
  SIM.step(s, 0.25, null);
  const a = SIM.norm(ship.heading + 90), late = (ship.v * gap) / (depth ? 3.5 : 8);
  place(s, ship.x + Math.sin(ship.heading / 57.2958) * late - Math.sin(a / 57.2958) * gap, ship.y - Math.cos(ship.heading / 57.2958) * late + Math.cos(a / 57.2958) * gap);
  Object.assign(s.boat, { heading: a, targetHeading: a, throttle: 4, speed: depth ? 3.5 : 8, depth: SIM.DEPTHS[depth].depth, depthOrder: depth });
  return s;
}

test('Zusammenstoß: Schaden, Halt und Alarm, aber jeder Stoß zählt nur einmal', () => {
  const s = ahead(0), events = run(s, 60, null), keys = events.map((e) => e.key);
  assert.equal(keys.filter((k) => k === 'evRam').length, 1);
  assert.ok(keys.indexOf('evClose') >= 0 && keys.indexOf('evClose') < keys.indexOf('evRam'), 'keine Warnung');
  assert.ok(s.boat.hull < s.boat.maxHull && s.boat.hull >= s.boat.maxHull - SIM.RAM.points);
  assert.ok(s.boat.throttle === 1);
});

test('Auf „Tief“ fährt das Boot unter Schiffen durch, auf Periskoptiefe nicht', () => {
  const near = (s) => { let d = Infinity; const e = run(s, 200, null, () => { d = Math.min(d, SIM.dist(s.boat, s.ships[0])); }); return { d, ram: e.some((q) => q.key === 'evRam') }; };
  const deep = near(ahead(2)), scope = near(ahead(1));
  assert.ok(deep.d < 30, String(deep.d)); assert.equal(deep.ram, false);
  assert.equal(scope.ram, true);
});

test('Ein Zusammenstoß kann das Boot kosten, in Übungen schadet er nicht', () => {
  const s = ahead(0); s.boat.hull = 1; run(s, 60, null);
  assert.deepEqual([s.status, s.reason], ['lost', 'ram']);
  const d = SIM.newDrill(Object.keys(DRILLS).find((id) => DRILLS[id].ships?.length && !DRILLS[id].chapter)), hull = d.boat.hull;
  SIM.step(d, 0.25, null); Object.assign(d.boat, { x: d.ships[0].x + 5, y: d.ships[0].y, depth: 0 });
  assert.ok(SIM.step(d, 0.25, null).some((e) => e.key === 'evRam'));
  assert.deepEqual([d.boat.hull, d.status], [hull, 'playing']);
});

test('Rümpfe berühren sich nur, wo sie wirklich liegen', () => {
  const o = (x, y, heading, depth = 0) => ({ x, y, heading, depth, length: 100 });
  assert.equal(SIM.touch(o(0, 0, 0), o(40, 0, 0)), null); // Seite an Seite mit Abstand
  assert.ok(SIM.touch(o(0, 0, 0), o(10, 0, 0)).x < 0); // zu nah: nach Westen ausweichen
  assert.ok(SIM.touch(o(0, 0, 0), o(40, 0, 90))); // Bug in der Seite
  assert.ok(SIM.touch(o(0, 0, 0), o(0, 0, 90)).gap > 0);
  assert.equal(SIM.touch(o(0, 0, 0, 45), o(0, 0, 90)), null);
});

// Boot auf Periskoptiefe, ein Frachter genau im Norden, der nach Osten fährt
function duel(away) {
  const s = SIM.newGame(), ship = s.ships.find((x) => x.id === 'frachter');
  Object.assign(s.boat, { x: 8300, y: 5000, depth: 12, depthOrder: 1, scopeUp: true, speed: 0, throttle: 1 });
  s.ships = [ship]; s.plan = { groups: [{ route: [[8300, 5000 - away], [9900, 5000 - away]], loop: false, speed: 2.5, start: 0, ships: [{ id: 'frachter' }] }], goals: [{ type: 'sink', n: 1 }] };
  s.convoy = [0]; s.alarm = [0]; Object.assign(ship, { group: 0, offset: 0, x: 8300, y: 5000 - away, heading: 90, v: 2.5 }); s.contacts = {};
  return s;
}

test('Schiffe entdeckt man selbst: Ohne hinzusehen bleibt das Schiff verborgen, danach behält es die Besatzung im Auge', () => {
  const s = duel(1000), run = (view, n = 8) => { let keys = []; for (let i = 0; i < n; i++) keys = keys.concat(SIM.step(s, 0.25, view).map((e) => e.key)); return keys; };
  run(null); run({ bearing: 180, zoom: 1 }); assert.ok(!s.contacts.frachter?.seen);
  assert.ok(run({ bearing: 10, zoom: 1 }).includes('evSeen')); assert.equal(s.contacts.frachter.seen, true);
  run({ bearing: 180, zoom: 1 }); assert.equal(s.contacts.frachter.seen, true, 'bleibt im Auge');
  s.boat.scopeUp = false; run(null, 1); assert.equal(s.contacts.frachter.seen, false);
});

test('Weit entfernte Schiffe sieht man nur vergrößert, nahe meldet auf der Brücke der Ausguck', () => {
  const far = duel(2500), look = (s, view) => { for (let i = 0; i < 8; i++) SIM.step(s, 0.25, view); return !!s.contacts.frachter?.seen; };
  assert.equal(look(far, { bearing: 0, zoom: 1 }), false); assert.equal(look(far, { bearing: 15, zoom: 4 }), false, 'enger Ausschnitt');
  assert.equal(look(far, { bearing: 0, zoom: 2 }), false, 'dafür reicht 2× nicht'); assert.equal(look(far, { bearing: 3.5, zoom: 8 }), false, '8× zeigt noch weniger');
  assert.equal(look(far, { bearing: 0, zoom: 4 }), true);
  assert.equal(look(duel(2000), { bearing: 0, zoom: 1 }), false); assert.equal(look(duel(2000), { bearing: 0, zoom: 2 }), true); assert.equal(look(duel(2500), { bearing: 1, zoom: 8 }), true);
  const near = duel(1500); Object.assign(near.boat, { depth: 0, depthOrder: 0 }); assert.equal(look(near, null), true);
});

test('Torpedo zündet nur um die eingestellte Entfernung', () => {
  const shoot = (away, set) => {
    const s = duel(away), keys = []; s.recorded.frachter = 1; SIM.setRange(s, set);
    SIM.fire(s, SIM.leadBearing(s.boat, s.ships[0]));
    for (let i = 0; i < 1200 && s.torpedoes.length; i++) keys.push(...SIM.step(s, 0.25, null).map((e) => e.key));
    return keys;
  };
  assert.ok(shoot(1000, 1000).includes('evHit')); assert.ok(shoot(1000, 1100).includes('evHit'), 'kleiner Messfehler');
  const early = shoot(1000, 1600); assert.ok(early.includes('evEarly') && !early.includes('evHit') && !early.includes('evSpent'));
  const spent = shoot(1000, 500); assert.ok(spent.includes('evSpent') && !spent.includes('evHit'));
});

test('Die Einstellung rechnet mit dem Weg bis zum Treffpunkt, auch beim langsamen Torpedo', () => {
  for (const heading of [0, 90, 180, 270]) for (const shot of Object.values(SIM.KINDS)) {
    const from = { x: 0, y: 0 }, target = { x: 0, y: -900, heading, v: 3.5 }, way = SIM.fuseFor(from, SIM.leadBearing(from, target, shot), 900, [target], shot);
    const t = { x: 0, y: 0, heading: SIM.leadBearing(from, target, shot), run: 0 }; let best = [Infinity, 0];
    for (let i = 0; i < 4000; i++) {
      t.x += Math.sin(t.heading * Math.PI / 180) * shot.speed * 0.1; t.y -= Math.cos(t.heading * Math.PI / 180) * shot.speed * 0.1; t.run += shot.speed * 0.1;
      target.x += Math.sin(heading * Math.PI / 180) * 0.35; target.y -= Math.cos(heading * Math.PI / 180) * 0.35;
      const d = SIM.dist(t, target); if (d < best[0]) best = [d, t.run];
    }
    assert.ok(best[0] < 5 && best[1] > way.from + 100 && best[1] < way.to - 100 + 1, `${heading} ${shot.speed}: ${best} ${JSON.stringify(way)}`);
  }
});

test('Messen: ein Tippen genügt nah, weit weg wird es mit jeder Messung genauer', () => {
  const s = duel(1000), ship = s.ships.find((x) => x.id === 'frachter'), at = SIM.bearing(s.boat, ship); s.boat.depth = 12; s.contacts.frachter = { seen: true, time: s.time };
  assert.equal(SIM.measure(s, at + 30, 1), null, 'kein Schiff im Fadenkreuz');
  const near = SIM.measure(s, at + 2, 1); assert.deepEqual(near, { id: 'frachter', r: 1100, n: 1, rough: false }); assert.equal(s.setRange, 1100, 'Torpedo eingestellt');
  assert.equal(SIM.measure(s, at, -1).r, 1050, 'der Fehler halbiert sich, auch wenn der Zufall anders fällt');
  s.time += 400; assert.equal(SIM.measure(s, at, -1).n, 1, 'eine alte Messung hilft nicht mehr');
  Object.assign(ship, { x: s.boat.x, y: s.boat.y - 2000 }); s.ranged = {};
  assert.equal(SIM.measure(s, 0, 1).rough, true); assert.equal(SIM.measure(s, 0, 1).rough, false);
  s.boat.depth = 40; assert.equal(SIM.measure(s, 0, 1), null, 'zu tief');
});

test('Messung und Einstellung: Grenzen, Raste und alte Spielstände', () => {
  const s = duel(1000);
  assert.equal(SIM.setRange(s, 1234), 1250); assert.equal(SIM.setRange(s, 1), SIM.FUSE.min); assert.equal(SIM.setRange(s, 1e6), SIM.FUSE.max); assert.equal(SIM.setRange(s, NaN), SIM.FUSE.max);
  assert.equal(SIM.noteRange(s, 'gibtsnicht', 900), null); assert.equal(SIM.noteRange(s, 'frachter', 987).r, 990);
  assert.equal(SIM.rangeTo(s, 'frachter').a, 0); s.time += 400; assert.equal(SIM.rangeTo(s, 'frachter'), null, 'veraltet');
  const old = JSON.parse(JSON.stringify(SIM.newGame())); for (const k of ['setRange', 'ranged', 'spotting']) delete old[k];
  const next = SIM.upgrade(old); assert.equal(next.setRange, SIM.FUSE.start); assert.deepEqual(next.ranged, {});
});

test('Verfolgt wird nur ein Schiff, das der Spieler schon entdeckt hat', () => {
  const s = SIM.newDrill('scope'); s.plan.sight = 0.55; s.ships = s.ships.filter((x) => x.id === 'frachter'); s.boat.scopeUp = true;
  const look = (zoom, n) => { for (let i = 0; i < n; i++) SIM.step(s, 0.25, { bearing: SIM.bearing(s.boat, s.ships[0]), zoom }); };
  look(1, 30); // im Nebel ohne Vergrößerung zu weit weg
  assert.equal(!!s.contacts.frachter?.seen, false); assert.equal(s.aim, null); assert.ok(!s.recorded.frachter);
  look(4, 30); assert.ok(s.recorded.frachter >= 1);
});
