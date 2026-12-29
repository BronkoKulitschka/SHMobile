const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'stations', 'views', 'radio', 'engine', 'tubes', 'soundscape']) require(`../app/${f}.js`);
const ARENA = require('../app/arena.js');
const { TUBES, SIM, CRAFT, DRILLS, STATIONS, SCAPE } = globalThis;

const SEA = { x: 3600, y: 3700 }; // tiefes Wasser, weit weg vom Hafen
function boat(type = 'standard', change = {}, mods = null) {
  const s = SIM.newGame(type, undefined, mods); s.ships = []; s.plan = { groups: [], goals: [{ type: 'visit', x: 0, y: 0, r: 1, hold: 1 }] }; s.convoy = [];
  Object.assign(s.boat, SEA, { heading: 180, targetHeading: 180, depth: 12, depthOrder: 1 }, change);
  return s;
}
function run(s, seconds) { const keys = []; for (let t = 0; t < seconds; t += 0.25) keys.push(...SIM.step(s, 0.25, null).map((e) => e.key)); return keys; }
function fireAll(s) { let n = 0; while (n < 20 && SIM.fire(s, 0)) { n++; run(s, SIM.BAY.gap); } return n; }
const load = (s, i, kind = 'fast') => ['open', 'load', 'shut', 'flood'].every((act) => SIM.work(s, i, act, kind));

test('Jedes U-Boot läuft mit geladenen Rohren aus, der Vorrat bleibt wie bisher', () => {
  for (const id of CRAFT.submarines) {
    const s = boat(id), c = CRAFT.of(id);
    assert.equal(s.bay.tubes.length, c.tubes); assert.equal(SIM.readyTubes(s), c.tubes);
    assert.equal(SIM.stock(s.bay), c.ammo); assert.equal(s.ammo, c.ammo);
    assert.equal(s.bay.rack.quiet + s.bay.tubes.filter((q) => q.kind === 'quiet').length, c.quiet);
  }
  assert.equal(SIM.stock(boat('small', {}, { ammo: 2 }).bay), CRAFT.of('small').ammo + 2);
  assert.equal(SIM.newBay(CRAFT.of('speedboat')), null);
});

test('Geladene Rohre feuern kurz nacheinander, danach bleibt alles leer, bis der Spieler lädt', () => {
  const s = boat();
  assert.equal(fireAll(s), 3); assert.equal(s.fired, 3); assert.equal(s.ammo, 3);
  run(s, 600);
  assert.equal(SIM.readyTubes(s), 0); assert.equal(SIM.fire(s, 0), false);
  assert.ok(load(s, 1)); assert.equal(SIM.fire(s, 0), false, 'erst fluten');
  assert.ok(run(s, 7).includes('evTube')); assert.equal(s.bay.pick, 1); assert.equal(SIM.fire(s, 0), true);
});

test('Handgriffe gehen nur in der richtigen Reihenfolge und nur mit Vorrat', () => {
  const s = boat(); fireAll(s);
  for (const act of ['load', 'shut', 'flood', 'empty', 'toString']) assert.equal(SIM.work(s, 0, act, 'fast'), false, act);
  assert.equal(SIM.work(s, 9, 'open'), false);
  assert.ok(SIM.work(s, 0, 'open')); assert.equal(SIM.work(s, 0, 'load', 'constructor'), false);
  s.bay.rack.quiet = 0; assert.equal(SIM.work(s, 0, 'load', 'quiet'), false);
  const before = SIM.stock(s.bay); assert.ok(SIM.work(s, 0, 'load', 'fast')); assert.equal(SIM.stock(s.bay), before);
  assert.ok(SIM.work(s, 0, 'empty')); assert.deepEqual([s.bay.tubes[0].step, SIM.stock(s.bay)], [1, before]);
});

test('Ausbau und Schäden ändern, wie schnell ein Rohr flutet', () => {
  const time = (mods, hurt) => { const s = boat('standard', {}, mods); fireAll(s); s.damage.tubes = hurt; s.boat.mods = { ...mods, crew: 0 }; load(s, 0); let t = 0; while (!SIM.readyTubes(s) && t < 99) { run(s, 0.25); t += 0.25; } return t; };
  const usual = time({}, 0);
  assert.ok(Math.abs(usual - 6) <= 0.5); assert.ok(time({ reload: 0.6 }, 0) < usual * 0.7); assert.ok(time({}, 1) > usual * 2);
});

