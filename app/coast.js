// Echte Küsten: macht aus den Umrissen in coasts.js ein Raster mit dem Abstand zum Ufer.
// field(id)(x, y) liefert Meter bis zur Küste, negativ = Land. sim.js rechnet daraus die Wassertiefe.
(function (root) {
  const COASTS = root.COASTS || require('./coasts.js');
  const SIZE = 10000, CELL = 25, N = SIZE / CELL + 1;
  const has = (id) => typeof id === 'string' && Object.hasOwn(COASTS, id);
  const outlines = new Map(), fields = new Map();

  // Umrisse als Listen von Punkten [x, y]
  function outline(id) {
    if (!outlines.has(id)) outlines.set(id, COASTS[id].map((flat) => {
      const ring = []; let x = 0, y = 0;
      for (let i = 0; i < flat.length; i += 2) ring.push([x += flat[i], y += flat[i + 1]]);
      return ring;
    }));
    return outlines.get(id);
  }

  function build(id) {
    const segments = []; // Küstenstücke: Anfang x, y und Richtung dx, dy
    for (const ring of outline(id)) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; segments.push([a[0], a[1], b[0] - a[0], b[1] - a[1]]); });
    const near = new Int32Array(N * N).fill(-1), dist = new Float32Array(N * N).fill(1e9);
    const offer = (i, s) => {
      const [ax, ay, dx, dy] = segments[s], px = (i % N) * CELL - ax, py = Math.floor(i / N) * CELL - ay;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - dx * t, py - dy * t);
      if (d < dist[i]) { dist[i] = d; near[i] = s; }
    };
    // Jedes Küstenstück trägt sich in die Punkte ringsum ein. Von dort reichen die Nachbarn es weiter,
    // einmal nach rechts unten und einmal zurück.
    const node = (v) => Math.max(0, Math.min(N - 1, Math.round(v / CELL)));
    segments.forEach(([ax, ay, dx, dy], s) => {
      const steps = Math.ceil(Math.hypot(dx, dy) / CELL) || 1;
      for (let k = 0; k <= steps; k++) {
        const cx = node(ax + (dx * k) / steps), cy = node(ay + (dy * k) / steps);
        for (let y = Math.max(0, cy - 1); y <= Math.min(N - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(N - 1, cx + 1); x++) if (near[y * N + x] !== s) offer(y * N + x, s);
      }
    });
    const pull = (i, x, y, ox, oy) => { const u = x + ox, v = y + oy; if (u >= 0 && v >= 0 && u < N && v < N) { const s = near[v * N + u]; if (s >= 0 && s !== near[i]) offer(i, s); } };
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) { const i = y * N + x; pull(i, x, y, -1, 0); pull(i, x, y, 0, -1); pull(i, x, y, -1, -1); pull(i, x, y, 1, -1); }
        for (let x = N - 1; x >= 0; x--) pull(y * N + x, x, y, 1, 0);
      }
      for (let y = N - 1; y >= 0; y--) {
        for (let x = N - 1; x >= 0; x--) { const i = y * N + x; pull(i, x, y, 1, 0); pull(i, x, y, 0, 1); pull(i, x, y, 1, 1); pull(i, x, y, -1, 1); }
        for (let x = 0; x < N; x++) pull(y * N + x, x, y, -1, 0);
      }
    }
    // Land bekommt ein Minus: Zeile für Zeile zählen, wie oft die Küste gekreuzt wird
    for (let y = 0; y < N; y++) {
      const py = y * CELL + 0.01, cuts = [];
      for (const [ax, ay, dx, dy] of segments) if ((ay > py) !== (ay + dy > py)) cuts.push(ax + ((py - ay) / dy) * dx);
      cuts.sort((a, b) => a - b);
      for (let x = 0, k = 0; x < N; x++) { while (k < cuts.length && cuts[k] <= x * CELL) k++; if (k & 1) dist[y * N + x] *= -1; }
    }
    return (x, y) => {
      const u = Math.max(0, Math.min(N - 1.001, x / CELL)), v = Math.max(0, Math.min(N - 1.001, y / CELL)), i = Math.floor(u), j = Math.floor(v), a = u - i, o = j * N + i;
      const top = dist[o] + (dist[o + 1] - dist[o]) * a, low = dist[o + N] + (dist[o + N + 1] - dist[o + N]) * a;
      return top + (low - top) * (v - j);
    };
  }
  function field(id) { if (!fields.has(id)) fields.set(id, build(id)); return fields.get(id); }

  root.COAST = { has, outline, field, ids: Object.keys(COASTS) };
  if (typeof module !== 'undefined') module.exports = root.COAST;
})(globalThis);
