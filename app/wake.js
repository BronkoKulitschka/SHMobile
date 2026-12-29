// Kielwasser des eigenen Boots: Es liegt dort im Wasser, wo das Heck wirklich war, folgt also jeder Kurve,
// und zerfällt nach kurzer Zeit. record merkt sich die Spur, draw zeichnet sie von der Brücke aus. Längen in Metern.
(function (root) {
  const RAD = Math.PI / 180;
  const LIFE = 20, REACH = 75; // So viele Sekunden und Meter hält sich der Schaum höchstens
  const STERN = 14, STEP = 2.5; // Abstand vom Auge zum Heck, Abstand der Stützpunkte
  const EYE = 5, NEAR = 3; // Augenhöhe wie in views.js. Näher am Auge verdeckt das Deck das Wasser
  const LEVELS = 5; // Helligkeitsstufen des Bands
  const trail = { points: [], time: -1, n: 0 }; // points: ältester zuerst, power: Schaum beim Entstehen, 0 bis 1

  const sternOf = (b) => ({ x: b.x - Math.sin(b.heading * RAD) * STERN, y: b.y + Math.cos(b.heading * RAD) * STERN });
  const powerOf = (s) => (s.boat.speed > 0.4 && SIM.isSurfaced(s) ? Math.min(1, s.boat.speed / 8) : 0);
  function record(s) {
    if (!s?.boat) return;
    const p = sternOf(s.boat), list = trail.points, last = list[list.length - 1];
    if (s.time < trail.time || (last && Math.hypot(p.x - last.x, p.y - last.y) > 60)) list.length = 0; // andere Fahrt oder versetzt
    trail.time = s.time;
    while (list.length && s.time - list[0].t > LIFE) list.shift();
    const end = list[list.length - 1];
    if (!end || Math.hypot(p.x - end.x, p.y - end.y) >= STEP) list.push({ ...p, t: s.time, power: powerOf(s), n: trail.n++ });
  }
  // Die Spur vom Heck nach hinten: Mitte, Richtung quer (nx, ny), halbe Breite und Rest an Schaum (fade, 1 bis 0)
  function strip(s) {
    const list = trail.points, out = [];
    if (s.time < trail.time) return out;
    let last = { ...sternOf(s.boat), t: s.time, power: powerOf(s), n: trail.n }, far = 0, nx = Math.cos(s.boat.heading * RAD), ny = Math.sin(s.boat.heading * RAD);
    const add = (p) => out.push({ x: p.x, y: p.y, n: p.n, nx, ny, half: 0.5 + 1.5 * Math.min(1, far / 22) + far * 0.012, power: p.power, fade: Math.max(0, 1 - Math.max(far / REACH, (s.time - p.t) / LIFE)) });
    add(last);
    for (let i = list.length - 1; i >= 0 && far < REACH; i--) {
      const p = list[i], d = Math.hypot(p.x - last.x, p.y - last.y); if (d < 0.05) continue;
      far += d; nx = (last.y - p.y) / -d; ny = (last.x - p.x) / d; add(p); last = p;
    }
    return out;
  }

  let cover = new Uint8Array(0);
  // bearing: Blickrichtung, f: Brennweite, middle: Bildmitte, bottom: unterster Bildpunkt
  function draw(g, s, { W, bottom, horizon, middle, f, bearing }) {
    const list = strip(s); if (list.length < 2) return;
    const { C, rect, hash } = ART, sin = Math.sin(bearing * RAD), cos = Math.cos(bearing * RAD), b = s.boat, high = bottom - horizon;
    const see = (x, y) => { const dx = x - b.x, dy = y - b.y, z = dx * sin - dy * cos; return z < NEAR ? null : { x: middle + (dx * cos + dy * sin) / z * f, y: EYE * f / z, z }; };
    if (cover.length < W * high) cover = new Uint8Array(W * high);
    // Band: Jedes Stück der Spur füllt ein Viereck. Wo sich die Spur selbst kreuzt, zählt der frischere Schaum
    const sides = list.map((p) => [see(p.x - p.nx * p.half, p.y - p.ny * p.half), see(p.x + p.nx * p.half, p.y + p.ny * p.half)]);
    let y0 = high, y1 = -1;
    for (let i = 1; i < list.length; i++) {
      const p = list[i], quad = [sides[i - 1][0], sides[i - 1][1], sides[i][1], sides[i][0]], level = Math.ceil(p.fade * Math.min(1, p.power * 1.5) * LEVELS);
      if (!level || quad.includes(null)) continue;
      const top = Math.max(1, Math.floor(Math.min(...quad.map((q) => q.y)))), low = Math.min(high - 1, Math.floor(Math.max(...quad.map((q) => q.y))));
      for (let y = top; y <= low; y++) {
        let from = Infinity, to = -Infinity;
        for (let k = 0; k < 4; k++) {
          const u = quad[k], v = quad[(k + 1) % 4]; if (Math.max(u.y, v.y) < y || Math.min(u.y, v.y) > y + 1) continue;
          for (const edge of [y, y + 1]) { const at = u.y === v.y ? 0 : Math.max(0, Math.min(1, (edge - u.y) / (v.y - u.y))), x = u.x + (v.x - u.x) * at; from = Math.min(from, x); to = Math.max(to, x); }
        }
        from = Math.max(0, Math.round(from)); to = Math.min(W, Math.max(from + 1, Math.round(to)));
        for (let x = from, o = y * W; x < to; x++) if (cover[o + x] < level) cover[o + x] = level;
        if (from < to) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
    }
    for (let y = y0; y <= y1; y++) for (let x = 0, from = 0, o = y * W; x < W; x++) if (x + 1 === W || cover[o + x + 1] !== cover[o + from]) {
      const level = cover[o + from]; if (level) { g.globalAlpha = 0.34 * level / LEVELS; rect(g, from, horizon + y, x + 1 - from, 1, '#8fc0b2'); }
      from = x + 1;
    }
    g.globalAlpha = 1;
    if (y1 >= y0) cover.fill(0, y0 * W, (y1 + 1) * W);
    // Schaumflocken schwimmen fest im Wasser und lösen sich eine nach der anderen auf. In der Ferne genügen wenige
    for (let i = list.length - 1; i > 0; i--) {
      const p = list[i], q = list[i - 1], left = p.fade * (0.35 + 0.65 * p.power); if (!p.power) continue;
      const at = see(p.x, p.y); if (!at) continue;
      const px = f / at.z, count = Math.min(26, 4 + px * 0.8);
      for (let k = 0; k < count; k++) {
        const id = p.n * 31 + k * 7, rim = k % 3 === 0; if (hash(id) > left * (rim ? 1.1 : 0.7)) continue;
        const u = rim ? (k % 2 ? 1 : -1) * (0.92 + 0.12 * hash(id + 3)) : (hash(id + 3) * 2 - 1) * 0.85, v = hash(id + 5);
        const o = see(p.x + (q.x - p.x) * v + p.nx * p.half * u, p.y + (q.y - p.y) * v + p.ny * p.half * u); if (!o || o.y < 1 || o.y >= high) continue;
        const w = Math.max(1, (rim ? 0.3 : 0.2 + 0.6 * hash(id + 9)) * px);
        rect(g, o.x - w / 2, horizon + o.y, w, Math.max(1, Math.min(4, px * 0.09)), hash(id + 11) < 0.2 ? C.bone : C.foam);
      }
    }
  }
  root.WAKE = { LIFE, REACH, record, strip, draw };
  if (typeof module !== 'undefined') module.exports = root.WAKE;
})(globalThis);
