// Pixelgrafik: Palette, Rasterung und Schiffsmodelle. Alles wird im Code gezeichnet.
(function (root) {
  const C = {
    ink: '#12262a', sea0: '#4f8a86', sea1: '#2f6a6c', sea2: '#1d4f55', sea3: '#143a42', sea4: '#0e2930', foam: '#cfe3d2',
    sky: ['#5d5f86', '#86708f', '#b98291', '#e59d86', '#f8c48c'], sun: '#fff0bf',
    red: '#a5382b', redDark: '#7f2b22', redLight: '#c9553f', bone: '#f3e8cf', boneDark: '#c3b795',
    hull: '#8ea79b', hullLight: '#b6c8b6', hullDark: '#5e7a74', lamp: '#ffd27a',
    paper: '#ecdcb4', paper1: '#dccb9f', paper2: '#cbb98d', land: '#97934f', land1: '#7d7a40', coast: '#4b4826',
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const layer = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  // Einfärbung für Dunst und Nacht: Innerhalb von tinted() mischt jede Zeichenfunktion ihre Farbe damit. Lampenlicht bleibt hell.
  // steps: [[Farbe, Anteil 0 bis 1], …]
  let tint = null;
  const GLOWS = new Set(['#ffd27a', '#fff0bf', '#ff7a5c', '#ff9a5c', '#fff8e2']);
  const tints = new Map(); // je Farbstich die schon gemischten Farben, sonst kostet jeder Strich einer Farbe neu Rechenzeit
  function hue(c) {
    if (!tint) return c;
    let to = tint.seen.get(c);
    if (to === undefined) tint.seen.set(c, to = c.length === 7 && !GLOWS.has(c) ? tint.reduce((a, [b, k]) => mix(a, b, k), c) : c);
    return to;
  }
  function tinted(steps, draw) {
    const before = tint, list = steps.map(([to, k]) => [to, Math.round(k * 20) / 20]).filter((q) => q[1] > 0);
    if (!list.length) tint = null;
    else {
      const id = list.join('/');
      if (!tints.has(id)) { if (tints.size > 60) tints.clear(); list.seen = new Map(); tints.set(id, list); }
      tint = tints.get(id);
    }
    try { draw(); } finally { tint = before; }
  }
  function rect(g, x, y, w, h, color) { g.fillStyle = tint ? hue(color) : color; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }

  const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  // Fester Zufallswert von 0 bis 1, damit Details bei jedem Bild am selben Platz bleiben
  const hash = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  // Hellt eine Farbe auf (0 bis 1) oder dunkelt sie ab (-1 bis 0)
  const shades = new Map();
  function shade(c, k) {
    const id = c + k;
    if (!shades.has(id)) shades.set(id, '#' + rgb(c).map((v, i) => Math.round(k > 0 ? v + ([255, 240, 200][i] - v) * k : v + ([14, 24, 38][i] - v) * -k).toString(16).padStart(2, '0')).join(''));
    return shades.get(id);
  }

  const mixes = new Map();
  function mix(a, b, k) {
    if (k <= 0 || a === b) return a;
    if (k >= 1) return b;
    const id = a + b + k.toFixed(3);
    if (!mixes.has(id)) { if (mixes.size > 3000) mixes.clear(); const q = rgb(b); mixes.set(id, '#' + rgb(a).map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')); }
    return mixes.get(id);
  }

  // Senkrechter Verlauf mit geordnetem Dithering
  function gradient(g, y0, h, colors) {
    const w = g.canvas.width, list = colors.map(rgb);
    if (h < 1) return;
    const img = g.createImageData(w, h);
    for (let y = 0, o = 0; y < h; y++) {
      const v = (y / h) * (list.length - 1), i = Math.floor(v), f = v - i;
      for (let x = 0; x < w; x++, o += 4) {
        const c = list[Math.min(list.length - 1, i + (f * 16 > BAYER[(y % 4) * 4 + (x % 4)] + 0.5 ? 1 : 0))];
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, y0);
  }
  function line(g, x0, y0, x1, y1, color, dash = 0, size = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const n = Math.min(4000, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)), o = size >> 1;
    g.fillStyle = tint ? hue(color) : color;
    for (let i = 0; i <= n; i++) if (!dash || i % (dash * 2) < dash) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, size, size);
  }
  function disc(g, x, y, r, color) {
    x = Math.round(x); y = Math.round(y); g.fillStyle = tint ? hue(color) : color;
    if (r < 1) return g.fillRect(x, y, 1, 1);
    for (let j = -Math.floor(r); j <= r; j++) { const h = Math.round(Math.sqrt(r * r - j * j)); g.fillRect(x - h, y + j, h * 2 + 1, 1); }
  }
  // Winzige Schrift für Skalen und Seekarte, 5 Pixel hoch. Je Zeile ein Zeichen im 32er-System, N und W sind breiter
  const GLYPHS = { ' ': '00000', H: '55755', A: '25755', B: '65656', C: '34443', D: '65556', 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', N: '9db99', O: '75557', E: '74647', S: '74717', W: 'hhlla', U: '55557', K: '55655', F: '74644', M: 'hrlhh' };
  const GLYPH_WIDTH = { N: 4, W: 5, M: 5 };
  // Je Zeichen seine waagerechten Stücke [x, y, Länge]
  const STROKES = Object.fromEntries(Object.entries(GLYPHS).map(([ch, rows]) => {
    const wide = GLYPH_WIDTH[ch] || 3, list = [];
    [...rows].forEach((row, j) => { for (let i = 0, from = -1; i <= wide; i++) { const on = i < wide && parseInt(row, 32) & (1 << (wide - 1 - i)); if (on && from < 0) from = i; if (!on && from >= 0) { list.push([from, j, i - from]); from = -1; } } });
    return [ch, list];
  }));
  function text(g, str, x, y, color, size = 1) {
    const wide = [...str].map((ch) => GLYPH_WIDTH[ch] || 3);
    x = Math.round(x - ((wide.reduce((a, b) => a + b + 1, 0) - 1) * size) / 2); y = Math.round(y); g.fillStyle = color;
    [...str].forEach((ch, n) => {
      for (const [i, j, long] of STROKES[ch]) g.fillRect(x + i * size, y + j * size, long * size, size);
      x += (wide[n] + 1) * size;
    });
  }
  // Quellwolke aus Kugeln: flache Unterseite im Schatten, runde Köpfe mit Licht von links oben
  const clouds = new Map();
  const EVENING = ['#f6cfae', '#e2ab9c', '#c48f98', '#a87c90'];
  function cloud(g, x, y, w, seed, tones = EVENING) {
    w = Math.round(w); const id = `${w}/${seed}/${tones[0]}`, h = Math.ceil(w * 0.4) + 4;
    if (!clouds.has(id)) {
      if (clouds.size > 70) clouds.clear();
      const c = layer(w, h), k = c.getContext('2d'), base = h - 4, puffs = [], top = shade(tones[0], 0.45), form = layer(w, h), fk = root.RELIEF && form.getContext('2d');
      const n = 7 + Math.floor(hash(seed + 3) * 5), peak = 0.3 + hash(seed) * 0.4;
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, lift = Math.max(0, 1 - Math.abs(u - peak) * 1.9), r = w * (0.075 + 0.1 * lift + 0.035 * hash(seed * 7 + i)); puffs.push([u * (w - r * 1.4) + r * 0.7, base - r * 0.55 - lift * w * 0.09 * hash(seed * 5 + i), r]); }
      for (let i = 0; i < 4; i++) { const r = w * (0.05 + 0.04 * hash(seed + i * 3)); puffs.push([w * (peak - 0.2 + i * 0.13), base - w * (0.13 + 0.09 * hash(seed + i)), r]); }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let best = -1, light = 0, nx = 0, ny = 0;
        for (const [px, py, r] of puffs) { const dx = (i - px) / r, dy = (j - py) / r, q = dx * dx + dy * dy; if (q >= 1) continue; const z = Math.sqrt(1 - q), front = z * r + py * 0.5; if (front > best) { best = front; light = -dx * 0.45 - dy * 0.72 + z * 0.35; nx = dx; ny = -dy; } }
        const edge = base + (hash(Math.floor(i / 6) + seed * 9) > 0.5 ? 1 : 0); if (best < 0 || j > edge) continue;
        const v = light * 0.75 + 0.2 - Math.pow(j / base, 3) * 0.55 + (BAYER[(j & 3) * 4 + (i & 3)] / 16 - 0.5) * 0.28;
        rect(k, i, j, 1, 1, v > 0.72 ? top : tones[v > 0.46 ? 0 : v > 0.2 ? 1 : v > -0.08 ? 2 : 3]);
        if (fk) { fk.fillStyle = root.RELIEF.tone(nx, ny); fk.fillRect(i, j, 1, 1); }
      }
      c.form = form; clouds.set(id, c);
    }
    const c = clouds.get(id), left = Math.round(x - w / 2), high = Math.round(y - h / 2);
    g.drawImage(c, left, high);
    root.RELIEF?.stamp(g, 'cloud' + id, c, left, high, undefined, { map: c.form, ambient: 0.43, gain: 0.26 }); // nur wo ein Licht gesetzt ist
  }
  // Schleierwolke: lange, dünne Streifen
  function streak(g, x, y, w, seed, color) {
    for (let i = 0; i < 5; i++) { const long = w * (0.35 + 0.65 * hash(seed + i)), at = x + (hash(seed * 3 + i) - 0.5) * w * 0.5; rect(g, at - long / 2, y + i * 2, long, 1, color); if (hash(seed + i * 2) > 0.4) rect(g, at - long * 0.3, y + i * 2 + 1, long * 0.5, 1, color); }
  }

  // Ein Ballen Rauch oder Gischt: Licht von links oben, ausgefranster Rand, löst sich mit age (0 bis 1) gerastert auf.
  // tones: [hell, mittel, dunkel]
  const SMOKE = ['#8a8296', '#5f5a6c', '#413e4e'], SOOT = ['#6a6472', '#45414e', '#2c2a35'], FIRE = ['#ffe9a8', '#ff9a5c', '#a5482f'], SPRAY = ['#fbf6e4', '#cfe3d2', '#8fb8ac'];
  const puffs = new Map(); let puffed = 0; // Bildpunkte darin
  function puff(g, x, y, r, age, tones = SMOKE, seed = 0) {
    if (age >= 1 || r <= 0) return;
    r = r < 12 ? Math.round(r * 2) / 2 : Math.round(r / 3) * 3;
    if (r < 1.5) { if (hash(seed * 7 + 3) > age) rect(g, x, y, Math.max(1, r), Math.max(1, r), tones[1]); return; }
    const fade = Math.max(0, Math.floor(age * 8)), kind = Math.abs(Math.floor(seed)) % 3, list = tint ? tones.map(hue) : tones, id = `${r}/${fade}/${kind}/${list}`;
    if (!puffs.has(id)) {
      const size = Math.ceil(r * 2.4) + 2; puffed += size * size;
      if (puffs.size > 700 || puffed > 4e6) { puffs.clear(); puffed = size * size; }
      const c = layer(size, size), k = c.getContext('2d'), m = size / 2, img = k.createImageData(size, size), colors = list.map(rgb);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
        const dx = (i + 0.5 - m) / r, dy = (j + 0.5 - m) / r, a = Math.atan2(dy, dx), q = Math.hypot(dx, dy) / (0.9 + 0.12 * Math.sin(a * 3 + kind * 2) + 0.08 * Math.sin(a * 7 + kind * 4)), b = BAYER[(j & 3) * 4 + (i & 3)] / 16;
        if (q >= 1 || b < fade / 8 * (0.55 + 0.6 * q)) continue;
        const v = -dx * 0.5 - dy * 0.75 + 0.3 * Math.sin(dx * 5 + kind) * Math.sin(dy * 5 + 1) + (b - 0.5) * 0.4;
        img.data.set(colors[v > 0.32 ? 0 : v > -0.3 ? 1 : 2], (j * size + i) * 4); img.data[(j * size + i) * 4 + 3] = 255;
      }
      k.putImageData(img, 0, 0);
      puffs.set(id, c);
    }
    const c = puffs.get(id); g.drawImage(c, Math.round(x - c.width / 2), Math.round(y - c.height / 2));
  }
  // Lichthof um Sonne, Mond oder Lampe: nach außen dünner gerastert. r: Scheibe, wide: Reichweite
  const halos = new Map();
  function halo(g, x, y, r, wide, color, strength = 0.7) {
    r = Math.round(r); wide = Math.round(wide); const id = `${r}/${wide}/${color}/${strength}`;
    if (!halos.has(id)) {
      if (halos.size > 24) halos.clear();
      const size = wide * 2, c = layer(size, size), k = c.getContext('2d'), img = k.createImageData(size, size), tone = rgb(color);
      for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const d = (Math.hypot(i + 0.5 - wide, j + 0.5 - wide) - r) / (wide - r); if (d < 1 && BAYER[(j & 3) * 4 + (i & 3)] / 16 < strength * (1 - Math.max(0, d)) ** 1.8 - 0.03) { img.data.set(tone, (j * size + i) * 4); img.data[(j * size + i) * 4 + 3] = 255; } }
      k.putImageData(img, 0, 0);
      halos.set(id, c);
    }
    g.drawImage(halos.get(id), Math.round(x) - wide, Math.round(y) - wide);
  }

  // Aufbauten in Schiffslängen-Anteilen: [Mitte x (-0.5 Heck … 0.5 Bug), Breite, Unterkante m, Höhe m, Farbe, Art]
  // Art: h Deckshaus mit Fenstern, f Schornstein, k Kisten und Luken, b Rettungsboot, r Reling, g Geschütz, a Geschütz nach achtern, d Kleinteil, sonst glatt
  // rig: Leinen als [x, Höhe m, x, Höhe m]. Die Schiffe kommen aus dem Baukasten in kit.js
  const WOOD = '#6b5236', KIT = root.KIT || require('./kit.js');
  const SHIPS = Object.fromEntries(Object.keys(KIT.FLEET).map((id) => [id, KIT.build(id)]));
  // U-Boot eines Mitspielers, zu erkennen am farbigen Turm. mast: nur das Periskop über Wasser
  const submarine = (color) => ({ side: '#5e7a74', trim: '#b6c8b6', deck: 4, funnel: [], sub: true, rig: [[0.06, 11, 0.47, 4], [0, 11, -0.46, 4]], parts: [
    [0.03, 0.2, 4, 1.6, '#8ea79b'], [0.03, 0.17, 4, 7, color, 't'], [0.03, 0.17, 6.5, 1.5, '#f3e8cf', 't'], [0.02, 0.12, 11, 1.5, '#c3cfc6', 'r'],
    [0.05, 0.018, 11, 6, '#39484b', '', 'scope'], [0.057, 0.03, 16.4, 0.9, '#39484b', '', 'scope'], [0.02, 0.014, 11, 3.5, '#5e7a74'], [0.24, 0.05, 4, 2.2, '#39484b', 'g'], [-0.42, 0.04, 4, 2, '#39484b']] });
  SHIPS.mast = { side: '#cfe3d2', trim: '#cfe3d2', deck: 0.5, funnel: [], rig: [], parts: [[0, 0.3, 0, 5, '#39484b'], [0.1, 0.5, 5, 1.6, '#12262a'], [0.28, 0.14, 5.3, 1, '#8fd0c4']] };

  // Ein Bauteil mit Licht oben, Schatten hinten und Einzelheiten je nach Größe. px: Pixel pro Meter
  function part(g, x, y, w, h, c, style, px, dir) {
    if (style === 'd' && px < 0.8) return;
    const light = shade(c, 0.35), dark = shade(c, -0.3);
    root.RELIEF?.part(x, y, w, h, style);
    if (style === 'r') {
      if (px < 0.8) return;
      const gap = Math.max(3, Math.round(2 * px));
      rect(g, x, y, w, 1, c);
      for (let i = 0; i <= w; i += gap) rect(g, x + i, y, 1, h, c);
      return;
    }
    if (style === 'b') {
      rect(g, x, y + h / 2, w, h / 2, c);
      if (h < 3) return;
      rect(g, x + 1, y + h - 1, w - 2, 1, dark); rect(g, x + 1, y + h * 0.3, w - 2, h * 0.25, C.redLight);
      rect(g, x + w * 0.15, y - h * 0.4, 1, h, '#4b4b4f'); rect(g, x + w * 0.85, y - h * 0.4, 1, h, '#4b4b4f');
      return;
    }
    rect(g, x, y, w, h, c);
    if (style === 'g' || style === 'a') { const reach = w * 1.2; rect(g, dir > 0 === (style === 'g') ? x + w : x - reach, y + h * 0.25, reach, Math.max(1, 0.7 * px), dark); }
    if (w < 4 || h < 3) return;
    if (style === 'f') { rect(g, x, y, w * 0.25, h, light); rect(g, x + w * 0.68, y, w * 0.32 + 0.5, h, dark); return; }
    rect(g, x, y, w, 1, light); rect(g, x + w - Math.max(1, w * 0.06), y + 1, Math.max(1, w * 0.06), h - 1, dark);
    if (style) rect(g, x, y + h - 1, w, 1, dark);
    if (style === 't' && w > 8) { // Turm: rund gewölbt, vorn hell, hinten gerastert dunkler
      for (let j = 1; j < h; j++) for (let i = 0; i < w; i++) {
        const u = dir > 0 ? i / w : 1 - i / w, b = BAYER[((Math.round(y) + j) & 3) * 4 + (i & 3)] / 16;
        if (b > 0.15 + u * 3.2 || b < (u - 0.86) * 3) rect(g, x + i, y + j, 1, 1, dark); else if (u > 0.6 && u < 0.84 && b < 0.32) rect(g, x + i, y + j, 1, 1, light);
      }
    }
    if (style === 'k' && w > 7) for (let i = 1; i < 4; i++) rect(g, x + (w * i) / 4, y + 1, 1, h - 1, dark);
    if (style === 'h') {
      const size = Math.max(1, Math.round(1.1 * px)), gap = Math.max(3, Math.round(2.9 * px)), n = Math.floor((w - 2) / gap);
      const left = x + Math.round((w - n * gap + gap - size) / 2);
      for (let i = 0; i < n; i++) {
        const lit = hash(i * 3 + rgb(c)[2]) > 0.45;
        rect(g, left + i * gap, y + h * 0.3, size, size * 1.2, lit ? C.lamp : '#33505a'); if (lit) root.RELIEF?.hole(left + i * gap, y + h * 0.3, size, size * 1.2); // leuchtet selbst
        if (size > 2) rect(g, left + i * gap, y + h * 0.3, size, 1, lit ? '#fff0bf' : '#5f8a90');
      }
    }
  }

  // Normale einer Zeile Bordwand: vorn läuft sie zum Bug hin herum, hinten zum Heck, unten zieht sie ein. Von nahem kommen Plattenstöße dazu.
  function hullFace(relief, left, y, wide, up, top, dir, side, m, scale) {
    if (top) return relief.face(left, y, wide, 1, 0, 0.8);
    if (!side) return relief.round(left, y, wide, 1);
    const tilt = m.sub ? up * 1.5 - 0.55 : 0.1 - (1 - up) * 0.45, seam = scale > 1.2 && Math.floor(up * m.deck / 2.2) !== Math.floor((up + 1 / (m.deck * scale)) * m.deck / 2.2) ? 0.45 : 0;
    relief.face(left, y, wide, 1, 0, tilt + seam);
    for (const [end, part, bend] of [[dir, 0.2, 0.75], [-dir, 0.12, 0.6]]) { const n = Math.min(6, Math.ceil(wide * part)); for (let i = 0; i < n; i++) { const step = wide * part / n; relief.face(end > 0 ? left + wide - (i + 1) * step : left + i * step, y, step, 1, end * bend * (1 - i / n), tilt + seam); } }
    if (scale > 1.2 && !m.sub) for (let i = 1, gap = 7 * scale, row = Math.floor(up * m.deck / 2.2); i * gap < wide * 0.8; i++) { const at = left + wide * 0.1 + i * gap - (row % 2) * gap / 2; relief.face(at, y, 1, 1, 0.55, tilt); relief.face(at + 1, y, 1, 1, -0.55, tilt); }
  }

  // x: Mitte, y: Wasserlinie, scale: Pixel pro Meter, aspect: Kurs relativ zur Blickrichtung, still: ohne Rauch, für Tafeln
  // away: Abstand in m, nur in Periskop und Fernglas. Damit zeichnet solid.js das Schiff in 3D, wenn es dafür ein Modell gibt
  function ship(g, kind, length, x, y, scale, aspect, time, still = false, away = 0) {
    x = Math.round(x); y = Math.round(y);
    if (away && root.SOLID?.draw(g, kind, length, x, y, scale, aspect, time, away, tint)) return;
    const m = SHIPS[kind], sin = Math.sin(aspect * Math.PI / 180), dir = sin >= 0 ? 1 : -1;
    const beam = length * 0.15, w = Math.max(3, Math.round(Math.max(Math.abs(sin) * length, beam) * scale));
    const deck = Math.max(1, Math.round(m.deck * scale)), side = Math.abs(sin) * length > beam;
    if (!still) for (const f of m.funnel) for (let i = 17; i >= 0; i--) { // Schornsteinrauch, ältester Ballen zuerst
      const age = time * 1.44, t = (i + age % 1) / 18, n = Math.floor(age) - i, r = (1.7 + t * 4.6) * scale;
      if (r < 0.7 && i % 2) continue;
      puff(g, x + dir * f * w - dir * t * 52 * scale, y - (29 + Math.sqrt(t) * 20 + Math.sin(n * 4 + time * 0.4) * 2 * t) * scale, r, t, SMOKE, n);
    }
    if (side && scale > 0.35) { g.globalAlpha = 0.55; for (const [a, ha, b, hb] of m.rig) line(g, x + dir * a * w, y - ha * scale, x + dir * b * w, y - hb * scale, '#3a3f45'); }
    g.globalAlpha = 1;
    // Nebenher entsteht die Normal Map. Die Bordwand zeigt je nach Kurs etwas nach links oder rechts, das übernimmt das gedrehte Licht.
    const relief = root.RELIEF, tall = Math.ceil(36 * scale) + 4, turn = side ? Math.round(Math.asin(Math.max(-0.95, Math.min(0.95, dir * Math.cos(aspect * Math.PI / 180)))) * 18 / Math.PI) * 10 : 0;
    relief?.begin(g, ['ship', kind, length, w, deck, scale.toFixed(2), dir, side].join(), x - Math.ceil(w / 2) - 2, y - tall, w + 4, tall, relief.turned(relief.given || relief.DAYLIGHT, turn));
    for (const [px, pw, py, ph, c, style] of m.parts) {
      const cw = Math.max(1, Math.round((side ? pw : Math.min(0.8, pw * 4)) * w)), ch = Math.max(1, Math.round(ph * scale));
      part(g, x + Math.round((side ? dir * px : 0) * w - cw / 2), y - Math.round(py * scale) - ch, cw, ch, c, side || !'ga'.includes(style) ? style : '', scale, dir);
    }
    // Vor- und Achterschiff liegen etwas höher als das Deck
    if (side && !m.sub && !m.fast && m.deck > 2) for (const [at, wide, high] of [[1, 0.14, 2.6], [-1, 0.1, 1.6]]) {
      const cw = Math.round(w * wide), h = Math.max(1, Math.round(high * scale)), left = dir * at > 0 ? x + Math.round(w / 2) - cw : x - Math.round(w / 2);
      rect(g, left, y - deck - h, cw, h + 1, m.side); rect(g, left, y - deck - h, cw, 1, shade(m.side, 0.35)); relief?.face(left, y - deck - h, cw, h + 1, dir * at * 0.35, -0.1); relief?.face(left, y - deck - h, cw, 1, 0, 0.8);
    }
    const lighter = shade(m.side, 0.18), darker = shade(m.side, -0.25), keel = m.sub ? darker : shade(C.redDark, -0.1);
    for (let r = 0; r < deck; r++) {
      const up = (r + 0.5) / deck;
      let left, wide;
      if (side) {
        const bow = Math.round((m.sub ? 0.09 * up * up : 0.06 * Math.pow(1 - up, 0.8)) * w), stern = Math.round((m.sub ? 0.12 * up * up : 0.03 * (1 - up) * (1 - up)) * w);
        left = x - Math.round(w / 2) + (dir > 0 ? stern : bow); wide = w - bow - stern;
      } else { const cut = Math.round(w * 0.16 * (m.sub ? up * up : (1 - up) * (1 - up))); left = x - Math.round(w / 2) + cut; wide = w - cut * 2; }
      const top = r === deck - 1 && deck > 2;
      rect(g, left, y - 1 - r, wide, 1, top ? m.trim : deck > 4 && up < 0.2 ? keel : up > 0.72 ? lighter : m.side);
      if (relief) hullFace(relief, left, y - 1 - r, wide, up, top, dir, side, m, scale);
      // Schatten zum Heck hin, gerastert
      if (!top && deck > 5 && up >= 0.2) for (let i = 0; i < wide * 0.16; i++) if (BAYER[(r % 4) * 4 + (i % 4)] / 16 > i / (wide * 0.16)) rect(g, dir > 0 ? left + i : left + wide - 1 - i, y - 1 - r, 1, 1, darker);
    }
    if (side && !m.sub && m.deck > 2 && scale > 0.3) {
      const gap = Math.max(4, Math.round(4.2 * scale)), size = Math.max(1, Math.round(0.8 * scale));
      const n = Math.floor((w * 0.8) / gap), row = y - Math.round(deck * 0.62);
      if (scale > 1.2) for (let i = -3; i <= 3; i++) rect(g, x + i * w * 0.125, y - deck + 2, 1, deck * 0.75, darker);
      for (let i = 0; i < n; i++) rect(g, x - Math.round((n * gap) / 2) + i * gap, row, size, size, hash(i + length) > 0.5 ? C.lamp : C.ink);
      if (scale > 0.7) {
        const ax = x + dir * w * 0.42; // Anker
        rect(g, ax, y - deck * 0.8, Math.max(1, 0.7 * scale), 2.6 * scale, C.ink); rect(g, ax - scale, y - deck * 0.8 + 2 * scale, 2.8 * scale, Math.max(1, 0.7 * scale), C.ink);
        if (m.rust) for (let i = 0; i < 9; i++) rect(g, x + (hash(i + 3) - 0.5) * w * 0.8, y - deck * 0.85, 1, deck * (0.15 + 0.35 * hash(i + 40)), '#8a4b34');
      }
    }
    relief?.end();
    if (side && m.deck > 2 && !m.sub && scale > 0.5) { // Flagge am Heck
      const fx = x - dir * w * 0.485, fy = y - deck - 7 * scale, fw = Math.max(3, Math.round(4.5 * scale)), fh = Math.max(2, Math.round(2.6 * scale));
      rect(g, fx, fy, 1, 6 * scale, WOOD);
      for (let i = 0; i < fw; i++) rect(g, fx - dir * (i + 1), fy + Math.sin(i * 0.9 - time * 5) * 0.35 * scale, 1, fh, i > fw * 0.35 && i < fw * 0.65 ? C.bone : C.redLight);
    }
    if (!side && Math.cos(aspect * Math.PI / 180) > 0 && m.deck > 2 && scale > 0.3) { // Genau von achtern: Heckspiegel, Ruder, Flagge und Kielwasser
      const px = Math.max(1, Math.round(scale)), fw = Math.max(3, Math.round(4.5 * scale)), fh = Math.max(2, Math.round(2.6 * scale)), fy = y - deck - Math.round(7 * scale);
      if (!m.sub) {
        const tw = Math.round(w * 0.76), th = Math.max(2, Math.round(deck * 0.62)); rect(g, x - tw / 2, y - deck + 1, tw, th, darker); rect(g, x - tw / 2, y - deck + 1, tw, 1, lighter);
        if (tw > 9) rect(g, x - tw * 0.25, y - deck + 1 + th * 0.4, tw * 0.5, Math.max(1, 0.5 * scale), C.bone); // Name am Heck
      }
      rect(g, x - px / 2, y - Math.max(2, deck * 0.4), px, Math.max(2, deck * 0.4), C.redDark);
      rect(g, x, fy, 1, 7 * scale, WOOD); for (let i = 0; i < fw; i++) rect(g, x + 1 + i, fy + Math.sin(i * 0.9 - time * 5) * 0.35 * scale, 1, fh, i > fw * 0.35 && i < fw * 0.65 ? C.bone : C.redLight);
      for (let i = 0, n = 10 + 4 * scale; i < n; i++) { const u = hash(i + Math.floor(time * 6)) - 0.5; rect(g, x + u * w * 0.9, y - 1 - hash(i + 5) * 1.2 * scale, Math.max(1, scale), 1, i % 3 ? C.foam : C.bone); }
    }
    // Bugwelle und Schaum an der Wasserlinie
    rect(g, x - w / 2 - 2 * scale, y - 1, w + 4 * scale, 1, C.foam);
    if (side && scale > 0.4 && m.deck > 2) {
      const front = x + dir * (w * (m.sub ? 0.48 : 0.45));
      for (let i = -Math.round(1.5 * scale), n = 9 * scale; i < n; i++) { // Bugwelle, jede Spalte einzeln
        const u = Math.max(0, i / n), h = Math.max(1, (i < 0 ? 1.2 : 2.6 * (1 - u) ** 1.3 + 0.4 * Math.sin(time * 4 + i / scale * 1.4)) * scale), px = front - dir * i;
        rect(g, px, y - h, 1, h, C.foam); rect(g, px, y - h, 1, Math.max(1, h * 0.3), C.bone); if (h > 4 && i % 3 === 0) rect(g, px, y - h * 0.45, 1, h * 0.3, '#8fb8ac');
      }
      for (let i = 0, n = 16 * scale; i < n; i++) if (hash(i + Math.floor(time * 6)) > i / n) rect(g, x - dir * (w / 2 + i), y - 1 - (i < n * 0.3 ? hash(i) * scale : 0), 1, 1 + (i % 2), i % 3 ? C.foam : C.bone); // Kielwasser
    }
  }

  // Wassersäule nach einer Wasserbombe oder einem Fehlschuss: steigender Strahl, der oben aufplatzt und als Schleier zurückfällt. age: 0 bis 1
  function splash(g, x, y, scale, age, high = 30) {
    const h = Math.sin(Math.min(1, age * 1.15) * Math.PI) * high * scale, late = Math.max(0, (age - 0.45) / 0.5);
    g.save(); g.beginPath(); g.rect(x - high * scale * 2, y - high * scale * 2, high * scale * 4, high * scale * 2 + 1); g.clip();
    if (h > 1) for (let i = 0; i < 26; i++) {
      const u = 1 - (i + 0.5) / 26, side = hash(i + 400) * 2 - 1, wide = high * scale * (0.05 + 0.2 * (1 - u) ** 2 + 0.13 * age * u);
      puff(g, x + side * wide, y - h * u, high * scale * (0.055 + 0.09 * (1 - u) + 0.05 * age), late * (0.4 + 0.6 * u), SPRAY, i);
    }
    g.restore();
    const dot = Math.max(1, Math.min(3, scale));
    for (let i = 0; i < 26; i++) { const a = (hash(i) - 0.5) * 2.2, d = Math.sqrt(age) * high * (0.5 + 0.8 * hash(i + 9)), up = d * Math.cos(a) * 1.25 - age * age * high * 1.1; if (up > 0) rect(g, x + Math.sin(a) * d * scale * 0.9, y - up * scale, dot, dot + (i % 2), i % 3 ? C.bone : C.foam); }
    foamRing(g, x, y, (0.25 + age * 0.9) * high * scale, scale, age);
  }
  // Schaumring auf dem Wasser, flach gesehen
  function foamRing(g, x, y, r, scale, age) {
    for (let i = 0; i < 26; i++) {
      const a = hash(i + 60) * 6.3, d = r * (0.55 + 0.45 * hash(i + 70)); if (hash(i + 33) < age * 0.8) continue;
      rect(g, x + Math.cos(a) * d, y + (1 + Math.sin(a)) * r * 0.07, (3 + hash(i) * 6) * scale, Math.max(1, Math.min(2, 0.5 * scale)), i % 3 ? C.foam : C.bone);
    }
  }
  // Einschlag einer Granate: Blitz, Funken und Rauch. age: 0 bis 1
  function burst(g, x, y, scale, age) {
    smoke(g, x, y, scale, age * 9, 1 - age);
    if (age < 0.35) for (let i = 0; i < 9; i++) { const a = i * 0.7, d = age * 26 * hash(i + 2); puff(g, x + Math.cos(a) * d * scale, y - Math.abs(Math.sin(a)) * d * scale, (3 + 9 * age + 3 * hash(i)) * scale, Math.max(0, age * 3 - 0.3), FIRE, i); }
    if (age < 0.12) disc(g, x, y, (2 + age * 20) * scale, '#fff8e2');
    for (let i = 0; i < 14; i++) { const a = hash(i) * 6.3, d = Math.sqrt(age) * (8 + 14 * hash(i + 5)); if (age < 0.7) rect(g, x + Math.cos(a) * d * scale, y - Math.abs(Math.sin(a)) * d * scale + age * age * 16 * scale, scale, scale, i % 2 ? C.lamp : '#ff9a5c'); }
  }
  // Brand: unten Flammen, darüber eine Rußfahne. strength: 0 bis 1
  function smoke(g, x, y, scale, time, strength) {
    for (let i = 13; i >= 0; i--) { const age = time * 1.4, k = (i + age % 1) / 14, n = Math.floor(age) - i; puff(g, x - k * 20 * scale + Math.sin(n * 3) * 2 * scale, y - k * 38 * scale, (1.6 + k * 6.5) * scale, Math.max(k * k, 1 - strength), SOOT, n); }
    for (let i = 0; i < 6 && strength > 0.25; i++) { const k = (time * 0.45 + i / 6) % 1; puff(g, x + Math.sin(i * 5) * 2 * scale - k * 2 * scale, y - k * 7 * scale, (2.4 - k * 1.6) * scale, k, FIRE, i); }
  }

  // Treffer: erst Wassersäule, dann Schaum, Rauch und zwei Rettungsboote
  function sinking(g, x, y, scale, age) {
    for (let i = 21; i >= 0; i--) { // Rußfahne
      const k = (i + (age * 1.65) % 1) / 22, n = Math.floor(age * 1.65) - i; if (n < 0) continue;
      puff(g, x + Math.sin(n * 2.4) * (3 + 7 * k) * scale - k * 30 * scale, y - (4 + k * 72) * scale, (3 + k * 9) * scale, k * k, SOOT, n);
    }
    for (let i = 0; i < 8; i++) { const k = (age * 0.5 + i / 8) % 1; puff(g, x + (i - 3.5) * 3 * scale, y - (1 + k * 9) * scale, (3.4 - k * 2) * scale, k, FIRE, i); } // Feuer
    if (age < 1.2) for (let i = 0; i < 12; i++) { const a = hash(i) * 3.14, d = Math.sqrt(age) * 22 * (0.4 + 0.6 * hash(i + 5)); puff(g, x + Math.cos(a) * d * scale, y - (4 + Math.sin(a) * d) * scale, (5 + 4 * hash(i + 8)) * scale, age / 1.2, FIRE, i); }
    if (age < 4) {
      splash(g, x, y, scale, age / 4, 48);
      for (let i = 0; i < 16; i++) { // Trümmer
        const v = 18 + 26 * hash(i + 50), up = v * age * 0.9 - 6 * age * age * 2; if (up > 0) rect(g, x + (hash(i) - 0.5) * age * 34 * scale, y - up * scale, (1 + hash(i + 3) * 2) * scale, scale, i % 3 ? '#2a2f30' : WOOD);
      }
    }
    for (let i = 0; i < 26; i++) rect(g, x + (hash(i + 7) - 0.5) * 120 * scale + Math.sin(age + i) * scale, y + hash(i + 30) * 5 * scale, (2 + hash(i) * 5) * scale, Math.max(1, 0.5 * scale), i % 3 ? C.foam : C.bone);
    for (let i = 0; i < 6; i++) rect(g, x + (hash(i + 90) - 0.5) * 90 * scale, y + (1 + Math.sin(age * 1.5 + i) * 0.4) * scale, 3 * scale, scale, i % 2 ? WOOD : '#a08a5b');
    if (age > 5) for (const side of [-1, 1]) {
      const bx = x + side * (45 + age * 1.5) * scale;
      rect(g, bx - 5 * scale, y - 2 * scale, 10 * scale, scale, C.bone); rect(g, bx - 4.4 * scale, y - 1.2 * scale, 8.8 * scale, 1.4 * scale, C.redLight);
      for (let i = -1; i <= 1; i++) { rect(g, bx + (i * 2.6 - 0.6) * scale, y - 3.6 * scale, 1.3 * scale, 1.7 * scale, i ? '#2f6a6c' : '#e59d3c'); rect(g, bx + (i * 2.6 - 0.5) * scale, y - 4.6 * scale, scale, scale, '#e8b48c'); }
    }
  }

  root.ART = { C, BAYER, SHIPS, submarine, part, layer, rgb, hash, shade, mix, rect, gradient, line, disc, text, cloud, streak, puff, halo, tinted, SMOKE, SOOT, FIRE, SPRAY, ship, sinking, splash, burst, smoke };
})(globalThis);
