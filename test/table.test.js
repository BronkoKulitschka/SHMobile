const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'art', 'fleet', 'water', 'table', 'views']) require(`../app/${f}.js`);
const { TABLE, VIEWS, SIM, WORLD, I18N } = globalThis;
const W = 360, H = 306;
const px = (p) => VIEWS.project(p, W, H);
const close = (a, b, d, text) => assert.ok(Math.abs(a - b) <= d, `${text || ''} ${a} statt ${b}`);
function table() {
  const s = SIM.newGame();
  Object.assign(s.boat, { x: 5000, y: 6900 });
  Object.assign(VIEWS.map, { desk: true, zoom: 1, x: 5000, y: 6900 });
  TABLE.follow(s);
  return s;
}

test('Winkelmesser: Tippen auf ein Ziel zeigt den Kurs dorthin', () => {
  const s = table(), goal = { x: 5600, y: 6500 };
  assert.equal(TABLE.take(s, 'angle', W, H), 'angleHint');
  TABLE.tap(s, px(goal), W, H);
  close(TABLE.reading().value, SIM.bearing(s.boat, goal), 0.5, 'Kurs');
});

test('Winkelmesser fährt mit dem Boot mit und rastet auf Punkten ein', () => {
  const s = table(); TABLE.take(s, 'angle', W, H);
  s.boat.x += 300; TABLE.follow(s);
  assert.deepEqual(TABLE.hand.angle.at, { x: s.boat.x, y: s.boat.y });
  TABLE.sheetOf(s).crosses.push({ x: 4400, y: 6600 });
  const from = px(s.boat), to = px({ x: 4400, y: 6600 });
  assert.ok(TABLE.down(s, from, W, H)); TABLE.move(s, { x: to.x + 5, y: to.y - 4 }, W, H); TABLE.up();
  assert.deepEqual(TABLE.hand.angle.at, { x: 4400, y: 6600 });
  assert.equal(TABLE.hand.angle.onBoat, false);
});

test('Lineal dreht sich mit dem Finger, ohne beim Anfassen zu springen', () => {
  const s = table(); TABLE.take(s, 'angle', W, H); TABLE.hand.angle.a = 90;
  const c = px(s.boat);
  assert.ok(TABLE.down(s, { x: c.x + 100, y: c.y + 10 }, W, H));
  TABLE.move(s, { x: c.x + 100, y: c.y + 10 }, W, H);
  close(TABLE.reading().value, 90, 0.01);
  TABLE.move(s, { x: c.x - 10, y: c.y + 100 }, W, H); TABLE.up();
  close(TABLE.reading().value, 180, 0.01);
});

test('Zwei Peillinien von verschiedenen Orten kreuzen sich beim Schiff', () => {
  const ship = { x: 6200, y: 5200 }, from = [{ x: 5000, y: 6900 }, { x: 4300, y: 5600 }].map((p) => ({ ...p, a: SIM.bearing(p, ship) })), p = TABLE.meet(...from);
  close(p.x, ship.x, 1); close(p.y, ship.y, 1);
  assert.equal(TABLE.meet(from[0], { ...from[1], a: from[1].a + 180 }), null, 'hinter dem Beobachter kreuzt nichts');
  for (let a = 0; a < 360; a += 15) { const e = TABLE.edge({ x: 5000, y: 5000, a }); assert.ok([e.x, e.y].some((v) => Math.abs(v) < 0.01 || Math.abs(v - WORLD.size) < 0.01), String(a)); }
});

test('Stift zieht am Lineal, Gummi entfernt nur die angetippte Linie', () => {
  const s = table(), q = TABLE.sheetOf(s); TABLE.take(s, 'angle', W, H);
  for (const a of [90, 0]) { TABLE.hand.angle.a = a; TABLE.take(s, 'pencil', W, H); }
  assert.deepEqual(q.lines.map((l) => l.a), [90, 0]);
  assert.equal(TABLE.hand.tool, 'angle');
  TABLE.take(s, 'eraser', W, H); const c = px(s.boat);
  TABLE.tap(s, { x: c.x + 80, y: c.y + 60 }, W, H); assert.equal(q.lines.length, 2);
  TABLE.tap(s, { x: c.x + 80, y: c.y + 4 }, W, H);
  assert.deepEqual(q.lines.map((l) => l.a), [0]);
});

test('Zirkel misst Meter', () => {
  const s = table(), goal = { x: 5900, y: 6900 }; TABLE.take(s, 'span', W, H);
  TABLE.tap(s, px(goal), W, H);
  close(TABLE.reading().value, 900, 10);
});

test('Meldezettel nennt Peilungen, die Linien bleiben beim Speichern erhalten', () => {
  const s = table(); I18N.lang = 'de';
  s.time = 200; s.heard = [{ a: 20, t: 70, x: 1, y: 1, fast: false }, { a: 300, t: 190, x: 2, y: 2, fast: true }];
  assert.deepEqual(TABLE.notes(s), ['Horch 300°, schnell, vor 0 min', 'Horch 020°, vor 2 min']);
  assert.equal(TABLE.sheetOf(s).fixes.hydro.x, 2);
  TABLE.sheetOf(s).lines.push({ x: 1, y: 2, a: 3 });
  assert.deepEqual(SIM.upgrade(JSON.parse(JSON.stringify(s))).table.lines, [{ x: 1, y: 2, a: 3 }]);
  assert.equal(SIM.upgrade({ ...s, waypoint: { x: 1, y: 1 } }).waypoint, null);
});

test('Ein Kartenblatt aus älteren Spielständen ohne Sichtungen stört nicht', () => {
  const s = table(); s.table = { lines: [], crosses: [], fixes: {} };
  assert.doesNotThrow(() => TABLE.follow(s)); assert.deepEqual(TABLE.sheetOf(s).sights !== undefined, true);
});
