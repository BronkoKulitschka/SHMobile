const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'stations', 'views', 'radio', 'engine', 'soundscape']) require(`../app/${f}.js`);
const { ENGINE, SIM, SCAPE, DRILLS, STATIONS, I18N } = globalThis;

const SEA = { x: 3600, y: 3700 }; // tiefes Wasser, weit weg vom Hafen
function boat(change = {}, machine = {}) {
  const s = SIM.newGame(); s.ships = []; s.plan = { groups: [], goals: [{ type: 'visit', x: 0, y: 0, r: 1, hold: 1 }] }; s.convoy = [];
  Object.assign(s.boat, SEA, { heading: 180, targetHeading: 180 }, change); Object.assign(s.machine, machine);
  return s;
}
function run(s, seconds) { const keys = []; for (let t = 0; t < seconds; t += 0.25) keys.push(...SIM.step(s, 0.25, null).map((e) => e.key)); return keys; }

test('Ohne Eingriff fährt alles wie vorher: gleiche Fahrt, gleiche Batterie, keine Hitze', () => {
  for (const [depthOrder, depth] of [[0, 0], [1, 12], [2, 45]]) for (const throttle of [0, 1, 2, 3, 4]) {
    const start = { depthOrder, depth, throttle, battery: 0.5 }, a = boat(start), b = boat(start); delete b.machine;
    for (let i = 0; i < 1200; i++) { SIM.step(a, 0.25, null); SIM.stepBoat(b, 0.25, []); }
    assert.deepEqual([a.boat.speed, a.boat.battery, a.boat.x, a.boat.y], [b.boat.speed, b.boat.battery, b.boat.x, b.boat.y], `${depthOrder} ${throttle}`);
    assert.ok(a.machine.heat < SIM.MACHINE.hot && !a.damage.engine);
  }
});

test('Drehzahl bringt Fahrt und Hitze, die Kühlung hält sie im Zaum', () => {
  const full = boat({ throttle: 4 }), fast = boat({ throttle: 4 }, { trim: 0.2 }), cool = boat({ throttle: 4 }, { trim: 0.2, pump: 0.8 });
  run(full, 60); const told = run(fast, 300); run(cool, 300); run(full, 240);
  assert.ok(fast.boat.speed > full.boat.speed * 1.15 && cool.boat.speed > full.boat.speed * 1.1);
  assert.equal(told.filter((k) => k === 'evHot').length, 1);
  assert.ok(cool.machine.heat < SIM.MACHINE.hot);
});

test('Wer die Hitze nicht beachtet, beschädigt den Motor, und glühend repariert ihn niemand', () => {
  const s = boat({ throttle: 4 }, { trim: 0.2, pump: 0.2 }), told = run(s, 600);
  assert.ok(told.includes('evHot') && told.includes('evMelt') && s.damage.engine > 0.2);
  assert.equal(SIM.handRepair(s, 'engine', 12), false);
  s.boat.throttle = 1; run(s, 400);
  assert.equal(s.damage.engine, 0);
});

test('Laden kostet Fahrt und geht mit Diesel aufgetaucht und langsamer am Schnorchel', () => {
  const rate = (mix, change = {}, m = {}) => SIM.current(boat(change, { mix, ...m }));
  assert.ok(rate(1) > 2 * rate(0.5)); assert.equal(rate(0), 0);
  for (const mix of [0.5, 1]) assert.ok(rate(mix, { depth: 12 }) > 0 && rate(mix, { depth: 12 }) < rate(mix) / 2);
  assert.equal(rate(0, { depth: 12 }), 0); assert.ok(rate(1, { depth: 12 }, { drive: 'electric' }) < 0);
  const slow = boat({ depth: 12, depthOrder: 1, throttle: 4 }, { mix: 1 }), quick = boat({ depth: 12, depthOrder: 1, throttle: 4 }); run(slow, 60); run(quick, 60);
  assert.ok(slow.boat.speed < quick.boat.speed * 0.7 && slow.machine.heat > quick.machine.heat);
  assert.ok(rate(1, { depth: 45 }) < 0 && rate(1, {}, { drive: 'electric' }) < 0);
  const a = boat({ throttle: 4 }, { mix: 1 }), b = boat({ throttle: 4 }, { mix: 0 }); run(a, 60); run(b, 60);
  assert.ok(a.boat.speed < b.boat.speed * 0.7);
});

