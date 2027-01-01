const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'optics', 'bridge', 'views']) require(`../app/${f}.js`);
const { VIEWS } = globalThis;

test('Zentrale: Der Hintergrund springt bei Tempoänderungen nicht, auch spät am Tag', () => {
  const dt = 1 / 60;
  let time = 3000, speed = 0, last = VIEWS.travel(time, speed);
  const drive = (want, frames) => {
    const from = last;
    for (let i = 0; i < frames; i++) {
      time += dt; speed += Math.max(-0.35 * dt, Math.min(0.35 * dt, want - speed));
      const now = VIEWS.travel(time, speed);
      assert.ok(Math.abs(now - last) <= 8 * 1.4 * dt + 1e-6, `Sprung um ${now - last} Bildpunkte`);
      last = now;
    }
    return last - from;
  };
  assert.ok(drive(8, 1800) > 0);
  drive(0, 1800);
  assert.ok(drive(-2, 600) < 0, 'rückwärts läuft er andersherum');
});

test('Zentrale: Eine neue Fahrt oder ein Stationswechsel verschiebt den Hintergrund nicht', () => {
  const at = VIEWS.travel(5000, 8);
  assert.equal(VIEWS.travel(100, 8), at);
  assert.equal(VIEWS.travel(900, 8), at);
});

test('Zentrale: U-Boote haben Turm und Sehrohr aus demselben Modell wie die Bootsauswahl', () => {
  const { ART, CRAFT } = globalThis;
  for (const type of CRAFT.submarines) {
    const plan = ART.planOf(type), parts = ART.craft(type, '#123456').parts, tower = parts.find((q) => q[5] === 't');
    assert.ok(Math.abs(plan.tower[1] / (plan.stern + plan.nose) - tower[1]) < 0.01, `${type}: Turmbreite`);
    assert.equal(parts.filter((q) => q[6] === 'scope').length, 2, `${type}: Sehrohr`);
    assert.ok(plan.scope <= plan.water, `${type}: Sehrohr passt ins Bild`);
  }
});

test('Zoomstufen: Periskop und Fernglas haben je eigene, + und − gehen Stufe für Stufe bis zum Anschlag', () => {
  const { OPTICS } = globalThis;
  for (const surfaced of [false, true]) {
    const list = OPTICS.zooms(surfaced); assert.ok(list.length >= 4); assert.equal(list[0], 1);
    let z = 1; for (const want of [...list.slice(1), list.at(-1)]) { z = OPTICS.closer(z, 1, surfaced); assert.equal(z, want); }
    for (const want of [...list.slice(0, -1).reverse(), 1]) { z = OPTICS.closer(z, -1, surfaced); assert.equal(z, want); }
  }
  assert.equal(OPTICS.fit(8, true), 7); assert.equal(OPTICS.fit(10, false), 8); assert.equal(OPTICS.fit(1, true), 1);
});

test('Zoomstufen: Zwei Finger springen an der Grenze nicht hin und her', () => {
  const { OPTICS } = globalThis, edge = Math.sqrt(2 * 4);
  assert.equal(OPTICS.pinch(2, edge * 1.03, false), 2); assert.equal(OPTICS.pinch(4, edge * 0.97, false), 4);
  assert.equal(OPTICS.pinch(2, 3.6, false), 4); assert.equal(OPTICS.pinch(1, 40, false), 8); assert.equal(OPTICS.pinch(8, 0.1, false), 1);
});

test('Brücke: Das Fernglas nimmt man vom Turmrand, das Drehrad rastet auf jeder Stufe und an beiden Enden', () => {
  const { BRIDGE, SIM, OPTICS } = globalThis, s = SIM.newGame(), W = 190, H = 280, mid = (q) => ({ x: q.x + q.w / 2, y: q.y + q.h / 2 });
  s.boat.depth = 0; VIEWS.scope.zoom = 1;
  for (let a = 0; a < 360; a += 15) { // in jeder Blickrichtung in Reichweite und unter dem Horizont
    const q = BRIDGE.takeAt(W, H, s, a); assert.ok(q.y > H / 2 && q.y + q.h < H && q.x + q.w <= W, `Blick ${a}`);
    assert.equal(BRIDGE.tap(s, mid(q), W, H, 1, a), 'take');
  }
  assert.equal(BRIDGE.tap(s, { x: 20, y: 150 }, W, H, 1, 0), null, 'daneben setzt wie bisher den Kurs');
  const [low, middle, top] = OPTICS.zooms(true).slice(1), p = mid(BRIDGE.wheelAt(W, H));
  assert.ok(BRIDGE.down(s, p, W, H, low));
  assert.equal(BRIDGE.move({ x: p.x, y: p.y + 8 }, low), low); assert.equal(BRIDGE.move({ x: p.x, y: p.y + 28 }, low), middle); assert.equal(BRIDGE.move({ x: p.x, y: p.y + 400 }, middle), top); assert.equal(BRIDGE.move({ x: p.x, y: p.y - 400 }, top), low);
  BRIDGE.up(); assert.ok(!BRIDGE.holds());
  assert.equal(BRIDGE.tap(s, { x: p.x, y: p.y - 20 }, W, H, low, 0), middle); assert.equal(BRIDGE.tap(s, { x: p.x, y: p.y + 20 }, W, H, low, 0), low);
  s.boat.depth = 12; assert.equal(BRIDGE.down(s, p, W, H, 4), false, 'am Periskop gibt es das Rad nicht');
});

test('Land: Beim Schwenken wandert jede Spalte der Küste um ganze Bildpunkte, ohne Lücken oder Sprünge', () => {
  for (const [W, zoom] of [[365, 1], [365, 8], [760, 1]]) {
    const f = (W / 2 / Math.tan(21 * Math.PI / 180)) * zoom, runs = VIEWS.bandRuns(W, f);
    let x = 0, last = runs[0].at - 1;
    for (const q of runs) {
      assert.equal(q.x, x, 'jede Bildspalte genau einmal'); x += q.n;
      assert.ok(q.at - last <= 1 && q.at >= last, 'keine Peilung fehlt'); last = q.at + q.n - 1;
    }
    assert.equal(x, W);
    assert.ok(runs.length < W * 0.08, `${runs.length} Stücke`);
  }
});

test('Land: Neuzeichnen verteilt sich auf mehrere Bilder, bei schneller Bewegung auf weniger', () => {
  assert.equal(VIEWS.share(13, 0), 4); assert.equal(VIEWS.share(13, 0.3), 5);
  assert.equal(VIEWS.share(13, 0.6), 13); assert.equal(VIEWS.share(13, 9), 13);
});
