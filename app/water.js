// Die Wasseroberfläche von der Brücke, im Periskop und im Menü. Mit Grafikkarte zeichnet normals.js sie mit Normal Maps,
// alles Weitere hier ist der Ersatz für Geräte ohne WebGL 2.
// Mehrere Wellenzüge laufen perspektivisch auf den Betrachter zu. Flächen, die zu ihm zeigen, lassen ins dunkle
// Wasser blicken, abgewandte spiegeln den Himmel. Die Bewegung ist eine Schleife: Jedes Einzelbild wird einmal als
// Helligkeitsstufen berechnet, danach kostet ein Bild nur noch das Einfärben passend zur Tageszeit.
(function (root) {
  const { C, BAYER, layer, mix, hash } = ART;
  const FRAMES = 40, LOOP = 5, LEVELS = 15, TAU = Math.PI * 2, SIZE = 1024;
  const MASK = SIZE - 1, BIG = SIZE * 4096; // BIG hält die Tabellenplätze positiv
  const SINE = Float32Array.from({ length: SIZE }, (_, i) => Math.sin(i / SIZE * TAU));
  // Steigung einer Welle mit spitzem Kamm und breitem Tal
  const SLOPE = Float32Array.from({ length: SIZE }, (_, i) => { const a = i / SIZE * TAU; return Math.cos(a + 0.55 * Math.cos(a)); });
  // [Wellenlänge in m, Richtung in Grad gegenüber dem Blick, Stärke, ganze Durchläufe je Schleife]
  const WAVES = [[31, 8, 0.5, 1], [17, -24, 0.55, 2], [10.5, 31, 0.6, 2], [6.3, -11, 0.62, 3], [3.9, 42, 0.55, 3], [2.6, -37, 0.5, 4], [1.7, 14, 0.45, 5], [1.05, -20, 0.4, 6], [0.7, 33, 0.34, 8]]
    .map(([long, turn, high, runs], i) => ({ long, high, runs, kx: Math.sin(turn / 360 * TAU) / long * SIZE, kz: Math.cos(turn / 360 * TAU) / long * SIZE, start: hash(i + 3) * SIZE, sway: (i % 2 ? -1 : 1) * (0.7 + 0.6 * hash(i + 20)) }));
  const smooth = (a) => { const v = Math.max(0, Math.min(1, a)); return v * v * (3 - 2 * v); };

  function rows(out, W, h, zoom, n, from, to, swell) {
    const focus = W * 1.3 * Math.sqrt(zoom), eye = 6 * zoom ** 0.3, p = n / FRAMES * SIZE, seam = W - (W >> 2), add = new Float32Array(W), bend = new Float32Array(W), over = new Float32Array(W);
    for (let y = from; y < to; y++) {
      // Ganz vorn wird kaum noch vergrößert, sonst wirken die Wellen verwaschen
      const far = eye * focus / (y + 3) - 0.05 * y, step = eye / (y + 3) + 0.012, tall = eye * focus / (y + 3) ** 2 + 0.05, rough = smooth((y - 2) / 55);
      add.fill(0);
      // Leichte Biegung der Kämme, für die linke Kante der nächsten Kachel gleich mit
      for (let x = 0; x < W; x++) { const u = (x - W / 2) * step * 9 + far * 5 + BIG; bend[x] = 70 * SINE[u & MASK]; over[x] = 70 * SINE[(u - W * step * 9) & MASK]; }
      for (const w of WAVES) {
        const seen = smooth((w.long / tall - 1.6) / 4); // in der Ferne sind kurze Wellen kleiner als ein Bildpunkt
        if (!seen) continue;
        const gain = w.high * seen, dx = w.kx * step, turn = w.kz * far + w.runs * p + w.start - dx * W / 2 + BIG;
        for (let x = 0; x < seam; x++) add[x] += gain * SLOPE[(turn + dx * x + w.sway * bend[x]) & MASK];
        for (let x = seam; x < W; x++) {
          const k = (x - seam) / (W - seam);
          add[x] += gain * ((1 - k) * SLOPE[(turn + dx * x + w.sway * bend[x]) & MASK] + k * SLOPE[(turn + dx * (x - W) + w.sway * over[x]) & MASK]);
        }
      }
      const crest = 2 + 0.75 * y / h - 0.35 * swell, base = 0.8 + 11.5 * Math.pow(y / h, 0.6);
      const long = 5 + y * 0.35, offset = hash(y * 7) * 40;
      let cell = -1, dash = 0;
      for (let x = 0; x < W; x++) {
        // Ferne: kurze waagerechte Lichtstriche statt einzelner Wellen
        if (rough < 1 && Math.floor((x + offset) / long) !== cell) { cell = Math.floor((x + offset) / long); dash = 0.45 * (1 - rough) * SINE[(hash(cell * 13 + y * 57) * SIZE + p * (1 + ((cell + y) & 1))) & MASK]; }
        const f = add[x] + dash, b = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 0.7;
        out[y * W + x] = f > crest && y > 16 ? LEVELS + (f > crest + 0.45 ? 2 : f > crest + 0.2 ? 1 : 0) : Math.max(0, Math.min(LEVELS - 1, Math.round(base - f * (1.3 + 1.6 * rough) * (1 + 0.12 * swell) + b)));
      }
    }
  }

  // Die Bilder entstehen nach und nach, höchstens etwa 3 ms je Bildschirmbild, damit nichts ruckelt. Erst grob verteilt, dann die Lücken.
  const rank = (n) => (n % 8 === 0 ? 0 : n % 4 === 0 ? 1 : n % 2 === 0 ? 2 : 3);
  const ORDER = Array.from({ length: FRAMES }, (_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  function grow(q, W, h, zoom, swell) {
    const first = !q.done, end = performance.now() + 3;
    while (q.done < FRAMES && (first ? !q.done : performance.now() < end)) {
      const n = ORDER[q.done], to = Math.min(h, q.row + 8);
      q.part ||= new Uint8Array(W * h);
      rows(q.part, W, h, zoom, n, q.row, to, swell); q.row = to;
      if (to === h) { q.frames[n] = q.part; q.part = null; q.row = 0; q.done++; }
    }
  }
  function palette(colors) {
    return Uint32Array.from({ length: LEVELS + 3 }, (_, i) => {
      const at = i / (LEVELS - 1) * 4, k = Math.min(3, Math.floor(at));
      const c = ART.rgb(i < LEVELS ? mix(colors[k], colors[k + 1], at - k) : mix(colors[1], C.foam, [0.35, 0.6, 0.9][i - LEVELS]));
      return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    });
  }
  const seas = {};
  // colors: fünf Farben vom Horizont bis in die Nähe, key: ändert sich mit den Farben, shift: Drehung des Blicks in Bildpunkten,
  // swell: Seegang 0 bis 2, je rauer, desto mehr Schaumkronen,
  // eye: Kamera, Ort und Lichter für die Normal Maps. Gibt zurück, ob der Glanz von Sonne und Mond schon im Bild ist.
  function sea(g, slot, W, h, y, t, colors, key, zoom, shift, swell = 0, eye = { f: W * 1.3, bearing: 0 }) {
    if (root.NORMALS?.draw(g, W, h, y, t, colors, swell, eye)) return true;
    const id = W + 'x' + h + '~' + swell; let n = Math.floor(((t / LOOP) % 1 + 1) % 1 * FRAMES);
    if (zoom > 1) { // Nur eine vergrößerte See im Speicher halten, jede Stufe braucht eigene Bilder
      const old = slot + '+'; slot = old + zoom;
      if (!seas[slot]) for (const k of Object.keys(seas)) if (k.startsWith(old)) delete seas[k];
    }
    let q = seas[slot];
    if (!q || q.id !== id) { const c = layer(W, h), k = c.getContext('2d'); q = seas[slot] = { id, c, k, img: k.createImageData(W, h), frames: [], done: 0, row: 0, part: null, shown: '' }; }
    grow(q, W, h, zoom, swell);
    while (!q.frames[n]) n = (n + FRAMES - 1) % FRAMES;
    if (q.shown !== n + '/' + key) {
      const frame = q.frames[n], px = new Uint32Array(q.img.data.buffer), tones = palette(colors);
      for (let i = 0; i < px.length; i++) px[i] = tones[frame[i]];
      q.k.putImageData(q.img, 0, 0); q.shown = n + '/' + key;
    }
    const x = Math.round(((shift % W) + W) % W);
    g.drawImage(q.c, x, y); if (x) g.drawImage(q.c, x - W, y);
    return false;
  }
  // Für Bilder ohne Kompass: Licht über der Bildstelle at (0 bis 1 der Breite), up: Höhe in Grad
  const facing = (W, at, up, color, power) => ({ f: W * 1.3, bearing: 0, lights: [{ bearing: Math.atan((at - 0.5) / 1.3) / TAU * 360, up, color, power }] });
  root.WATER = { sea, facing };
})(globalThis);