test('Laden ist getaucht weiter zu hören, aber nur kurz', () => {
  for (const change of [{}, { depth: 45, depthOrder: 2 }]) {
    const s = boat('standard', change), calm = SIM.noticeRange(s, 'escort');
    SIM.work(s, 0, 'empty');
    assert.ok(Math.abs(SIM.noticeRange(s, 'escort') / calm - SIM.BAY.din) < 1e-9);
    run(s, SIM.BAY.hush + 1); assert.ok(Math.abs(SIM.noticeRange(s, 'escort') - calm) < 1);
  }
});

test('Leise Torpedos laufen langsamer und kürzer und verraten nach einem Treffer weniger', () => {
  const hit = (kind) => {
    const s = SIM.newGame(); Object.assign(s.boat, SEA, { depth: 12, depthOrder: 1 }); s.suspicion = 0;
    s.bay.pick = s.bay.tubes.findIndex((q) => q.kind === kind);
    const ship = s.ships[0], guard = s.ships.find((x) => SIM.isEscort(x.id)); s.ships = [ship, guard];
    SIM.fire(s, 0); const t = s.torpedoes[0]; delete t.fuse; // hier zählt nur die Sorte, nicht die eingestellte Entfernung
    assert.equal(t.kind, kind);
    const range = SIM.KINDS[kind].range; let far = 0; const q = { ...t }; while (SIM.moveTorpedo(q, 0.25)) far = q.run; assert.ok(far <= range);
    for (let i = 0; i < 4 && s.torpedoes.length; i++) { Object.assign(ship, { x: t.x, y: t.y }); SIM.step(s, 0.25, null); Object.assign(t, { x: ship.x, y: ship.y }); }
    return { s, stray: s.lastKnown ? SIM.dist(s.lastKnown, s.boat) : null };
  };
  const loud = hit('fast'), quiet = hit('quiet');
  assert.ok(loud.s.suspicion > quiet.s.suspicion + 0.2);
  assert.ok(loud.stray < 5 && quiet.stray >= 150 && quiet.stray <= 410, `${loud.stray} ${quiet.stray}`);
  const target = { ...SEA, x: SEA.x + 900, heading: 0, v: 3 }, lead = (kind) => { const s = boat(); s.bay.pick = s.bay.tubes.findIndex((q) => q.kind === kind); return SIM.angleDiff(90, SIM.aimBearing(s, target)); };
  assert.ok(lead('quiet') > lead('fast'), 'langsamer Torpedo braucht mehr Vorhalt');
});

test('Spielstände: Laden bleibt erhalten, alte und beschädigte werden ergänzt', () => {
  const copy = (s) => SIM.upgrade(JSON.parse(JSON.stringify(s)));
  const s = boat(); fireAll(s); SIM.work(s, 0, 'open'); assert.deepEqual(copy(s).bay, s.bay);
  for (const ammo of [0, 1, 2, 4, 6]) { const old = boat(); delete old.bay; old.ammo = ammo; const t = copy(old); assert.equal(SIM.stock(t.bay), ammo); assert.equal(t.ammo, ammo); }
  for (const bay of [null, {}, { tubes: [null, null, null], rack: {}, pick: 0, loud: 0 }, { ...s.bay, tubes: s.bay.tubes.slice(1) }]) { const old = boat(); old.bay = bay; assert.equal(copy(old).bay.tubes.length, 3); }
});

test('Der Hafen füllt Rohre und Gestell wieder auf', () => {
  const s = SIM.newGame(); SIM.fire(s, 0); assert.equal(s.ammo, 5); run(s, 1); assert.equal(SIM.readyTubes(s), 3); assert.equal(s.ammo, 6);
});