test('E-Maschine: leiser bis Periskoptiefe, tief unten gibt es keinen Diesel, leer springt er wieder an', () => {
  const d = boat({ depth: 12, depthOrder: 1, speed: 1 }), e = boat({ depth: 12, depthOrder: 1, speed: 1 }, { drive: 'electric' });
  assert.ok(SIM.noticeRange(e, 'escort') < SIM.noticeRange(d, 'escort')); assert.equal(SIM.snorkeling(e), false);
  const deep = boat({ depth: 45, depthOrder: 2 });
  assert.equal(SIM.onDiesel(deep), false); assert.equal(SIM.setMachine(deep, { drive: 'electric' }), false);
  e.boat.battery = 0.0001; e.boat.throttle = 3;
  assert.ok(run(e, 20).includes('evDiesel')); assert.equal(e.machine.drive, 'diesel');
});

test('Umschalten auf die E-Maschine senkt Lärm, Anzeige und Motorgeräusch deutlich, in jeder Fahrtstufe', () => {
  for (const depth of [0, 12]) for (const throttle of [1, 2, 3, 4]) {
    const [d, e] = ['diesel', 'electric'].map((drive) => {
      const s = boat({ depth, depthOrder: depth ? 1 : 0, throttle }, { drive }); run(s, 30);
      return { heard: SIM.noticeRange(s, 'escort'), dial: ENGINE.gauges(s)[3], sound: SCAPE.mix(s, { station: 'engine' }).engine?.gain || 0 };
    });
    const name = `${depth} m, Stufe ${throttle - 1}`;
    assert.ok(e.heard <= d.heard * 0.71, name); assert.ok(e.dial <= d.dial - 0.15, name); assert.ok(throttle === 1 ? !e.sound && !d.sound : e.sound < d.sound * 0.6, name);
  }
  // Tief unten bleibt es am sichersten
  for (const speed of [0, 1.2, 2.3, 3.5]) assert.ok(SIM.noticeRange(boat({ depth: 45, speed }), 'escort') < SIM.noticeRange(boat({ depth: 12, speed }, { drive: 'electric' }), 'escort'));
});

test('Gedrosselte Pumpen sind leiser, heizen aber', () => {
  const at = (pump) => boat({ depth: 45, depthOrder: 2, throttle: 3, speed: 2 }, { pump });
  assert.ok(SIM.noticeRange(at(0), 'escort') < SIM.noticeRange(at(0.5), 'escort') && SIM.noticeRange(at(1), 'escort') > SIM.noticeRange(at(0.5), 'escort'));
  assert.ok(SIM.heatGoal(at(0)) > SIM.MACHINE.hot);
});

test('Mit gedrosselter Drehzahl lässt sich auch bei halber Fahrt horchen', () => {
  const s = boat({ depth: 12, depthOrder: 1, throttle: 3 }); run(s, 30); assert.equal(SIM.listening(s), false);
  SIM.setMachine(s, { trim: -0.2 }); run(s, 30); assert.equal(SIM.listening(s), true);
});

const SIZES = [[360, 470], [360, 300], [393, 560], [470, 298], [238, 258], [560, 320]];
test('Alles liegt im Bild, und nichts zum Anfassen überdeckt sich', () => {
  for (const [W, H] of SIZES) {
    const q = ENGINE.layout(W, H), parts = [q.dials, q.board, q.tele, q.trim, q.pump, q.drive, q.mix], name = `${W}x${H}`;
    for (const p of parts) assert.ok(p.w > 0 && p.h > 0 && p.x >= 0 && p.x + p.w <= W + 1 && p.y >= 0 && p.y + p.h <= H + 1, name);
    parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, name)));
    for (const p of [q.tele, q.trim, q.pump]) assert.ok(p.r >= 14, `${name} ${p.r}`);
  }
});

test('Räder, Hebel und Telegraf lassen sich ziehen und tippen', () => {
  for (const [W, H] of SIZES) {
    const s = boat(), q = ENGINE.layout(W, H), pull = (from, to) => { assert.ok(ENGINE.down(s, from, W, H)); const say = ENGINE.move(s, to, W, H); ENGINE.up(); return say; };
    const rim = (c, a) => ({ x: c.cx + Math.sin(a) * c.r * 0.8, y: c.cy - Math.cos(a) * c.r * 0.8 });
    pull(rim(q.trim, 0), rim(q.trim, 1.5)); assert.ok(s.machine.trim > 0.05);
    pull(rim(q.pump, 0), rim(q.pump, -1.5)); assert.ok(s.machine.pump < 0.4);
    pull({ x: q.mix.x0 + 5, y: q.mix.cy }, { x: q.mix.x1 + 5, y: q.mix.cy }); assert.equal(s.machine.mix, 1);
    pull({ x: q.drive.x0, y: q.drive.cy }, { x: q.drive.x1, y: q.drive.cy }); assert.equal(s.machine.drive, 'electric');
    ENGINE.tap(s, { x: q.tele.cx, y: q.tele.cy - q.tele.r * 0.8 }, W, H); assert.equal(s.boat.throttle, 2);
    ENGINE.tap(s, { x: q.tele.cx, y: q.tele.cy + q.tele.r * 0.8 }, W, H); assert.equal(s.boat.throttle, 2); // unten ist kein Feld
    ENGINE.ring(s, 9); assert.equal(s.boat.throttle, 4); ENGINE.ring(s, -9); assert.equal(s.boat.throttle, 0);
    assert.equal(ENGINE.relax(s), true); const { heat, ...rest } = s.machine; assert.deepEqual(rest, { ...SIM.CREW });
    s.boat.depth = 45; assert.equal(pull({ x: q.drive.x0, y: q.drive.cy }, { x: q.drive.x1, y: q.drive.cy }), 'engDeep');
    assert.equal(ENGINE.down(s, { x: 2, y: 2 }, W, H), false);
  }
});

