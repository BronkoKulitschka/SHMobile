const test = require('node:test');
const assert = require('node:assert');
const WORLD = require('../app/world.js');
const { DRILLS, orbit } = require('../app/drills.js');
const SIM = require('../app/sim.js');

// act(s) handelt wie ein Spieler und liefert den Blick durchs Periskop oder null
function run(s, seconds, act = () => null) {
  for (let t = 0; t < seconds && s.status === 'playing'; t += 0.25) SIM.step(s, 0.25, act(s) || null);
  return s;
}

test('Alle Bahnen und Bojen liegen im tiefen Wasser', () => {
  for (const [id, d] of Object.entries(DRILLS)) {
    for (const p of d.buoys || []) assert.ok(SIM.depthAt(p.x, p.y) > 20, id);
    for (const e of d.ships) for (let a = 0; a < 360; a += 5) { const p = orbit({ ...e, angle: a }, 0, 0); assert.ok(SIM.depthAt(p.x, p.y) > 10, `${id} ${e.id} ${a}`); }
    const b = SIM.newDrill(id).boat;
    assert.ok(SIM.depthAt(b.x, b.y) > 50, id);
  }
});

test('Steuern ist zu schaffen', () => {
  const s = run(SIM.newDrill('steer'), 600, (g) => { g.boat.throttle = 3; g.boat.targetHeading = SIM.bearing(g.boat, DRILLS.steer.buoys[Math.max(0, g.drill.step - 1)]); });
  assert.equal(s.status, 'won');
});

test('Tauchen ist zu schaffen und verlangt jeden Schritt', () => {
  const lazy = run(SIM.newDrill('dive'), 200, (g) => { g.boat.depthOrder = 1; });
  assert.equal(lazy.drill.step, 1);
  const s = run(SIM.newDrill('dive'), 400, (g) => { g.boat.depthOrder = [1, 2, 2, 0][g.drill.step]; if (g.drill.step === 2) g.boat.throttle = 1; });
  assert.equal(s.status, 'won');
});

test('Periskop: beide Schiffe lassen sich vom Start aus erfassen', () => {
  const s = run(SIM.newDrill('scope'), 60, (g) => {
    g.boat.scopeUp = true;
    return { bearing: SIM.bearing(g.boat, g.ships.find((x) => !(g.recorded[x.id] >= 1)) || g.ships[0]) };
  });
  assert.equal(s.status, 'won');
});

test('Schießen: Marke anvisieren und feuern versenkt den Tanker', () => {
  const s = run(SIM.newDrill('shoot'), 400, (g) => {
    g.boat.scopeUp = true;
    const ship = g.ships[0];
    if (g.recorded.tanker >= 1) { SIM.measure(g, SIM.bearing(g.boat, ship), 1); const lead = SIM.leadBearing(g.boat, ship); SIM.fire(g, lead); return { bearing: lead }; }
    return { bearing: SIM.bearing(g.boat, ship) };
  });
  assert.equal(s.status, 'won');
  assert.ok(s.time < 80, 'der erste Schuss trifft');
});

test('Messen und Zirkel: nur mit brauchbarer Messung, Linie und Kreuz am richtigen Ort', () => {
  const s = SIM.newDrill('range'), b = s.boat, ship = s.ships[0], look = () => ({ bearing: SIM.bearing(b, ship) });
  run(s, 5, () => { b.scopeUp = true; return look(); }); assert.equal(s.drill.step, 1);
  SIM.noteRange(s, 'tanker', SIM.dist(b, ship) * 2); run(s, 1, look); assert.equal(s.drill.step, 1, 'falsch gemessen');
  s.ranged = {};
  SIM.measure(s, look().bearing, 1); run(s, 1, look); assert.equal(s.drill.step, 2, 'erst eine Messung'); SIM.measure(s, look().bearing, 1); run(s, 1, look); assert.equal(s.drill.step, 3); const q = s.ranged.tanker;
  s.table = { lines: [{ x: b.x, y: b.y, a: q.a }], crosses: [], fixes: {}, sights: {} }; run(s, 1); assert.equal(s.drill.step, 4);
  s.table.crosses.push({ x: b.x, y: b.y, t: 1 }); run(s, 1); assert.equal(s.drill.step, 4, 'Kreuz am falschen Ort');
  s.table.crosses.push({ x: q.x + Math.sin(q.a * Math.PI / 180) * q.r, y: q.y - Math.cos(q.a * Math.PI / 180) * q.r, t: 1 }); run(s, 1);
  assert.equal(s.status, 'won');
});

test('Ausweichen: Wegtauchen klappt, Stehenbleiben und Auftauchen nicht', () => {
  assert.notEqual(run(SIM.newDrill('evade'), 600).status, 'won');
  assert.equal(run(SIM.newDrill('evade'), 600, (g) => { g.boat.depthOrder = 0; }).status, 'lost');
  for (const heading of [180, 225, 270, 315]) {
    const s = run(SIM.newDrill('evade'), 600, (g) => { Object.assign(g.boat, { depthOrder: 2, throttle: 3, targetHeading: heading }); });
    assert.equal(s.status, 'won', `Kurs ${heading}`);
  }
});

test('Freies Üben endet nie und stellt niemanden', () => {
  const s = run(SIM.newDrill('free'), 900, (g) => { g.boat.depthOrder = 0; });
  assert.equal(s.status, 'playing');
  assert.ok(s.suspicion < 1);
  s.ships[0].sunkAt = s.time;
  run(s, 60);
  assert.equal(s.ships[0].sunkAt, undefined);
});

test('Ein normaler Einsatz enthält keine Übung', () => {
  const s = SIM.newGame();
  assert.equal(SIM.drillOf(s), null);
  assert.equal(SIM.targetCount(s), WORLD.ships.length);
});

test('Tutorial lässt sich wie beschrieben durchspielen', () => {
  const s = SIM.newDrill('tutorial'), b = s.boat, mark = DRILLS.tutorial.buoys[0];
  const act = [,,, () => { b.throttle = 3; }, () => { b.targetHeading = 90; }, () => { s.drill.view = 'sea'; }, () => { b.targetHeading = SIM.bearing(b, mark); }, null,
    () => { b.depthOrder = 1; }, () => { b.throttle = 2; }, () => { s.drill.view = 'radio'; }, null, () => { s.drill.view = 'control'; }, null, () => { s.drill.view = 'look'; b.scopeUp = true; }, () => { s.drill.zoom = 4; }, null, null, null, null, null,
    () => { b.depthOrder = 2; b.scopeUp = false; }, () => { b.targetHeading = 200; }, () => { b.depthOrder = 0; }];
  let step = -1;
  for (let i = 0; i < 6000 && s.status === 'playing'; i++) {
    if (s.drill.step !== step) { step = s.drill.step; act[step]?.(); if (!DRILLS.tutorial.steps[step].done) { SIM.nextStep(s); continue; } }
    const ship = s.ships.find((x) => x.id === 'tanker');
    if (step === 11) SIM.noteBearing(s, SIM.bearing(b, ship));
    const lead = ship && s.recorded.tanker >= 1 ? SIM.leadBearing(s.boat, ship) : null;
    if (step >= 17 && step <= 20 && ship && lead !== null) { SIM.measure(s, SIM.bearing(b, ship)); }
    if (step >= 19 && step <= 20 && lead !== null) SIM.fire(s, lead);
    SIM.step(s, 0.25, step >= 14 && step <= 20 && ship ? { bearing: lead ?? SIM.bearing(b, ship) } : null);
  }
  assert.equal(s.status, 'won', `Schritt ${s.drill.step}`);
});
