// Abkürzungen fürs Tempo dürfen am Ergebnis nichts ändern
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['world', 'sim', 'relief', 'art', 'i18n', 'bridge']) require(`../app/${f}.js`);
const { ART, RELIEF, I18N, BRIDGE } = globalThis;

test('Flache Stellen: Der fertige Plan stimmt mit der Suche je Bildpunkt überein', () => {
  const w = 70, h = 50, marks = [[5, 6, 30, 20], [12, 10, -6, -5], [40, 25, 11, 0], [42, 27, -4, 0], [-8, 40, 20, 30], [66, 2, 9, 0], [30, 20, 1, 0]];
  const plan = RELIEF.planOf(marks, w, h);
  // Dieselbe Regel wie isFlat im Shader von relief.js: Die letzte passende Stelle gilt
  const flat = (x, y) => { for (const [a, b, p, q] of [...marks].reverse()) { const dx = x - a, dy = y - b, r = Math.abs(p); if (q === 0 ? dx * dx + dy * dy <= r * r + r : dx >= 0 && dy >= 0 && dx < r && dy < Math.abs(q)) return p > 0; } return false; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(plan[y * w + x] === 255, flat(x, y), `${x}/${y}`);
});

test('Farbstich: gemerkte Farben sind die gemischten, auch verschachtelt und nach dem Wechsel', () => {
  const seen = [], g = { set fillStyle(c) { seen.push(c); }, fillRect() {} }, draw = (c) => ART.rect(g, 0, 0, 1, 1, c), steps = [['#141f3d', 0.5], ['#e59d86', 0.25]];
  const want = ART.mix(ART.mix('#a5382b', '#141f3d', 0.5), '#e59d86', 0.25);
  for (let i = 0; i < 2; i++) ART.tinted(steps, () => { draw('#a5382b'); ART.tinted([['#000000', 0.5]], () => draw('#a5382b')); draw('#a5382b'); draw(ART.C.lamp); });
  draw('#a5382b');
  const round = [want, ART.mix('#a5382b', '#000000', 0.5), want, ART.C.lamp];
  assert.deepEqual(seen, [...round, ...round, '#a5382b']);
});

test('Winzige Schrift: Striche am Stück ergeben dieselben Zeichen', () => {
  const grid = new Set(), g = { fillRect(x, y, w, h) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { assert.ok(!grid.has(`${x + i}/${y + j}`), 'kein Bildpunkt doppelt'); grid.add(`${x + i}/${y + j}`); } } };
  ART.text(g, 'E1', 3, 0, '#000000');
  const rows = [0, 1, 2, 3, 4].map((y) => Array.from({ length: 7 }, (_, x) => (grid.has(`${x}/${y}`) ? '#' : '.')).join(''));
  assert.deepEqual(rows, ['###..#.', '#...##.', '##...#.', '#....#.', '###.###']);
});

test('Zahlen folgen der Sprache', () => {
  const before = I18N.lang;
  for (const [lang, a, b] of [['de', '1.800', '3,5'], ['en', '1,800', '3.5'], ['de', '1.800', '3,5']]) { I18N.lang = lang; assert.equal(I18N.number(1800), a); assert.equal(I18N.number(3.49, 1), b); }
  I18N.lang = before;
});

test('Brücke: Unter der tiefsten Zeile ist der Turm in jeder Richtung dicht', () => {
  for (const H of [180, 260, 420, 570, 900]) for (const off of [5, 21]) for (let rel = -180; rel <= 180; rel += 3) for (let q = -off; q <= off; q++) assert.ok(BRIDGE.rim(H, rel, q) <= BRIDGE.lowest(H, off));
});
