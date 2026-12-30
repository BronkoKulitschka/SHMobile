const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'optics', 'views']) require(`../app/${f}.js`);
const { SIM, OPTICS, VIEWS, ART, CRAFT } = globalThis;

const W = 360, H = 500;
function scene(d = 1200, id = 'tanker') {
  const s = SIM.newGame(), ship = s.ships.find((x) => x.id === id);
  s.boat.depth = 12; s.boat.scopeUp = true; Object.assign(ship, { x: s.boat.x + d, y: s.boat.y }); s.ships = [ship];
  s.contacts[id] = { seen: true, time: 0 }; VIEWS.scope.zoom = 4;
  return { s, ship };
}
const drawn = (s, ship, d) => (Math.max(...ART.SHIPS[SIM.defs[ship.id].kind].parts.map((q) => q[2] + q[3])) * VIEWS.focal(W)) / d;

test('Messlinie: liegt bei richtiger Entfernung auf der Mastspitze, wenn das Schiff bestimmt ist', () => {
  const { s, ship } = scene(); s.known = { tanker: 'tanker' }; SIM.setRange(s, 1200);
  assert.ok(Math.abs(OPTICS.rise(s, ship, VIEWS.focal(W)) - drawn(s, ship, 1200)) < 0.01);
  SIM.setRange(s, 1800); assert.ok(OPTICS.rise(s, ship, VIEWS.focal(W)) < drawn(s, ship, 1200), 'zu weit: Linie zu tief');
  s.known.tanker = 'frachter'; assert.equal(OPTICS.tall(s, ship), 30, 'falsch bestimmt, falsche Höhe');
});

test('Unbestimmte Schiffe misst man genau genug für einen Treffer', () => {
  for (const id of SIM.BOOK) {
    const s = SIM.newGame(); s.known = {};
    const real = Math.max(...ART.SHIPS[SIM.defs[id].kind].parts.map((q) => q[2] + q[3])), read = OPTICS.tall(s, { id });
    assert.ok(Math.abs(read / real - 1) < 0.115, `${id}: ${read / real}`);
  }
});

test('Messlinien nur am Schiff im Bild und nicht mit bloßem Auge', () => {
  const { s, ship } = scene();
  assert.equal(OPTICS.target(s, 90), ship); VIEWS.scope.zoom = 8; assert.equal(OPTICS.target(s, 90 + 4.9), null, 'außerhalb des Bildes');
  s.contacts = {}; assert.equal(OPTICS.target(s, 90), null, 'nicht entdeckt'); s.contacts.tanker = { seen: true };
  s.boat.depth = 0; VIEWS.scope.zoom = 1; assert.equal(OPTICS.target(s, 90), null); VIEWS.scope.zoom = 7; assert.equal(OPTICS.target(s, 90), ship);
});

test('Beim Drehen bleibt das Schiff dasselbe, Tippen auf den Zeiger verstellt nichts', () => {
  const { s, ship } = scene(), d = OPTICS.drumAt(H), mid = { x: d.x + 20, y: d.y + d.h / 2 };
  assert.ok(OPTICS.down(s, mid, H, 90)); assert.equal(OPTICS.target(s, 200), ship); OPTICS.up(); assert.equal(OPTICS.target(s, 200), null);
  SIM.setRange(s, 1000); OPTICS.tap(s, mid, H); assert.equal(s.setRange, 1000);
  OPTICS.tap(s, { x: mid.x, y: d.y + 10 }, H); assert.equal(s.setRange, 1050); OPTICS.tap(s, { x: mid.x, y: d.y + d.h - 10 }, H); assert.equal(s.setRange, 1000);
});

test('Keine Trommel in Übungen ohne Messen und im schnellen Arcade-Stil', () => {
  for (const [id, want] of [['scope', false], ['shoot', true], ['identify', true]]) assert.equal(OPTICS.hasDrum(SIM.newDrill(id)), want, id);
  const { s } = scene(); s.arcade = { style: 'fast' }; assert.equal(OPTICS.hasDrum(s), false);
});
