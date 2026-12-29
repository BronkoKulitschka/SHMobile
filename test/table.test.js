const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'shipbook', 'table', 'optics', 'views']) require(`../app/${f}.js`);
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

test('Lineal rastet bei jedem vollen Grad ein und dreht langsam feiner', () => {
  const s = table(); TABLE.take(s, 'angle', W, H); TABLE.hand.angle.a = 90;
  const c = px(s.boat), at = (a) => ({ x: c.x + Math.sin(a * Math.PI / 180) * 100, y: c.y - Math.cos(a * Math.PI / 180) * 100 });
  // Zittern um ein halbes Grad bewegt nichts
  assert.ok(TABLE.down(s, at(90), W, H, 0));
  for (let i = 1; i < 40; i++) { TABLE.move(s, at(90 + (i % 2 ? 0.5 : -0.5)), W, H, i * 16); assert.equal(TABLE.reading().value, 90); }
  TABLE.up();
  // Langsam: 10 Grad in einer Sekunde ergeben drei Rasten, jede einzeln
  const seen = new Set([90]); TABLE.down(s, at(90), W, H, 0);
  for (let i = 1; i <= 60; i++) { TABLE.move(s, at(90 + i / 6), W, H, i * 1000 / 60); seen.add(TABLE.reading().value); }
  TABLE.up(); assert.deepEqual([...seen], [90, 91, 92, 93]);
  // Schnell: folgt dem Finger, auch über Nord hinweg
  TABLE.hand.angle.a = 350; TABLE.down(s, at(350), W, H, 0);
  for (let i = 1; i <= 10; i++) { TABLE.move(s, at(350 + i * 4), W, H, i * 16); assert.ok(Number.isInteger(TABLE.reading().value) && TABLE.reading().value < 360); }
  TABLE.up(); close(TABLE.reading().value, 30, 1);
  // Auch Tippen trifft ein volles Grad
  TABLE.tap(s, at(123.4), W, H); assert.equal(TABLE.reading().value, 123);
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

test('Zirkel öffnet nur bis zum Anschlag, seine Schenkel bleiben gleich lang', () => {
  const s = table(), at = (dx) => ({ x: px(s.boat).x + dx, y: px(s.boat).y }), width = () => Math.hypot(...['x', 'y'].map((c) => px(TABLE.hand.span[1])[c] - px(TABLE.hand.span[0])[c]));
  const legs = () => { const [a, b] = TABLE.hand.span.map(px), h = TABLE.hinge(a, b); return [a, b].map((p) => Math.hypot(p.x - h.x, p.y - h.y)); };
  TABLE.take(s, 'span', W, H); let grip = px(TABLE.hand.span[1]).x - px(s.boat).x; const hints = [], long = legs()[0];
  assert.ok(TABLE.down(s, at(grip), W, H));
  for (let d = Math.abs(grip); d < 400; d += 10) { hints.push(TABLE.move(s, at(Math.sign(grip) * d), W, H)); for (const l of legs()) close(l, long, 0.01, 'Schenkel'); }
  TABLE.up(); close(width(), 200, 0.01, 'Anschlag');
  assert.equal(hints.filter(Boolean).join(), 'spanFull', 'der Hinweis kommt je Griff einmal');
  // Heranzoomen vergrößert ihn als Ganzes, das Maß bleibt
  const metres = TABLE.reading().value; VIEWS.map.zoom = 2; const [a, b] = TABLE.hand.span.map(px), h = TABLE.hinge(a, b);
  close(legs()[0] / long, h.size, 0.01); assert.ok(h.size > 2); assert.equal(TABLE.reading().value, metres);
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

test('Zirkel gleitet an der Bleistiftlinie entlang, der Stift setzt ein Kreuz mit Uhrzeit an die Spitze', () => {
  const s = table(), q = TABLE.sheetOf(s); s.time = 100; TABLE.take(s, 'angle', W, H); TABLE.hand.angle.a = 45; TABLE.take(s, 'pencil', W, H); TABLE.take(s, 'span', W, H);
  const at = (r) => ({ x: s.boat.x + Math.SQRT1_2 * r, y: s.boat.y - Math.SQRT1_2 * r }), p = px(at(1010));
  TABLE.tap(s, { x: p.x + 3, y: p.y }, W, H);
  close((TABLE.reading().value + 25) % 50, 25, 0.01, 'Raste'); close(TABLE.reading().value, 1000, 60); close(SIM.bearing(s.boat, TABLE.hand.span[1]), 45, 0.01, 'auf der Linie');
  assert.equal(TABLE.take(s, 'pencil', W, H), 'spanMarked'); assert.equal(TABLE.hand.tool, 'span');
  assert.deepEqual(q.crosses, [{ ...TABLE.hand.span[1], t: 100 }]);
});

test('Zettel: Eine gesehene Peilung nennt keine Entfernung, eine Messung schon', () => {
  const s = table(); I18N.lang = 'de'; s.time = 500; s.ships = [{ id: 'tanker', x: 5000, y: 5900, heading: 90 }]; s.contacts = { tanker: { seen: true, time: 500 } }; s.tags = { tanker: 2 };
  assert.deepEqual(TABLE.notes(s), ['K2 000°, vor 0 min']);
  SIM.noteRange(s, 'tanker', 1043); assert.deepEqual(TABLE.notes(s), ['K2 000°, 1.040 m, vor 0 min']);
  s.known = { tanker: 'grosstanker' }; assert.deepEqual(TABLE.notes(s), ['Großtanker 000°, 1.040 m, vor 0 min'], 'so, wie der Spieler es eingetragen hat');
  assert.deepEqual(TABLE.sheetOf(s).fixes.range, { x: 5000, y: 6900, t: 500 });
});


test('Zirkel: Die Lupe zeigt die geführte Spitze und liegt nie unter dem Finger', () => {
  const s = table(), top = 56; Object.assign(VIEWS.map, { x: 5000, y: 5000, zoom: 0 }); s.boat.x = s.boat.y = 5000;
  TABLE.take(s, 'span', W, H); assert.equal(TABLE.aim(), null); assert.equal(TABLE.zoomAt(W, H, top), null);
  for (const i of [0, 1]) {
    TABLE.hand.span = [{ x: 5000, y: 5000 }, { x: 6500, y: 5000 }];
    assert.ok(TABLE.down(s, px(TABLE.hand.span[i]), W, H)); assert.equal(TABLE.aim().i, i);
    for (let x = 20; x < W; x += 20) for (let y = 20; y < H; y += 20) {
      TABLE.move(s, { x, y }, W, H); const q = TABLE.zoomAt(W, H, top);
      assert.ok(Math.hypot(q.x - x, q.y - y) > 44, `Finger ${x}/${y}`); assert.ok(q.x >= 44 && q.x <= W - 44 && q.y >= 44 && q.y <= H - 44, `Rand ${x}/${y}`);
    }
    TABLE.up(); assert.equal(TABLE.aim(), null);
  }
});

test('Zirkel: Am Schenkel gezogen folgt die Spitze ohne Sprung, an jeder Bleistiftlinie rastet sie ein', () => {
  const s = table(), q = TABLE.sheetOf(s); TABLE.take(s, 'span', W, H);
  const [a, b] = TABLE.hand.span.map(px), top = TABLE.hinge(a, b), grip = { x: b.x * 0.55 + top.x * 0.45, y: b.y * 0.55 + top.y * 0.45 }, i = 1;
  assert.ok(TABLE.down(s, grip, W, H)); assert.equal(TABLE.aim().i, i); TABLE.move(s, grip, W, H);
  close(px(TABLE.hand.span[1]).x, b.x, 0.01); close(px(TABLE.hand.span[1]).y, b.y, 0.01); assert.equal(TABLE.aim().on, null);
  // Eine Linie, die nicht durch die andere Spitze geht
  const line = VIEWS.unproject(b.x, b.y + 30, W, H); q.lines.push({ x: line.x - 1000, y: line.y, a: 90 });
  TABLE.move(s, { x: grip.x, y: grip.y + 26 }, W, H); close(TABLE.hand.span[1].y, line.y, 0.01); assert.equal(TABLE.aim().on, 'line');
  TABLE.move(s, { x: grip.x, y: grip.y + 10 }, W, H); assert.equal(TABLE.aim().on, null); TABLE.up();
});
