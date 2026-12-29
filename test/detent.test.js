const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'table', 'stations', 'optics', 'views', 'radio', 'engine', 'tubes']) require(`../app/${f}.js`);
const { DETENT, SIM, TABLE, VIEWS, RADIO, ENGINE, TUBES, OPTICS } = globalThis;
const W = 360, H = 470;
const onRim = (c, a, r = 20) => ({ x: c.x + Math.sin(a * Math.PI / 180) * r, y: c.y - Math.cos(a * Math.PI / 180) * r });
const near = (v, size) => assert.ok(Math.abs(v / size - Math.round(v / size)) < 1e-6, `${v} liegt nicht auf einer Raste von ${size}`);
function boat() { const s = SIM.newGame(); s.ships = []; Object.assign(s.boat, { x: 5000, y: 5000, depth: 0, depthOrder: 0 }); return s; }

test('Eine Raste hält fest, bis der Finger deutlich darüber hinaus ist, und meldet jeden Sprung einmal', () => {
  DETENT.felt();
  assert.equal(DETENT.step(0.5, 0.53, 0.05, 0, 1), 0.5); assert.equal(DETENT.felt(), false);
  assert.equal(DETENT.step(0.5, 0.54, 0.05, 0, 1), 0.55); assert.equal(DETENT.felt(), true); assert.equal(DETENT.felt(), false);
  assert.equal(DETENT.step(1, 1.4, 0.05, 0, 1), 1); assert.equal(DETENT.felt(), false, 'am Anschlag klickt nichts');
  assert.ok(Object.is(DETENT.near(-0.001, 0.025), 0)); assert.equal(DETENT.near(0.3, 0.1), 0.3);
  assert.equal(DETENT.degree(0, 359.5), 0); assert.equal(DETENT.degree(0, 359.2), 359); assert.equal(DETENT.degree(359, 0.1), 0);
  const cog = {}; let sum = 0; for (let i = 0; i < 360; i++) sum += DETENT.ratchet(cog, 1); near(sum, 15); assert.ok(Math.abs(sum - 360) <= 15);
});

test('Horchgerät, Entfernungstrommel, Räder und Hebel stehen beim Ziehen immer auf einer Raste', () => {
  const s = boat(); let clicks = 0; DETENT.felt(); const count = () => { if (DETENT.felt()) clicks++; };
  const r = RADIO.layout(W, H); RADIO.follow(s); RADIO.down(s, onRim(r, 10, 60), W, H);
  for (let a = 10; a < 60; a += 0.3) { RADIO.move(s, onRim(r, a, 60), W, H); near(RADIO.hand.a, 1); count(); } RADIO.up();
  assert.ok(clicks >= 48 && clicks <= 50, String(clicks));
  s.boat.depth = 12; s.boat.depthOrder = 1; const d = OPTICS.drumAt(H); clicks = 0;
  assert.ok(OPTICS.down(s, { x: d.x + 20, y: d.y + 40 }, H)); for (let y = 40; y < 100; y++) { OPTICS.move(s, { x: d.x + 20, y: d.y + y }); near(s.setRange, SIM.FUSE.step); count(); } OPTICS.up(); assert.equal(clicks, 5);
  const q = ENGINE.layout(W, H);
  for (const [k, size] of [['trim', 0.025], ['pump', 0.05]]) {
    const c = { x: q[k].cx, y: q[k].cy }; ENGINE.down(s, onRim(c, 0), W, H); clicks = 0;
    for (let a = 0; a < 90; a += 3) { ENGINE.move(s, onRim(c, a), W, H); near(s.machine[k], size); count(); } ENGINE.up(); assert.ok(clicks >= 4, k);
  }
  ENGINE.down(s, { x: q.mix.x0, y: q.mix.cy }, W, H); clicks = 0;
  for (let x = q.mix.x0; x <= q.mix.x1; x++) { ENGINE.move(s, { x, y: q.mix.cy }, W, H); near(s.machine.mix, 0.1); count(); } ENGINE.up();
  assert.equal(s.machine.mix, 1); assert.ok(clicks >= 10);
});

test('Fluthebel rastet unten ein und klickt einmal', () => {
  const s = boat(); TUBES.follow(s); const q = TUBES.layout(W, H, s.bay.tubes.length), x = q.lever.x; let clicks = 0; DETENT.felt();
  assert.ok(TUBES.down(s, { x, y: q.lever.y0 }, W, H));
  for (let y = q.lever.y0; y <= q.lever.y1; y++) { TUBES.move(s, { x, y }, W, H); if (DETENT.felt()) clicks++; }
  TUBES.up(s, { x, y: q.lever.y1 }, W, H); assert.equal(clicks, 1);
});

test('Zirkel: Die Spitze bleibt auf der Linie, auch wenn der Finger etwas abweicht, im Freien rastet die Öffnung', () => {
  const s = boat(); Object.assign(VIEWS.map, { desk: true, zoom: 1, x: 5000, y: 5000 }); TABLE.follow(s); TABLE.take(s, 'span', W, H);
  const k = VIEWS.mapScale(W, H), px = (p) => VIEWS.project(p, W, H), tip = px(TABLE.hand.span[1]), y = 5000 + 40 / k;
  TABLE.sheetOf(s).lines.push({ x: 2000, y, a: 90 }); DETENT.felt();
  assert.ok(TABLE.down(s, tip, W, H)); const go = (dx, dy) => { TABLE.move(s, { x: tip.x + dx, y: tip.y + dy }, W, H); return TABLE.caught(); };
  assert.equal(go(-8, 0), null); near(TABLE.reading().value, 50); assert.ok(DETENT.felt(), 'Öffnung klickt');
  assert.equal(go(0, 26), null, 'noch außer Reichweite'); assert.equal(go(0, 30), 'line'); assert.ok(DETENT.felt(), 'Linie klickt');
  for (const dy of [26, 40, 55]) { assert.equal(go(5, dy), 'line', `hält bei ${dy}`); assert.ok(Math.abs(TABLE.hand.span[1].y - y) < 0.01); }
  assert.equal(go(0, 60), null); TABLE.up(); assert.equal(TABLE.caught(), null);
});

test('Winkelmesser und Stift rasten ebenfalls auf einer Linie ein', () => {
  const s = boat(); Object.assign(VIEWS.map, { desk: true, zoom: 1, x: 5000, y: 5000 }); TABLE.follow(s); TABLE.take(s, 'angle', W, H);
  const k = VIEWS.mapScale(W, H), c = VIEWS.project(s.boat, W, H), y = 5000 + 60 / k, q = TABLE.sheetOf(s); q.lines.push({ x: 2000, y, a: 90 });
  TABLE.down(s, c, W, H); TABLE.move(s, { x: c.x + 30, y: c.y + 54 }, W, H); assert.ok(Math.abs(TABLE.hand.angle.at.y - y) < 0.01); TABLE.up();
  TABLE.take(s, 'angle', W, H); TABLE.take(s, 'pencil', W, H); TABLE.tap(s, { x: c.x - 40, y: c.y + 65 }, W, H); assert.ok(Math.abs(q.crosses[0].y - y) < 0.01);
});