test('Lecks und Sicherungen: jedes ist von Hand zu reparieren, das angefasste zuerst', () => {
  for (const [W, H] of SIZES) {
    const s = boat({}, {}), q = ENGINE.layout(W, H); s.damage.engine = 1; s.damage.battery = 1; ENGINE.follow(s);
    assert.ok(ENGINE.trouble(s));
    let said = null;
    q.valves.forEach((v, i) => { // drei Umdrehungen je Leck
      const at = (a) => ({ x: v.x + Math.sin(a) * 10, y: v.y - Math.cos(a) * 10 }); ENGINE.down(s, at(0), W, H);
      for (let n = 1; n <= 37; n++) said = ENGINE.move(s, at(n * Math.PI / 6), W, H) || said;
      ENGINE.up(); assert.equal(ENGINE.broken(s, 'engine'), 3 - i, `${W}x${H} ${i}`);
    });
    assert.equal(said, 'evFixed_engine'); assert.equal(s.damage.engine, 0);
    for (let n = 0; n < 12; n++) said = ENGINE.tap(s, q.fuses[n % 4], W, H);
    assert.equal(said, 'evFixed_battery'); assert.ok(!ENGINE.trouble(s));
  }
});

test('Der Maschinist meldet das Dringendste, in beiden Sprachen', () => {
  for (const lang of ['de', 'en']) {
    I18N.lang = lang; const { T } = I18N, s = boat({ battery: 0.5 });
    assert.equal(ENGINE.report(s), T('engCharge', { n: 6 }));
    s.boat.depth = 12; assert.equal(ENGINE.report(s), T('engSnorkel', { n: 14 }));
    s.damage.engine = 0.2; assert.equal(ENGINE.report(s), T('engLeak')); s.machine.heat = 0.9; assert.equal(ENGINE.report(s), T('engHot'));
  }
  I18N.lang = 'de';
});

test('Alte Spielstände und gespeicherte Einstellungen laufen weiter', () => {
  const { machine, ...old } = SIM.newGame();
  assert.deepEqual(SIM.upgrade(old).machine, machine);
  assert.equal(SIM.upgrade({ ...old, machine: { ...machine, trim: 0.1 } }).machine.trim, 0.1);
});

test('Im Boot ist es im Maschinenraum am lautesten, Umkuppeln ist zu hören', () => {
  const s = boat({ speed: 3, throttle: 3 }), loud = (station) => SCAPE.mix(s, { station }).engine.gain;
  assert.ok(loud('engine') > loud('control'));
  const a = SCAPE.snapshot(s); SIM.setMachine(s, { drive: 'electric' });
  assert.deepEqual(SCAPE.cues(a, SCAPE.snapshot(s), {}).map(([n]) => n), ['clutch']);
  assert.equal(SCAPE.mix(s, { station: 'engine' }).engine.loop, 'electric');
});

test('Übung Maschinenraum ist wie beschrieben zu schaffen', () => {
  const s = SIM.newDrill('engine'), act = [{ trim: 0.12 }, { pump: 0.8 }, { mix: 1 }, { drive: 'electric' }, {}, SIM.CREW];
  for (let i = 0; i < 1600 && s.status === 'playing'; i++) {
    const n = s.drill.step; if (n === 3) s.boat.depthOrder = 1;
    SIM.setMachine(s, act[n]); if (n === 4) SIM.handRepair(s, 'engine', 0.25);
    SIM.step(s, 0.25, null);
  }
  assert.equal(s.status, 'won', `Schritt ${s.drill.step}`); assert.ok(s.time < 200, String(s.time));
  assert.equal(DRILLS.DRILLS.engine.steps.length, 6);
});
