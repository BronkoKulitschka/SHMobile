const test = require('node:test');
const assert = require('node:assert');
const WORLD = require('../app/world.js');
const SIM = require('../app/sim.js');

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

test('Batterie sinkt getaucht und lädt oben', () => {
  const s = SIM.newGame();
  s.boat.depthOrder = 1; s.boat.throttle = 4;
  run(s, 300);
  const low = s.boat.battery;
  assert.ok(low < 0.95);
  s.boat.depthOrder = 0;
  run(s, 60);
  assert.ok(s.boat.battery > low);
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
  run(loud, 120, null, (s) => { const e = s.ships[3]; place(s, e.x + 500, e.y); });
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
  run(s, 6000, (g) => {
    const next = WORLD.ships.map((d) => g.ships.find((x) => x.id === d.id)).find((x) => !(g.recorded[x.id] >= 1) && SIM.dist(x, g.boat) < 1500);
    g.boat.scopeUp = !!next;
    return next ? { bearing: SIM.bearing(g.boat, next) } : null;
  });
  assert.equal(SIM.recordedCount(s), 3, `Status ${s.status}`);
  assert.equal(s.status, 'playing');
  s.boat.scopeUp = false; s.boat.depthOrder = 0;
  for (const [x, y] of [[3500, 7300], [1650, 8300]]) {
    s.waypoint = { x, y }; s.boat.throttle = 4;
    for (let i = 0; i < 8000 && s.waypoint && s.status === 'playing'; i++) SIM.step(s, 0.25, null);
  }
  assert.equal(s.status, 'won');
});

test('Wegpunkt hinter einer Insel wird als versperrt erkannt', () => {
  assert.equal(SIM.pathClear(WORLD.start, { x: 3500, y: 7300 }), true);
  assert.equal(SIM.pathClear(WORLD.start, { x: 2400, y: 4500 }), false);
});