// Finger: derselbe Ablauf wie auf dem Handy, in jeder Bildschirmform
const SCREENS = [[360, 480], [320, 230], [280, 214], [360, 300], [390, 620], [420, 250]];
function turn(s, c, r, degrees, W, H) {
  const at = (a) => ({ x: c.x + Math.sin(a * Math.PI / 180) * r, y: c.y - Math.cos(a * Math.PI / 180) * r }); let note = null;
  TUBES.down(s, at(0), W, H); for (let a = 0; a <= degrees; a += 15) note = TUBES.move(s, at(a), W, H) || note; TUBES.up(s, at(degrees), W, H);
  return note;
}
test('Alles liegt im Bild und lässt sich von Hand laden', () => {
  for (const [W, H] of SCREENS) for (const type of CRAFT.submarines) {
    const s = boat(type), n = s.bay.tubes.length, q = TUBES.layout(W, H, n), where = `${type} ${W}x${H}`; fireAll(s);
    for (const o of q.tubes) assert.ok(o.x - o.r >= 0 && o.x + o.r <= q.w && o.y - o.r > 0 && o.y + o.r < q.rail, where);
    for (let i = 1; i < n; i++) assert.ok(q.tubes[i].x - q.tubes[i - 1].x > q.tubes[0].r * 2, where);
    assert.ok(q.wheel.r >= 12 && q.wheel.y + q.wheel.r <= H && q.lever.y1 - q.lever.y0 >= 24 && q.lever.y1 < H, where);
    assert.ok(q.rows.fast.h >= 14 && q.rows.quiet.y + q.rows.quiet.h <= q.low, `${where} ${q.rows.fast.h}`);
    const i = n - 1, o = q.tubes[i], row = q.rows.fast, from = { x: row.x + 60, y: row.y + row.h / 2 };
    TUBES.tap(s, o, W, H); assert.equal(s.bay.tubes[i].step, 1, where);
    TUBES.down(s, from, W, H); TUBES.move(s, o, W, H); assert.equal(TUBES.up(s, o, W, H), null); assert.equal(s.bay.tubes[i].step, 2, where);
    turn(s, q.wheel, q.wheel.r - 3, 200, W, H); assert.equal(s.bay.tubes[i].step, 2, where);
    turn(s, q.wheel, q.wheel.r - 3, 200, W, H); assert.equal(s.bay.tubes[i].step, 3, where);
    TUBES.down(s, { x: q.lever.x, y: q.lever.y0 }, W, H); TUBES.move(s, { x: q.lever.x, y: q.lever.y1 }, W, H); TUBES.up(s, { x: q.lever.x, y: q.lever.y1 }, W, H);
    assert.equal(s.bay.tubes[i].step, 4, where); assert.deepEqual(TUBES.heard().filter((k) => k !== 'ratchet'), ['door', 'chain', 'door', 'soak']);
    run(s, 9); assert.equal(SIM.readyTubes(s), 1, where);
  }
});

test('Daneben gezogen oder abgebrochen: Der Torpedo bleibt im Gestell', () => {
  const [W, H] = SCREENS[0], s = boat(); fireAll(s);
  const q = TUBES.layout(W, H, 3), row = q.rows.fast, from = { x: row.x + 60, y: row.y + row.h / 2 }, n = s.bay.rack.fast;
  const drag = (to, end = to) => { TUBES.down(s, from, W, H); TUBES.move(s, to, W, H); return TUBES.up(s, end, W, H); };
  assert.equal(drag({ x: 180, y: q.rail }), 'bayMissed'); assert.equal(drag(q.tubes[0]), 'bayFirstOpen');
  TUBES.tap(s, q.tubes[0], W, H); assert.equal(drag(q.tubes[0], null), null);
  assert.equal(s.bay.rack.fast, n);
});

test('Undichte Rohre lassen sich von Hand reparieren', () => {
  const [W, H] = SCREENS[0], s = boat(); s.damage.tubes = 0.25;
  assert.ok(TUBES.trouble(s)); assert.equal(TUBES.broken(s), 1);
  const q = TUBES.layout(W, H, 3); let note = null;
  for (const v of q.valves) note = note || turn(s, v, 10, 1200, W, H);
  assert.equal(note, 'evFixed_tubes'); assert.equal(s.damage.tubes, 0); TUBES.heard();
});

