// Erzeugt app/coasts.js: echte Küstenlinien für die Seegebiete in app/regions.js.
// Quelle: Natural Earth 1:10 Mio., gemeinfrei (https://www.naturalearthdata.com/about/terms-of-use/).
// Nur nötig, wenn ein Seegebiet dazukommt oder sein Ausschnitt sich ändert. Vorher zwei Archive laden und entpacken:
//   https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip
//   https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_minor_islands.zip
// Aufruf: node tools/make-coasts.js ne_10m_land.shp ne_10m_minor_islands.shp
const fs = require('node:fs'), path = require('node:path');

// Mitte (Länge, Breite) und Kantenlänge in Kilometern. Jeder Ausschnitt schrumpft im Spiel auf 10 × 10 km.
const AREAS = {
  kattegat: [11.2, 57.2, 170], belt: [10.75, 54.7, 130], aland: [20.1, 60.15, 110], kykladen: [25.2, 37.0, 170],
  gibraltar: [-5.5, 35.95, 100], faeroeer: [-6.9, 61.93, 120], orkney: [-3.0, 58.98, 90], lofoten: [14.0, 68.1, 190],
  dover: [1.5, 51.0, 110], messina: [15.45, 38.25, 120], nordkanal: [-5.7, 55.2, 130], bonifacio: [9.3, 41.32, 90],
};
const SIZE = 10000, EDGE = 700, FINE = 5, SMALLEST = 12000; // Überstand am Rand, Genauigkeit in m, kleinste Insel in m²

function* rings(file) {
  const d = fs.readFileSync(file);
  for (let o = 100; o < d.length;) {
    const size = d.readInt32BE(o + 4) * 2, r = o + 8; o = r + size;
    if (d.readInt32LE(r) !== 5) continue;
    const parts = d.readInt32LE(r + 36), points = d.readInt32LE(r + 40), from = r + 44 + parts * 4;
    for (let i = 0; i < parts; i++) {
      const a = d.readInt32LE(r + 44 + i * 4), b = i + 1 < parts ? d.readInt32LE(r + 48 + i * 4) : points, ring = [];
      for (let j = a; j < b - 1; j++) ring.push([d.readDoubleLE(from + j * 16), d.readDoubleLE(from + j * 16 + 8)]); // letzter Punkt = erster
      yield ring;
    }
  }
}
// Schneidet eine Fläche am Rand des Ausschnitts ab
function clip(ring) {
  for (const [axis, limit, sign] of [[0, -EDGE, 1], [0, SIZE + EDGE, -1], [1, -EDGE, 1], [1, SIZE + EDGE, -1]]) {
    const inside = (p) => (p[axis] - limit) * sign >= 0, out = [];
    ring.forEach((p, i) => {
      const q = ring[(i + ring.length - 1) % ring.length];
      if (inside(p) !== inside(q)) { const t = (limit - q[axis]) / (p[axis] - q[axis]); out.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]); }
      if (inside(p)) out.push(p);
    });
    ring = out;
    if (!ring.length) break;
  }
  return ring;
}
// Lässt Punkte weg, die weniger als FINE neben der Linie liegen (Douglas-Peucker)
function simplify(line) {
  if (line.length < 3) return line;
  const a = line[0], b = line[line.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const p = line[i], d = long ? Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / long : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) { far = d; at = i; }
  }
  return far <= FINE ? [a, b] : [...simplify(line.slice(0, at + 1)).slice(0, -1), ...simplify(line.slice(at))];
}
const area = (ring) => Math.abs(ring.reduce((n, p, i) => { const q = ring[(i + 1) % ring.length]; return n + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

const all = process.argv.slice(2).flatMap((f) => [...rings(f)]);
if (!all.length) throw new Error('Aufruf: node tools/make-coasts.js ne_10m_land.shp ne_10m_minor_islands.shp');
const lines = Object.entries(AREAS).map(([id, [lon, lat, km]]) => {
  const k = SIZE / km, north = 111.2 * k, east = north * Math.cos((lat * Math.PI) / 180), list = [];
  for (const ring of all) {
    const cut = clip(ring.map(([x, y]) => [SIZE / 2 + (x - lon) * east, SIZE / 2 - (y - lat) * north]));
    if (cut.length < 3 || area(cut) < SMALLEST) continue;
    const half = cut.length >> 1, slim = [...simplify(cut.slice(0, half + 1)).slice(0, -1), ...simplify([...cut.slice(half), cut[0]]).slice(0, -1)];
    let x = 0, y = 0; const flat = [];
    for (const p of slim) { const nx = Math.round(p[0]), ny = Math.round(p[1]); if (nx === x && ny === y) continue; flat.push(nx - x, ny - y); x = nx; y = ny; }
    if (flat.length >= 6) list.push(flat);
  }
  return `    ${id}: ${JSON.stringify(list)},`;
});
fs.writeFileSync(path.join(__dirname, '../app/coasts.js'), `// Erzeugt von tools/make-coasts.js, nicht von Hand ändern. Küsten aus Natural Earth 1:10 Mio. (gemeinfrei).
// Je Seegebiet eine Liste von Landflächen: erster Punkt [x, y] in Metern, danach immer der Schritt zum nächsten Punkt.
(function (root) {
  root.COASTS = {
${lines.join('\n')}
  };
  if (typeof module !== 'undefined') module.exports = root.COASTS;
})(globalThis);
`);
