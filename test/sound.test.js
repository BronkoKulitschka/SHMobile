const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const SIM = require('../app/sim.js');
const I18N = require('../app/i18n.js');
const SCAPE = require('../app/soundscape.js');
require('../app/sound.js'); // läuft auch ohne Browser, spielt dann nur nichts

const code = fs.readFileSync(path.join(__dirname, '../app/sound.js'), 'utf8');
const sounds = new Set([...code.matchAll(/^ {6}(\w+): \['(?:out|in|ui)', [\d.]+/gm)].map((m) => m[1]));
const loops = new Set([...code.matchAll(/^ {4}(\w+): \(r\) =>/gm)].map((m) => m[1]));
const names = (list) => list.map(([n]) => n);
// Vergleicht den Spielstand vor und nach einer Änderung
function after(change, start) {
  const game = SIM.newGame(); start?.(game);
  const a = SCAPE.snapshot(game); change(game);
  return SCAPE.cues(a, SCAPE.snapshot(game), { station: 'control' });
}

test('Ohne Browser bleibt der Ton still und wirft keinen Fehler', () => {
  globalThis.SOUND.follow(SIM.newGame(), {}); globalThis.SOUND.follow(null, {}); globalThis.SOUND.news('evHit', 'tanker');
});

test('Jeder genannte Klang ist vorhanden', () => {
  assert.ok(sounds.size > 40 && loops.size > 7);
  for (const n of Object.values(SCAPE.NEWS)) assert.ok(sounds.has(n), n);
  const scape = fs.readFileSync(path.join(__dirname, '../app/soundscape.js'), 'utf8');
  for (const [, n] of [...scape.matchAll(/add\('(\w+)'/g), ...scape.matchAll(/\{ name: '(\w+)'/g)]) assert.ok(sounds.has(n), n);
  for (const c of Object.values(SCAPE.CRAFT)) for (const n of [c.engine, c.screw]) assert.ok(!n || loops.has(n), n);
});

test('Jede Meldung aus dem Spiel, die einen Klang braucht, hat einen', () => {
  const still = ['evRecorded', 'evDrillRecorded', 'arcNoEcho'];
  const used = ['sim.js', 'arena.js'].flatMap((f) => [...fs.readFileSync(path.join(__dirname, '../app', f), 'utf8').matchAll(/'((?:ev|arc)[A-Z]\w+)'/g)].map((m) => m[1]));
  for (const k of used) if (k in I18N.TEXTS.de && !still.includes(k)) assert.ok(SCAPE.NEWS[k], k);
});

test('Befehle und Abschuss klingen genau einmal', () => {
  assert.deepEqual(after(() => {}), []);
  assert.deepEqual(names(after((g) => { g.boat.depthOrder = 1; })), ['klaxon', 'flood']);
  assert.deepEqual(names(after((g) => { g.boat.depthOrder = 2; }, (g) => { g.boat.depth = 12; g.boat.depthOrder = 1; })), ['flood']);
  assert.deepEqual(names(after((g) => { g.boat.throttle = 3; })), ['telegraph']);
  assert.deepEqual(names(after((g) => { SIM.fire(g, 0); })), ['launch']);
  assert.deepEqual(names(after((g) => { g.reload = 0; }, (g) => { g.bay = null; g.reload = 1; })), ['loaded']);
  assert.deepEqual(names(after((g) => { g.boat.scopeUp = true; })), ['hoist']);
  assert.deepEqual(names(after((g) => { g.recorded.tanker = 1; }, (g) => { g.recorded.tanker = 0.9; })), ['lock']);
});

test('Geschütz, Wasserbomben und Explosionen kommen aus dem Spielzustand', () => {
  const b = SIM.newGame().boat, at = { x: b.x + 300, y: b.y };
  assert.deepEqual(names(after((g) => { g.ammo--; g.shells = [{ ...at, heading: 0, run: 5 }]; })), ['gun']);
  assert.deepEqual(names(after((g) => { g.bombs--; g.charges = [{ ...at, t: 1 }]; }, (g) => { g.bombs = 3; })), ['splash']);
  assert.deepEqual(names(after((g) => { g.blasts.push({ ...at, t: 2, kind: 'depth' }); }, (g) => { g.blasts = [{ ...at, t: 1, kind: 'shell' }]; })), ['depthcharge']);
});

test('Ein neues Boot im Arcade-Modus löst keine Bootsgeräusche aus', () => {
  assert.deepEqual(after((g) => { g.arcade.down = 0; g.boat.depth = 0; g.boat.depthOrder = 0; g.ammo = 4; }, (g) => { g.arcade = { down: 1 }; g.boat.depth = 45; g.boat.depthOrder = 2; g.ammo = 1; }), []);
});

test('Motor: oben und am Schnorchel Diesel, tief elektrisch, je Typ anders', () => {
  const g = SIM.newGame(), engine = () => SCAPE.mix(g, { station: 'sea' }).engine;
  g.boat.throttle = 2;
  assert.equal(engine().loop, 'diesel');
  const slow = engine(); g.boat.speed = 8;
  assert.ok(engine().rate > slow.rate && engine().gain > slow.gain);
  for (const [type, loop] of [['speedboat', 'petrol'], ['corvette', 'steam'], ['trawler', 'bulb'], ['unbekannt', 'diesel']]) { g.boat.type = type; assert.equal(engine().loop, loop); }
  g.boat.type = 'small'; g.boat.depth = 12;
  assert.equal(engine().loop, 'diesel');
  g.boat.depth = 45;
  assert.equal(engine().loop, 'electric');
});

test('Bei „Stopp“ ist nirgends ein Motor zu hören, auch nicht beim Auslaufen', () => {
  for (const drive of ['diesel', 'electric']) for (const depth of [0, 12, 45]) for (const station of ['sea', 'look', 'control', 'radio', 'engine']) for (const speed of [0, 3]) {
    const g = SIM.newGame(); g.machine.drive = drive; Object.assign(g.boat, { depth, speed, throttle: 1 });
    assert.equal(SCAPE.mix(g, { station }).engine, null, `${drive} ${depth} m ${station}`);
    g.boat.throttle = 2; assert.ok(SCAPE.mix(g, { station }).engine);
  }
  // Das Raumgeräusch selbst enthält keine Motorschleife, sonst brummt es unabhängig von der Fahrt
  assert.ok(!/loop: '(electric|diesel|petrol|steam|bulb)'/.test(code));
});

test('Schrauben: Richtung stimmt, und nur bemerkte Schiffe sind zu hören', () => {
  const g = SIM.newGame(); g.boat.heading = 0; g.boat.depth = 12; g.arcade = { down: 0 };
  g.ships = [{ id: 'tanker', x: g.boat.x + 900, y: g.boat.y, heading: 0 }]; g.contacts = {};
  const screws = (where = { station: 'sea' }) => SCAPE.mix(g, where).screws;
  assert.equal(screws().length, 0);
  g.contacts.tanker = { seen: false, heard: true };
  assert.ok(screws()[0].pan > 0.8);
  assert.ok(Math.abs(screws({ station: 'look', bearing: 90 })[0].pan) < 0.01);
  assert.ok(screws({ station: 'look', bearing: 180 })[0].pan < -0.8);
  // Verborgene Entfernungen aus dem Arcade-Modus verrät auch die Lautstärke nicht
  g.ships[0].x = g.boat.x + 1e6; const a = screws()[0].gain; g.ships[0].x = g.boat.x + 9e5;
  assert.equal(screws()[0].gain, a);
});

test('Das suchende Wachboot horcht schneller, je näher es kommt', () => {
  const g = SIM.newGame(); g.boat.depth = 45; g.suspicion = 0.7;
  const every = (d) => { g.ships = [{ id: 'wachboot', x: g.boat.x + d, y: g.boat.y, heading: 0 }]; g.contacts = { wachboot: { heard: true } }; return SCAPE.mix(g, {}).ambient.find((a) => a.name === 'search')?.every; };
  assert.ok(every(300) < every(1500));
  g.suspicion = 0.1;
  assert.equal(every(300), undefined);
});

test('Suchflugzeug: das nächste ist zu hören, in der Tiefe keines', () => {
  const g = SIM.newGame(), plane = () => SCAPE.mix(g, { station: 'sea' }).plane;
  g.boat.heading = 0;
  assert.equal(plane(), null);
  g.planes = [{ id: 'a', x: g.boat.x - 1500, y: g.boat.y, heading: 0 }, { id: 'b', x: g.boat.x + 400, y: g.boat.y, heading: 0 }];
  assert.ok(plane().pan > 0.8);
  const loud = plane().gain; g.boat.depth = 12;
  assert.ok(plane().gain < loud / 2);
  g.boat.depth = 45;
  assert.equal(plane(), null);
});
