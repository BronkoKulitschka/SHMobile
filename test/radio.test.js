const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'missions', 'art', 'fleet', 'water', 'beams', 'swell', 'table', 'views', 'board', 'radio', 'soundscape']) require(`../app/${f}.js`);
const { WORLD, RADIO, SIM, SCAPE, MISSIONS, I18N } = globalThis;

function boat(range = 2000, id = 'tanker', angle = 90) {
  const s = SIM.newGame(); s.boat.depth = 12; s.boat.depthOrder = 1; s.boat.speed = 0;
  s.ships = [{ id, group: 0, x: s.boat.x + Math.sin(angle * Math.PI / 180) * range, y: s.boat.y - Math.cos(angle * Math.PI / 180) * range, heading: 0 }];
  RADIO.follow(s);
  return s;
}

test('Horchgerät: genau in der Peilung am lautesten, näher ist lauter', () => {
  const s = boat(), level = (a, q = s) => SIM.hydrophone(q, a)[0].level;
  for (const off of [3, 8, 20, 60]) assert.ok(level(90) > level(90 + off) && level(90 + off - 2) > level(90 + off), String(off));
  assert.ok(Math.abs(level(80) - level(100)) < 1e-9);
  assert.ok(level(90, boat(500)) > level(90, boat(2500)));
  assert.equal(SIM.hydrophone(boat(SIM.RANGE.listen + 50), 90).length, 0);
});

test('Horchgerät hört nicht durch Inseln und nicht über seine Reichweite hinaus', () => {
  const s = boat(), isle = WORLD.islands.find((i) => i.name === 'Langskär'), ship = s.ships[0];
  Object.assign(s.boat, { x: isle.x, y: isle.y + 1300 });
  const hears = (x, y) => { Object.assign(ship, { x, y }); return SIM.hydrophone(s, 0).length > 0; };
  assert.equal(hears(isle.x, isle.y - 1300), false);
  assert.equal(SIM.noteBearing(s, 0), null);
  assert.equal(hears(isle.x + 1300, isle.y + 1300), true);
  // Freies Wasser nach Norden, nur die Entfernung zählt
  Object.assign(s.boat, { x: 3600, y: 3700 });
  assert.equal(hears(3600, 3700 - SIM.RANGE.listen + 1000), true);
  s.boat.y = 4700;
  assert.equal(hears(3600, 4700 - SIM.RANGE.listen - 50), false);
});

test('Horchgerät hört nur getaucht und bei kleiner Fahrt', () => {
  const s = boat(); RADIO.hand.a = 90;
  assert.equal(RADIO.status(s), 'hydroSlow');
  s.boat.speed = 2.3; assert.equal(RADIO.status(s), 'hydroLoud'); assert.equal(SIM.noteBearing(s, 90), null);
  s.boat.speed = 0; s.boat.depth = 0; assert.equal(RADIO.status(s), 'hydroUp'); assert.equal(RADIO.glow(s, 1), 0);
});

test('Notiert wird, was am Rad steht, nicht die wahre Peilung', () => {
  const s = boat(2000, 'wachboot'); RADIO.hand.a = 94;
  const n = SIM.noteBearing(s, RADIO.hand.a);
  assert.equal(n.a, 94); assert.equal(n.fast, true); assert.equal(RADIO.status(s), 'hydroFast');
  assert.equal(SIM.noteBearing(s, 110), null); assert.equal(s.heard.length, 1);
  for (let i = 0; i < 10; i++) SIM.noteBearing(s, 90);
  assert.equal(s.heard.length, 6);
});

test('Handrad: Ziehen dreht ohne Sprung, Tippen auf die Skala stellt sie ein', () => {
  for (const [W, H] of [[360, 450], [360, 250], [470, 320]]) {
    const s = boat(), q = RADIO.layout(W, H); RADIO.hand.a = 40;
    assert.ok(q.x - q.r >= q.area.x && q.x + q.r <= W && q.y - q.r >= q.area.y && q.y + q.r <= H, `${W}x${H}`);
    const right = { x: q.x + q.r * 0.6, y: q.y }, low = { x: q.x, y: q.y + q.r * 0.6 };
    assert.ok(RADIO.down(s, right, W, H)); RADIO.move(s, right, W, H); assert.ok(Math.abs(RADIO.hand.a - 40) < 0.01);
    RADIO.move(s, low, W, H); RADIO.up(); assert.ok(Math.abs(RADIO.hand.a - 130) < 0.01);
    RADIO.tap(s, { x: q.x - q.r * 0.9, y: q.y }, W, H); assert.equal(RADIO.hand.a, 270);
    assert.equal(RADIO.down(s, { x: 2, y: 2 }, W, H), false);
  }
});

test('Funksprüche laufen erst im Funkraum ein und lassen sich blättern', () => {
  I18N.lang = 'de';
  const s = SIM.newGame('standard', MISSIONS.find('mail'));
  for (let i = 0; i < 20; i++) SIM.step(s, 0.25, null);
  s.radio.push({ kind: 'home', t: s.time, got: 0 });
  assert.ok(RADIO.unread(s));
  assert.ok(RADIO.receive(s, 0.5)); assert.match(RADIO.form(s), /^Funkspruch 1\/2.*\nBefehl der L.*_$/s);
  for (let i = 0; i < 40; i++) RADIO.receive(s, 0.5);
  assert.ok(!RADIO.unread(s)); assert.match(RADIO.form(s), /^Funkspruch 2\/2.*Kehrt nach/s);
  RADIO.leaf(s); assert.match(RADIO.form(s), /1\/2/); RADIO.leaf(s); assert.match(RADIO.form(s), /2\/2/);
});

test('Jeder Befehl nennt einen Sektor, aber keine Peilung', () => {
  for (const m of MISSIONS.MISSIONS) {
    const s = SIM.newGame('standard', m), text = RADIO.wording(s, { kind: 'orders' });
    assert.match(text, /Sektor [A-E][1-5]/, m.id); assert.doesNotMatch(text, /°|Peilung/, m.id);
  }
});

test('Kopfhörer: Laut ist nur, worauf das Horchgerät zeigt, und die Seite verrät die Drehrichtung', () => {
  const s = boat(1500), ear = (a) => SCAPE.mix(s, { station: 'radio', hydro: a }).screws[0];
  assert.ok(ear(90).gain > 2 * ear(105).gain);
  assert.equal(ear(200), undefined);
  assert.ok(ear(80).pan > 0 && ear(100).pan < 0 && Math.abs(ear(90).pan) < 0.01);
  s.boat.depth = 0; assert.equal(ear(90), undefined);
});