test('Tasten und Knöpfe laden genauso', () => {
  const s = boat(); fireAll(s); TUBES.follow(s);
  TUBES.key(s, 'ArrowUp'); assert.equal(TUBES.load(s, 'quiet'), null);
  for (let i = 0; i < 4; i++) TUBES.key(s, 'ArrowUp');
  TUBES.key(s, 'ArrowDown'); run(s, 7);
  assert.equal(SIM.readyTubes(s), 1); assert.equal(SIM.nextKind(s), 'quiet');
});

test('Das Schild am Bug leuchtet, solange etwas zu laden ist', () => {
  const door = STATIONS.LIST.find((q) => q.id === 'torpedo'), s = boat();
  assert.equal(door.news(s), false); SIM.fire(s, 0); assert.equal(door.news(s), true);
  s.bay.rack = { fast: 0, quiet: 0 }; assert.equal(door.news(s), false);
});

test('Übungen: Laden ist zu schaffen, beim Schießen gehen die Rohre nie aus', () => {
  const s = SIM.newDrill('load'); assert.equal(s.bay.tubes[0].step, 0);
  for (let i = 0; i < 400 && s.status === 'playing'; i++) {
    if (s.drill.step < 4 && s.bay.tubes[0].step < 4) SIM.work(s, 0, ['open', 'load', 'shut', 'flood'][s.bay.tubes[0].step], 'quiet');
    if (s.drill.step === 4) SIM.handRepair(s, 'tubes', 0.5);
    SIM.step(s, 0.25, null);
  }
  assert.equal(s.status, 'won');
  const shoot = SIM.newDrill('shoot'); shoot.ships = []; for (let i = 0; i < 9; i++) { assert.equal(SIM.fire(shoot, 0), true, `Schuss ${i}`); for (let k = 0; k < 14; k++) SIM.step(shoot, 0.25, null); }
  assert.ok(DRILLS.DRILLS.tut_shoot.serve);
});

test('Arcade, taktisch: Rohre laden, wählen und abfeuern läuft beim Gastgeber, Eingaben werden geprüft', () => {
  const a = ARENA.newArena([0, 1], { random: () => 0.5 }), p = a.players[0], go = (n) => ARENA.step(a, n / a.rules.pace);
  assert.equal(p.bay.rack.quiet + p.bay.tubes.filter((q) => q.kind === 'quiet').length, 0);
  assert.equal(SIM.stock(p.bay), CRAFT.of('standard').arcadeAmmo);
  for (let i = 0; i < 3; i++) { assert.equal(ARENA.fire(a, 0, 180), true); go(4); }
  assert.equal(ARENA.fire(a, 0, 180), false);
  for (const i of [-1, 7, 1.5, '__proto__', null, undefined]) for (const act of ['open', 'pick', 'xx']) assert.equal(ARENA.load(a, 0, i, act), false);
  for (const act of ['open', 'load', 'shut', 'flood']) assert.equal(ARENA.load(a, 0, 2, act, 'fast'), true, act);
  go(8);
  const view = JSON.parse(JSON.stringify(ARENA.viewFor(a, 0)));
  assert.equal(SIM.tubeReady(view.bay.tubes[2]), true); assert.equal(ARENA.load(a, 0, 2, 'pick'), true); assert.equal(ARENA.fire(a, 0, 180), true);
  go(CRAFT.of('standard').refill + 2); assert.ok(p.bay.rack.fast >= 1); assert.equal(p.ammo, SIM.stock(p.bay));
});

test('Arcade, schnell und Überwasserschiffe laden weiter von selbst', () => {
  const fast = ARENA.newArena([0, 1], { style: 'fast' }); assert.ok(!fast.players[0].bay);
  const a = ARENA.newArena([0, 1], { crafts: { 0: 'speedboat' } }), p = a.players[0]; assert.equal(p.bay, null);
  assert.equal(ARENA.load(a, 0, 0, 'open'), false); assert.equal(ARENA.fire(a, 0, 180), true); ARENA.step(a, 4); assert.equal(p.reload, 0);
});

test('Ein bereites Rohr klingt nur einmal', () => {
  const s = boat(); SIM.fire(s, 0); const a = SCAPE.snapshot(s); run(s, 4);
  assert.ok(!SCAPE.cues(a, SCAPE.snapshot(s), { station: 'look' }).some(([n]) => n === 'loaded')); assert.equal(SCAPE.NEWS.evTube, 'loaded');
});
