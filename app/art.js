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
  function rect(g, x, y, w, h, color) { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }

  // Senkrechter Verlauf mit geordnetem Dithering
  function gradient(g, y0, h, colors) {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * (colors.length - 1), i = Math.floor(v), f = v - i;
      for (let x = 0; x < g.canvas.width; x++) {
        g.fillStyle = colors[Math.min(colors.length - 1, i + (f * 16 > BAYER[(y % 4) * 4 + (x % 4)] + 0.5 ? 1 : 0))];
        g.fillRect(x, y0 + y, 1, 1);
      }
    }
  }
  function line(g, x0, y0, x1, y1, color, dash = 0) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const n = Math.min(4000, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
    g.fillStyle = color;
    for (let i = 0; i <= n; i++) if (!dash || i % (dash * 2) < dash) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
  }

  // Aufbauten in Schiffslängen-Anteilen: [Mitte x (-0.5 Heck … 0.5 Bug), Breite, Unterkante m, Höhe m, Farbe]
  const SHIPS = {
    cargo: { side: '#3d4a4c', trim: '#a5382b', deck: 8, funnel: [-0.02], parts: [
      [0, 0.17, 8, 9, '#ead9b0'], [0.01, 0.13, 17, 4, '#fff3d0'], [-0.02, 0.045, 17, 12, '#c9553f'], [-0.02, 0.045, 25, 2, '#2a2f30'],
      [0.27, 0.012, 8, 20, '#6b5236'], [-0.28, 0.012, 8, 20, '#6b5236'], [0.27, 0.13, 20, 1.5, '#6b5236'], [-0.28, 0.13, 20, 1.5, '#6b5236'],
      [0.18, 0.08, 8, 2.5, '#a08a5b'], [0.36, 0.08, 8, 2.5, '#a08a5b'], [-0.19, 0.08, 8, 2.5, '#a08a5b'], [-0.37, 0.08, 8, 2.5, '#a08a5b']] },
    tanker: { side: '#6d4038', trim: '#2a2f30', deck: 6, funnel: [-0.39], parts: [
      [-0.38, 0.17, 6, 9, '#ead9b0'], [-0.39, 0.055, 15, 11, '#2f6a6c'], [-0.39, 0.055, 21, 2, '#f3e8cf'],
      [0.08, 0.08, 6, 12, '#ead9b0'], [0.08, 0.1, 18, 3, '#fff3d0'], [0.24, 0.24, 6, 2, '#8f5a4c'], [-0.13, 0.28, 6, 2, '#8f5a4c'],
      [0.3, 0.01, 6, 15, '#3a2f2a'], [-0.14, 0.01, 6, 15, '#3a2f2a']] },
    liner: { side: '#f3e8cf', trim: '#1d4f55', deck: 9, funnel: [0.1, -0.1], parts: [
      [0, 0.66, 9, 4, '#e0d0a6'], [0.01, 0.52, 13, 4, '#fff3d0'], [0.18, 0.12, 17, 4, '#e0d0a6'],
      [0.1, 0.05, 17, 13, '#e59d3c'], [-0.1, 0.05, 17, 13, '#e59d3c'], [0.1, 0.05, 27, 3, '#1d2b2e'], [-0.1, 0.05, 27, 3, '#1d2b2e'],
      [0.38, 0.01, 9, 20, '#6b5236'], [-0.38, 0.01, 9, 20, '#6b5236'], [0, 0.6, 10.5, 1.2, '#4f6f70'], [0.01, 0.46, 14.5, 1.2, '#4f6f70']] },
    escort: { side: '#5d6f72', trim: '#39484b', deck: 5, funnel: [-0.1], parts: [
      [0.13, 0.16, 5, 7, '#8a9b98'], [0.14, 0.1, 12, 4, '#b6c4ba'], [-0.1, 0.09, 5, 11, '#6f8180'], [-0.1, 0.09, 14, 2, '#2a2f30'],
      [0.08, 0.016, 12, 14, '#39484b'], [0.09, 0.08, 20, 1.5, '#39484b'], [0.09, 0.035, 26, 3, '#ffd27a'], [-0.3, 0.12, 5, 3, '#8a9b98']] },
  };
  // U-Boot eines Mitspielers, zu erkennen am farbigen Turm. mast: nur das Periskop über Wasser
  const submarine = (color) => ({ side: '#5e7a74', trim: '#b6c8b6', deck: 4, funnel: [], parts: [
    [0.03, 0.17, 4, 7, color], [0.03, 0.17, 6, 1.5, '#f3e8cf'], [0.05, 0.03, 11, 6, '#39484b'], [0.3, 0.05, 4, 2.5, '#39484b'], [-0.42, 0.04, 4, 2, '#39484b']] });
  SHIPS.mast = { side: '#cfe3d2', trim: '#cfe3d2', deck: 0.5, funnel: [], parts: [[0, 0.3, 0, 5, '#39484b'], [0.1, 0.5, 5, 1.6, '#12262a']] };
  // x: Mitte, y: Wasserlinie, scale: Pixel pro Meter, aspect: Kurs relativ zur Blickrichtung
  function ship(g, kind, length, x, y, scale, aspect, time) {
    const m = SHIPS[kind], sin = Math.sin(aspect * Math.PI / 180), dir = sin >= 0 ? 1 : -1;
    const beam = length * 0.15, w = Math.max(3, Math.max(Math.abs(sin) * length, beam) * scale);
    const deck = Math.max(1, Math.round(m.deck * scale)), side = Math.abs(sin) * length > beam;
    for (const f of m.funnel) for (let i = 0; i < 9; i++) {
      const t = ((time * 0.13 + i / 9) % 1), r = (1.5 + t * 6) * scale;
      if (r < 0.6 && i % 3) continue;
      g.globalAlpha = 0.55 * (1 - t);
      rect(g, x + dir * f * w - dir * t * 34 * scale - r / 2, y - (28 + t * 22) * scale - r / 2, r, r, '#4c4a5e');
    }
    g.globalAlpha = 1;
    const parts = side ? m.parts : m.parts.map(([, pw, py, ph, c]) => [0, Math.min(0.8, pw * 4), py, ph, c]);
    for (const [px, pw, py, ph, c] of parts) {
      const cw = Math.max(1, Math.round(pw * w));
      rect(g, x + dir * px * w - cw / 2, y - (py + ph) * scale, cw, ph * scale + 0.5, c);
    }
    for (let r = 0; r < deck; r++) {
      const up = r / deck, bow = side ? 0.07 * (1 - up) * w : 0, stern = side ? 0.03 * (1 - up) * w : 0;
      const left = x - w / 2 + (dir > 0 ? stern : bow), wide = w - bow - stern;
      rect(g, left, y - 1 - r, wide, 1, r === deck - 1 && deck > 2 ? m.trim : m.side);
    }
    if (side && scale > 0.25) {
      rect(g, x + (dir > 0 ? w / 2 - w * 0.13 : -w / 2), y - deck - 2.5 * scale, w * 0.13, 2.5 * scale, m.side);
      for (let i = -4; i <= 4; i++) rect(g, x + i * 0.09 * w, y - deck * 0.6, 1, 1, i % 2 ? C.ink : C.lamp);
    }
    rect(g, x - w / 2 - 2 * scale, y - 1, w + 4 * scale, 1, C.foam);
  }

  // Treffer: erst Wassersäule, dann Schaum, Rauch und zwei Rettungsboote
  function sinking(g, x, y, scale, age) {
    if (age < 4) {
      const h = Math.sin((age / 4) * Math.PI) * 45 * scale;
      for (let i = -3; i <= 3; i++) rect(g, x + i * 3 * scale, y - h * (1 - Math.abs(i) * 0.22), 3 * scale, h * (1 - Math.abs(i) * 0.22), i % 2 ? C.foam : C.bone);
    }
    for (let i = 0; i < 9; i++) rect(g, x + Math.sin(i * 7) * 55 * scale, y + (i % 3), 5 * scale, 1, C.foam);
    for (let i = 0; i < 7; i++) { const k = (age * 0.12 + i / 7) % 1, r = (4 + k * 9) * scale; g.globalAlpha = 0.6 * (1 - k); rect(g, x + (i - 3) * 6 * scale - k * 20 * scale, y - k * 60 * scale - r, r, r, '#4c4a5e'); }
    g.globalAlpha = 1;
    if (age > 5) for (const side of [-1, 1]) { const bx = x + side * (45 + age * 1.5) * scale; rect(g, bx - 5 * scale, y - 2 * scale, 10 * scale, 2 * scale, C.redLight); rect(g, bx - 3 * scale, y - 4 * scale, 6 * scale, 2 * scale, C.bone); }
  }

  // Schnittbild des eigenen Boots, 132 × 46 Pixel, Wasserlinie aufgetaucht bei y = 27
  const BOAT = { w: 132, h: 46, water: 27 };
  function boat(g, ox, oy, time, spinning, mast, battery) {
    const cy = oy + 31, cx = ox + 68;
    rect(g, cx - 7, oy + 14 - mast, 2, 6 + mast, C.hullDark);
    rect(g, cx - 7, oy + 13 - mast, 5, 2, C.hullLight);
    for (let i = 0; i < 9; i++) rect(g, cx - 14 + (i < 2 ? 2 - i : 0), oy + 13 + i, 27 - (i < 2 ? 4 - 2 * i : 0), 1, i ? C.hull : C.hullLight);
    rect(g, cx - 14, oy + 17, 27, 2, C.red); rect(g, cx + 6, oy + 15, 3, 2, C.lamp);
    rect(g, cx + 12, oy + 12, 1, 9, C.bone);
    rect(g, ox + 6, oy + 24, 12, 4, C.redDark); rect(g, ox + 6, oy + 34, 12, 4, C.redDark);
    for (let y = -10; y <= 11; y++) {
      const half = 58 * Math.pow(1 - Math.pow(Math.abs(y) / 12, 2.4), 0.6);
      const nose = 60 * Math.pow(1 - Math.pow(Math.abs(y) / 12, 2.4), 0.35);
      rect(g, cx - half, cy + y, half + nose, 1, y < -8 ? C.hullLight : y < 2 ? C.hull : y < 4 ? C.bone : y < 9 ? C.red : C.redDark);
    }
    // Innenräume
    const rooms = [[-46, 20, '#6b3a2c'], [-25, 19, '#7a5230'], [-5, 24, '#3d5a52'], [20, 17, '#6d5a33'], [38, 13, '#57443a']];
    for (const [x, w, c] of rooms) {
      rect(g, cx + x, cy - 6, w, 13, C.ink); rect(g, cx + x + 1, cy - 5, w - 2, 11, c);
      rect(g, cx + x + w / 2 - 1, cy - 5, 2, 1, C.lamp); rect(g, cx + x + 1, cy + 5, w - 2, 1, '#2b2320');
    }
    const beat = spinning ? Math.floor(time * 6) % 2 : 0;
    for (let i = 0; i < 3; i++) { rect(g, cx - 43 + i * 5, cy, 4, 5, '#a9a08a'); rect(g, cx - 42 + i * 5, cy - 2 + ((i + beat) % 2), 2, 2, C.redLight); }
    rect(g, cx - 23, cy + 1, 7, 4, '#3b3226'); rect(g, cx - 22, cy + 2, Math.max(1, 5 * battery), 2, battery < 0.2 ? '#ff7a5c' : C.lamp);
    rect(g, cx + 14, cy - 1, 4, 6, '#23393a'); rect(g, cx + 15, cy, 2, 1, C.lamp);
    rect(g, cx - 1, cy - 5, 2, 6, C.hullLight);
    rect(g, cx + 22, cy + 1, 9, 1, C.bone); rect(g, cx + 22, cy + 2, 9, 1, C.redLight); rect(g, cx + 22, cy - 2, 9, 1, C.bone);
    const crew = [[-31, 5, '#2f6a6c', '#3a2a20'], [-15, 6, '#c9553f', '#e0b060'], [4, 3, '#f3e8cf', '#f3e8cf'], [10, 0, '#2f6a6c', '#8c4a2a'], [33, 2, '#e59d3c', '#2b2320']];
    crew.forEach(([x, walk, shirt, hat], i) => {
      const px = cx + x + Math.round(Math.sin(time * 0.5 + i * 2) * walk / 2);
      rect(g, px, cy - 3, 3, 1, hat); rect(g, px, cy - 2, 3, 2, '#e8b48c'); rect(g, px, cy, 3, 3, shirt); rect(g, px, cy + 3, 1, 2, C.ink); rect(g, px + 2, cy + 3, 1, 2, C.ink);
    });
    const blade = spinning ? [7, 3, 1, 3][Math.floor(time * 12) % 4] : 7;
    rect(g, ox + 7, cy - 1, 4, 2, C.boneDark); rect(g, ox + 5, cy - blade, 2, blade * 2 + 1, C.lamp);
  }
  root.ART = { C, BAYER, BOAT, SHIPS, submarine, layer, rect, gradient, line, ship, sinking, boat };
})(globalThis);
