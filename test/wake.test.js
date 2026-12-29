const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'art', 'wake']) require(`../app/${f}.js`);
const { WAKE } = globalThis, RAD = Math.PI / 180;

// Fährt eine Strecke ohne Karte: turn in Grad je Sekunde
function sail(s, seconds, turn = 0) {
  for (let i = 0; i < seconds * 10; i++) {
    const b = s.boat; s.time += 0.1; b.heading = SIM.norm(b.heading + turn * 0.1);
    b.x += Math.sin(b.heading * RAD) * b.speed * 0.1; b.y -= Math.cos(b.heading * RAD) * b.speed * 0.1; WAKE.record(s);
  }
}
const start = (time, speed = 8) => ({ time, boat: { x: 5000, y: 5000, heading: 0, speed, depth: 0 } });
const length = (list) => list.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - list[i].x, p.y - list[i].y), 0);

test('Kielwasser: endet bei voller Fahrt nach kurzer Strecke und ist bei langsamer Fahrt noch kürzer', () => {
  const s = start(100); sail(s, 120);
  const fast = WAKE.strip(s); assert.ok(length(fast) <= WAKE.REACH + 5); assert.ok(length(fast) > WAKE.REACH * 0.8); assert.ok(fast.at(-1).fade < 0.05);
  const slow = start(50, 2); sail(slow, 120); assert.ok(length(WAKE.strip(slow)) < 45);
});

test('Kielwasser: liegt geradeaus hinter dem Boot und biegt sich in der Kurve mit', () => {
  const s = start(40); sail(s, 60);
  for (const p of WAKE.strip(s)) assert.ok(Math.abs(p.x - s.boat.x) < 0.01 && p.y > s.boat.y);
  sail(s, 15, 3); // 45 Grad nach Steuerbord
  const list = WAKE.strip(s), back = SIM.norm(s.boat.heading + 180), off = (p) => Math.abs(SIM.angleDiff(SIM.bearing(s.boat, p), back));
  assert.ok(off(list[0]) < 0.01, 'setzt genau am Heck an'); assert.ok(off(list.at(-1)) > 10, 'das Ende liegt noch auf dem alten Kurs');
  for (let i = 1; i < list.length; i++) assert.ok(off(list[i]) >= off(list[i - 1]) - 0.5, 'ohne Knick');
});

test('Kielwasser: löst sich nach dem Stoppen auf, getaucht entsteht keins, eine neue Fahrt beginnt ohne', () => {
  const s = start(30); sail(s, 60); s.boat.speed = 0; sail(s, WAKE.LIFE + 1);
  assert.ok(WAKE.strip(s).every((p) => !p.power || !p.fade));
  s.boat.speed = 4; s.boat.depth = 12; sail(s, 40); assert.ok(WAKE.strip(s).every((p) => !p.power));
  const next = start(1); WAKE.record(next); assert.ok(WAKE.strip(next).length <= 2);
});
