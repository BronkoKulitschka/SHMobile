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
    g.fillStyle = color;
    for (let i = 0; i <= n; i++) if (!dash || i % (dash * 2) < dash) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, size, size);
  }
  function disc(g, x, y, r, color) {
    x = Math.round(x); y = Math.round(y); g.fillStyle = color;
    if (r < 1) return g.fillRect(x, y, 1, 1);
    for (let j = -Math.floor(r); j <= r; j++) { const h = Math.round(Math.sqrt(r * r - j * j)); g.fillRect(x - h, y + j, h * 2 + 1, 1); }
  }
  // Winzige Schrift für Skalen und Seekarte, 5 Pixel hoch. Je Zeile ein Zeichen im 32er-System, N und W sind breiter
  const GLYPHS = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', N: '9db99', O: '75557', E: '74647', S: '74717', W: 'hhlla', U: '55557' };
  const GLYPH_WIDTH = { N: 4, W: 5 };
  function text(g, str, x, y, color, size = 1) {
    const wide = [...str].map((ch) => GLYPH_WIDTH[ch] || 3);
    x = Math.round(x - ((wide.reduce((a, b) => a + b + 1, 0) - 1) * size) / 2); y = Math.round(y); g.fillStyle = color;
    [...str].forEach((ch, n) => {
      for (let j = 0; j < 5; j++) for (let i = 0; i < wide[n]; i++) if (parseInt(GLYPHS[ch][j], 32) & (1 << (wide[n] - 1 - i))) g.fillRect(x + i * size, y + j * size, size, size);
      x += (wide[n] + 1) * size;
    });
  }
  // Abendwolke: unten flach und kühl, oben bauschig und vom Licht gefärbt
  const clouds = new Map();
  function cloud(g, x, y, w, seed) {
    w = Math.round(w); const id = `${w}/${seed}`, h = Math.ceil(w * 0.24) + 3;
    if (!clouds.has(id)) {
      if (clouds.size > 60) clouds.clear();
      const c = layer(w, h), k = c.getContext('2d');
      for (let i = 0; i < w; i++) {
        const u = (i / w) * 2 - 1, puff = 0.62 + 0.25 * Math.abs(Math.sin(u * 5 + seed)) + 0.13 * Math.abs(Math.sin(u * 13 + seed * 3));
        const top = Math.round((h - 3) * Math.pow(1 - u * u, 0.8) * puff);
        for (let j = 0; j < top; j++) {
          const v = 1 - j / Math.max(1, top) + (BAYER[(j % 4) * 4 + (i % 4)] / 16 - 0.5) * 0.5;
          rect(k, i, h - 3 - top + j, 1, 1, v > 0.72 ? '#f6cfae' : v > 0.42 ? '#e2ab9c' : v > 0.16 ? '#c48f98' : '#a87c90');
        }
        if (Math.abs(u) < 0.8 && hash(Math.floor(i / 5) + seed * 17) > 0.45) rect(k, i, h - 2, 1, 1, '#a87c90');
      }
      clouds.set(id, c);
    }
    g.drawImage(clouds.get(id), Math.round(x - w / 2), Math.round(y - h / 2));
  }

  // Aufbauten in Schiffslängen-Anteilen: [Mitte x (-0.5 Heck … 0.5 Bug), Breite, Unterkante m, Höhe m, Farbe, Art]
  // Art: h Deckshaus mit Fenstern, f Schornstein, k Kisten und Luken, b Rettungsboot, r Reling, g Geschütz, sonst glatt
  // rig: Leinen als [x, Höhe m, x, Höhe m]
  const WOOD = '#6b5236', BOATS = '#e8dcc0';
  const SHIPS = {
    cargo: { side: '#3d4a4c', trim: '#a5382b', deck: 8, funnel: [-0.02], rust: true,
      rig: [[0.27, 27, 0.48, 11], [0.27, 27, 0.08, 17], [-0.28, 27, -0.08, 17], [-0.28, 27, -0.48, 10], [0.27, 27, -0.28, 27]], parts: [
        [0.18, 0.085, 8, 2.5, '#a08a5b', 'k'], [0.36, 0.08, 8, 2.5, '#a08a5b', 'k'], [-0.19, 0.085, 8, 2.5, '#a08a5b', 'k'], [-0.37, 0.08, 8, 2.5, '#a08a5b', 'k'],
        [0.17, 0.04, 10.5, 3, '#b5654a', 'k'], [-0.2, 0.035, 10.5, 2.5, '#55776f', 'k'],
        [0, 0.17, 8, 5, '#ead9b0', 'h'], [0, 0.15, 13, 4, '#f3e3bd', 'h'], [0.02, 0.1, 17, 4, '#fff3d0', 'h'], [0.02, 0.12, 21, 0.7, '#8a5a3c'],
        [-0.035, 0.045, 17, 13, '#c9553f', 'f'], [-0.035, 0.045, 25, 1.6, '#f3e8cf', 'f'], [-0.035, 0.045, 28, 2, '#2a2f30', 'f'],
        [-0.07, 0.045, 17.3, 2, BOATS, 'b'], [0.27, 0.012, 8, 20, WOOD], [-0.28, 0.012, 8, 20, WOOD], [0.27, 0.13, 20, 1, WOOD], [-0.28, 0.13, 20, 1, WOOD],
        [0.27, 0.025, 8, 3, '#7b8a85', 'k'], [-0.28, 0.025, 8, 3, '#7b8a85', 'k'], [0.43, 0.02, 10.5, 1.6, '#7b8a85'], [0.025, 0.006, 21, 9, '#4b4b4f']] },
    tanker: { side: '#6d4038', trim: '#2a2f30', deck: 6, funnel: [-0.39], rust: true,
      rig: [[0.3, 21, 0.48, 9], [0.3, 21, 0.1, 21], [-0.14, 21, 0.06, 21], [-0.14, 21, -0.34, 17]], parts: [
        [0.24, 0.24, 6, 1.2, '#8f5a4c', 'k'], [-0.13, 0.28, 6, 1.2, '#8f5a4c', 'k'], [0.03, 0.62, 8, 0.8, '#b98270'], [0.03, 0.62, 9.6, 0.5, '#d2a58e', 'r'],
        [0.19, 0.012, 6, 4, '#c9553f'], [0.34, 0.012, 6, 4, '#c9553f'], [-0.05, 0.012, 6, 4, '#c9553f'], [-0.2, 0.012, 6, 4, '#c9553f'],
        [-0.38, 0.17, 6, 4.5, '#ead9b0', 'h'], [-0.385, 0.15, 10.5, 4.5, '#f3e3bd', 'h'], [-0.4, 0.05, 15, 11, '#2f6a6c', 'f'], [-0.4, 0.05, 20, 2, '#f3e8cf', 'f'], [-0.4, 0.05, 24, 2, '#2a2f30', 'f'],
        [-0.34, 0.04, 15.2, 2, BOATS, 'b'], [0.08, 0.08, 6, 4, '#ead9b0', 'h'], [0.08, 0.08, 10, 4, '#f3e3bd', 'h'], [0.08, 0.1, 14, 4, '#fff3d0', 'h'], [0.08, 0.115, 18, 0.7, '#8a5a3c'], [0.08, 0.006, 18, 8, '#4b4b4f'],
        [0.3, 0.01, 6, 15, '#3a2f2a'], [-0.14, 0.01, 6, 15, '#3a2f2a'], [0.3, 0.05, 17, 0.7, '#3a2f2a'], [-0.14, 0.05, 17, 0.7, '#3a2f2a']] },
    liner: { side: '#f3e8cf', trim: '#1d4f55', deck: 9, funnel: [0.1, -0.1],
      rig: [[0.38, 29, 0.49, 12], [0.38, 29, 0.1, 30], [0.1, 30, -0.1, 30], [-0.1, 30, -0.38, 29], [-0.38, 29, -0.49, 11]], parts: [
        [0, 0.68, 9, 3.6, '#e0d0a6', 'h'], [0, 0.7, 12.4, 0.6, '#fff8e2'], [0.01, 0.56, 13, 3.6, '#f3e3bd', 'h'], [0.01, 0.58, 16.4, 0.6, '#8a5a3c'], [0.19, 0.12, 17, 3.6, '#fff3d0', 'h'], [0.19, 0.14, 20.4, 0.6, '#8a5a3c'],
        [0.01, 0.06, 17, 3, '#e0d0a6', 'h'], [-0.2, 0.05, 17, 2.2, '#c3b795', 'k'],
        [0.1, 0.048, 17, 13, '#e59d3c', 'f'], [-0.1, 0.048, 17, 13, '#e59d3c', 'f'], [0.1, 0.048, 24, 1.4, '#f3e8cf', 'f'], [-0.1, 0.048, 24, 1.4, '#f3e8cf', 'f'], [0.1, 0.048, 27, 3, '#1d2b2e', 'f'], [-0.1, 0.048, 27, 3, '#1d2b2e', 'f'],
        ...[0.12, 0.05, -0.02, -0.09, -0.16, -0.23].map((x) => [x, 0.042, 17.2, 2, BOATS, 'b']),
        [0.38, 0.01, 9, 20, WOOD], [-0.38, 0.01, 9, 20, WOOD], [0.38, 0.05, 23, 0.7, WOOD], [-0.38, 0.05, 23, 0.7, WOOD], [0.41, 0.06, 9, 1.4, '#a08a5b', 'k'], [-0.41, 0.06, 9, 1.4, '#a08a5b', 'k'], [-0.43, 0.12, 10.4, 1.4, '#c3b795', 'r']] },
    escort: { side: '#5d6f72', trim: '#39484b', deck: 5, funnel: [-0.1],
      rig: [[0.08, 27, 0.47, 8], [0.08, 27, -0.3, 9], [0.08, 27, -0.48, 6]], parts: [
        [0.13, 0.17, 5, 3.5, '#8a9b98', 'h'], [0.13, 0.14, 8.5, 3.5, '#9aaaa4', 'h'], [0.14, 0.1, 12, 3.4, '#b6c4ba', 'h'], [0.14, 0.12, 15.2, 0.7, '#39484b'], [0.12, 0.08, 16, 1.2, '#8a9b98', 'r'],
        [-0.1, 0.085, 5, 11, '#6f8180', 'f'], [-0.1, 0.085, 12, 1.2, '#a5382b', 'f'], [-0.1, 0.085, 14, 2, '#2a2f30', 'f'], [0.0, 0.05, 5, 2.5, '#7b8c89', 'k'],
        [0.08, 0.012, 12, 15, '#39484b'], [0.08, 0.08, 20, 0.8, '#39484b'], [0.08, 0.035, 24, 1.6, '#8a9b98'], [0.09, 0.03, 26, 2.4, '#ffd27a'],
        [-0.2, 0.05, 5.4, 1.8, BOATS, 'b'], [-0.3, 0.12, 5, 2.6, '#8a9b98', 'h'], [0.31, 0.06, 5, 3.2, '#8a9b98', 'g'], [-0.3, 0.05, 7.6, 2.6, '#8a9b98', 'g'], [-0.43, 0.05, 5, 1.6, '#39484b', 'k'], [-0.43, 0.12, 5, 2, '#c3cfc6', 'r'], [0.41, 0.1, 7, 1.6, '#c3cfc6', 'r']] },
  };
  // U-Boot eines Mitspielers, zu erkennen am farbigen Turm. mast: nur das Periskop über Wasser
  const submarine = (color) => ({ side: '#5e7a74', trim: '#b6c8b6', deck: 4, funnel: [], sub: true, rig: [[0.06, 11, 0.47, 4], [0, 11, -0.46, 4]], parts: [
    [0.03, 0.2, 4, 1.6, '#8ea79b'], [0.03, 0.17, 4, 7, color, 't'], [0.03, 0.17, 6.5, 1.5, '#f3e8cf', 't'], [0.02, 0.12, 11, 1.5, '#c3cfc6', 'r'],
    [0.05, 0.018, 11, 6, '#39484b'], [0.057, 0.03, 16.4, 0.9, '#39484b'], [0.02, 0.014, 11, 3.5, '#5e7a74'], [0.24, 0.05, 4, 2.2, '#39484b', 'g'], [-0.42, 0.04, 4, 2, '#39484b']] });
  SHIPS.mast = { side: '#cfe3d2', trim: '#cfe3d2', deck: 0.5, funnel: [], rig: [], parts: [[0, 0.3, 0, 5, '#39484b'], [0.1, 0.5, 5, 1.6, '#12262a'], [0.28, 0.14, 5.3, 1, '#8fd0c4']] };

  // Ein Bauteil mit Licht oben, Schatten hinten und Einzelheiten je nach Größe. px: Pixel pro Meter
  function part(g, x, y, w, h, c, style, px, dir) {
    const light = shade(c, 0.35), dark = shade(c, -0.3);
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
    if (style === 'g') { const reach = w * 1.2; rect(g, dir > 0 ? x + w : x - reach, y + h * 0.25, reach, Math.max(1, 0.7 * px), dark); }
    if (w < 4 || h < 3) return;
    if (style === 'f') { rect(g, x, y, w * 0.25, h, light); rect(g, x + w * 0.68, y, w * 0.32 + 0.5, h, dark); return; }
    rect(g, x, y, w, 1, light); rect(g, x + w - Math.max(1, w * 0.06), y + 1, Math.max(1, w * 0.06), h - 1, dark);
    if (style) rect(g, x, y + h - 1, w, 1, dark);
    if (style === 'k' && w > 7) for (let i = 1; i < 4; i++) rect(g, x + (w * i) / 4, y + 1, 1, h - 1, dark);
    if (style === 'h') {
      const size = Math.max(1, Math.round(1.1 * px)), gap = Math.max(3, Math.round(2.9 * px)), n = Math.floor((w - 2) / gap);
      const left = x + Math.round((w - n * gap + gap - size) / 2);
      for (let i = 0; i < n; i++) {
        const lit = hash(i * 3 + rgb(c)[2]) > 0.45;
        rect(g, left + i * gap, y + h * 0.3, size, size * 1.2, lit ? C.lamp : '#33505a');
        if (size > 2) rect(g, left + i * gap, y + h * 0.3, size, 1, lit ? '#fff0bf' : '#5f8a90');
      }
    }
  }

  // x: Mitte, y: Wasserlinie, scale: Pixel pro Meter, aspect: Kurs relativ zur Blickrichtung
  function ship(g, kind, length, x, y, scale, aspect, time) {
    x = Math.round(x); y = Math.round(y);
    const m = SHIPS[kind], sin = Math.sin(aspect * Math.PI / 180), dir = sin >= 0 ? 1 : -1;
    const beam = length * 0.15, w = Math.max(3, Math.round(Math.max(Math.abs(sin) * length, beam) * scale));
    const deck = Math.max(1, Math.round(m.deck * scale)), side = Math.abs(sin) * length > beam;
    for (const f of m.funnel) for (let i = 0; i < 14; i++) {
      const t = ((time * 0.09 + i / 14) % 1), r = (0.9 + t * 4.2) * scale;
      if (r < 0.6 && i % 3) continue;
      const sx = x + dir * f * w - dir * t * 44 * scale, sy = y - (30 + t * 20 + Math.sin(i * 4 + time * 0.4) * 2 * t) * scale;
      g.globalAlpha = 0.5 * (1 - t);
      disc(g, sx, sy, r, '#4c4a5e');
      if (r > 2) disc(g, sx - r * 0.25, sy - r * 0.35, r * 0.5, '#7d7488');
    }
    if (side && scale > 0.35) { g.globalAlpha = 0.55; for (const [a, ha, b, hb] of m.rig) line(g, x + dir * a * w, y - ha * scale, x + dir * b * w, y - hb * scale, '#3a3f45'); }
    g.globalAlpha = 1;
    for (const [px, pw, py, ph, c, style] of m.parts) {
      const cw = Math.max(1, Math.round((side ? pw : Math.min(0.8, pw * 4)) * w)), ch = Math.max(1, Math.round(ph * scale));
      part(g, x + Math.round((side ? dir * px : 0) * w - cw / 2), y - Math.round(py * scale) - ch, cw, ch, c, side || style !== 'g' ? style : '', scale, dir);
    }
    // Vor- und Achterschiff liegen etwas höher als das Deck
    if (side && !m.sub && m.deck > 2) for (const [at, wide, high] of [[1, 0.14, 2.6], [-1, 0.1, 1.6]]) {
      const cw = Math.round(w * wide), h = Math.max(1, Math.round(high * scale)), left = dir * at > 0 ? x + Math.round(w / 2) - cw : x - Math.round(w / 2);
      rect(g, left, y - deck - h, cw, h + 1, m.side); rect(g, left, y - deck - h, cw, 1, shade(m.side, 0.35));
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
    if (side && m.deck > 2 && !m.sub && scale > 0.5) { // Flagge am Heck
      const fx = x - dir * w * 0.485, fy = y - deck - 7 * scale, fw = Math.max(3, Math.round(4.5 * scale)), fh = Math.max(2, Math.round(2.6 * scale));
      rect(g, fx, fy, 1, 6 * scale, WOOD);
      for (let i = 0; i < fw; i++) rect(g, fx - dir * (i + 1), fy + Math.sin(i * 0.9 - time * 5) * 0.35 * scale, 1, fh, i > fw * 0.35 && i < fw * 0.65 ? C.bone : C.redLight);
    }
    // Bugwelle und Schaum an der Wasserlinie
    rect(g, x - w / 2 - 2 * scale, y - 1, w + 4 * scale, 1, C.foam);
    if (side && scale > 0.4 && m.deck > 2) {
      const front = x + dir * (w * (m.sub ? 0.48 : 0.45));
      for (let i = 0; i < 7; i++) rect(g, front - dir * i * 1.3 * scale, y - 1 - (2.2 - i * 0.3) * scale * (0.8 + 0.2 * Math.sin(time * 4 + i)), 1.4 * scale, Math.max(1, (2.2 - i * 0.3) * scale), i % 3 ? C.foam : C.bone);
    }
  }

  // Treffer: erst Wassersäule, dann Schaum, Rauch und zwei Rettungsboote
  function sinking(g, x, y, scale, age) {
    if (age < 4) {
      const h = Math.sin((age / 4) * Math.PI) * 45 * scale;
      for (let i = -7; i <= 7; i++) {
        const top = h * (1 - Math.abs(i) * 0.1) * (0.8 + 0.25 * hash(i + 20));
        rect(g, x + i * 1.5 * scale, y - top, 1.5 * scale, top, i % 2 ? C.foam : i % 3 ? '#a9cbbd' : C.bone);
      }
      for (let i = 0; i < 22; i++) rect(g, x + (hash(i) - 0.5) * age * 26 * scale, y - h * (0.4 + 0.8 * hash(i + 50)), scale, scale, C.bone);
    }
    for (let i = 0; i < 22; i++) rect(g, x + (hash(i + 7) - 0.5) * 120 * scale + Math.sin(age + i) * scale, y + hash(i + 30) * 5 * scale, (2 + hash(i) * 5) * scale, Math.max(1, 0.5 * scale), i % 3 ? C.foam : C.bone);
    for (let i = 0; i < 6; i++) rect(g, x + (hash(i + 90) - 0.5) * 90 * scale, y + (1 + Math.sin(age * 1.5 + i) * 0.4) * scale, 3 * scale, scale, i % 2 ? WOOD : '#a08a5b');
    for (let i = 0; i < 12; i++) {
      const k = (age * 0.1 + i / 12) % 1, r = (2 + k * 6) * scale, sx = x + (i - 6) * 3 * scale - k * 22 * scale, sy = y - k * 62 * scale - r;
      g.globalAlpha = 0.6 * (1 - k); disc(g, sx, sy, r, '#3f3d50'); disc(g, sx - r * 0.25, sy - r * 0.3, r * 0.5, k < 0.18 ? '#e59d3c' : '#6d6678');
    }
    g.globalAlpha = 1;
    if (age > 5) for (const side of [-1, 1]) {
      const bx = x + side * (45 + age * 1.5) * scale;
      rect(g, bx - 5 * scale, y - 2 * scale, 10 * scale, scale, C.bone); rect(g, bx - 4.4 * scale, y - 1.2 * scale, 8.8 * scale, 1.4 * scale, C.redLight);
      for (let i = -1; i <= 1; i++) { rect(g, bx + (i * 2.6 - 0.6) * scale, y - 3.6 * scale, 1.3 * scale, 1.7 * scale, i ? '#2f6a6c' : '#e59d3c'); rect(g, bx + (i * 2.6 - 0.5) * scale, y - 4.6 * scale, scale, scale, '#e8b48c'); }
    }
  }

  // Schnittbild des eigenen Boots, 264 × 92 Pixel, Wasserlinie aufgetaucht bei y = 54
  const BOAT = { w: 264, h: 92, water: 54 };
  const CX = 136, CY = 62;
  const ROOMS = [[-92, 40, '#6b3a2c'], [-50, 38, '#7a5230'], [-10, 48, '#3d5a52'], [40, 34, '#6d5a33'], [76, 26, '#57443a']];
  // Alles Unbewegte wird nur einmal gezeichnet
  let hullLayer = null;
  function drawHull() {
    const c = layer(BOAT.w, BOAT.h), g = c.getContext('2d'), steel = '#a9a08a', shadow = shade(C.hull, -0.25);
    const row = (y) => { const v = 1 - Math.pow(Math.abs(y) / 24, 2.4); return [116 * Math.pow(v, 0.6), 120 * Math.pow(v, 0.35)]; };
    line(g, CX - 26, 30, 22, 50, C.hullDark); line(g, CX + 24, 30, CX + 108, 47, C.hullDark); // Drahtseile
    // Turm
    for (let i = 0; i < 20; i++) {
      const cut = i < 3 ? 3 - i : 0, left = CX - 28 + cut, wide = 54 - cut * 2 + Math.round(i * 0.3);
      rect(g, left, 26 + i, wide, 1, i ? C.hull : C.hullLight); rect(g, left, 26 + i, 2, 1, C.hullLight); rect(g, left + wide - 9, 26 + i, 9, 1, shadow);
      for (let x = 0; x < 6; x++) if (BAYER[(i % 4) * 4 + x % 4] / 16 < x / 6) rect(g, left + wide - 15 + x, 26 + i, 1, 1, shadow);
    }
    rect(g, CX - 28, 35, 57, 4, C.red); rect(g, CX - 28, 38, 57, 1, C.redDark); rect(g, CX + 20, 35, 9, 4, C.redDark);
    text(g, 'U7', CX - 12, 28, C.bone); for (let x = -26; x < 26; x += 5) rect(g, CX + x, 41, 1, 1, C.hullDark);
    for (const x of [4, 12, 20]) { rect(g, CX + x, 29, 5, 4, C.ink); rect(g, CX + x + 1, 30, 3, 2, C.lamp); rect(g, CX + x + 1, 30, 1, 1, '#fff0bf'); }
    rect(g, CX - 25, 20, 1, 6, C.boneDark); rect(g, CX - 18, 20, 1, 6, C.boneDark); rect(g, CX + 14, 20, 1, 6, C.boneDark); rect(g, CX - 25, 20, 8, 1, C.bone); rect(g, CX - 25, 23, 8, 1, C.boneDark); rect(g, CX + 2, 20, 13, 1, C.bone); rect(g, CX + 2, 23, 13, 1, C.boneDark); rect(g, CX + 2, 20, 1, 6, C.boneDark);
    rect(g, CX + 24, 18, 1, 24, C.bone); rect(g, CX + 22, 18, 5, 1, C.boneDark);
    // Ruder und Schraubenwelle
    for (const y of [47, 68]) { rect(g, 12, y, 24, 8, C.redDark); rect(g, 12, y, 24, 1, C.red); rect(g, 12, y + 7, 24, 1, shade(C.redDark, -0.3)); rect(g, 19, y, 1, 8, shade(C.redDark, -0.3)); }
    rect(g, 14, CY - 2, 8, 4, C.boneDark); rect(g, 14, CY - 2, 8, 1, C.bone);
    // Rumpf mit Plattenstößen, Nieten und Wasserpass
    for (let y = -21; y <= 22; y++) {
      const [half, nose] = row(y), left = Math.round(CX - half), wide = Math.round(half + nose);
      rect(g, left, CY + y, wide, 1, y < -17 ? C.hullLight : y < 4 ? C.hull : y < 8 ? C.bone : y < 18 ? C.red : C.redDark);
      for (let x = 0; x < wide; x++) {
        const b = BAYER[((y + 24) % 4) * 4 + (x % 4)] / 16;
        if (y >= -17 && y < -11 && b > (y + 17) / 6) rect(g, left + x, CY + y, 1, 1, C.hullLight);
        else if (y >= -2 && y < 4 && b < (y + 2) / 8) rect(g, left + x, CY + y, 1, 1, shadow);
        else if (y >= 13 && y < 18 && b < (y - 12) / 6) rect(g, left + x, CY + y, 1, 1, C.redDark);
        else if (y === 8 && b > 0.5) rect(g, left + x, CY + y, 1, 1, C.redLight);
      }
      for (const x of [-104, 106]) if (x > -half && x < nose - 2 && y > -16 && y < 18) rect(g, CX + x, CY + y, 1, 1, y < 4 ? C.hullDark : C.redDark);
    }
    for (let x = -72; x < 90; x += 2) if (Math.abs(x) < 72 || x > 0) rect(g, CX + x, CY - 21, 1, 1, C.hullDark); // Deckplanken
    for (let x = -78; x <= 78; x += 7) rect(g, CX + x, CY - 16, 3, 1, C.hullDark); // Flutschlitze
    for (let x = -88; x <= 92; x += 6) rect(g, CX + x, CY + 16, 1, 1, C.redLight);
    rect(g, CX + 109, CY - 6, 7, 2, C.hullDark); rect(g, CX + 109, CY, 7, 2, C.hullDark); rect(g, CX + 105, CY - 13, 2, 3, C.ink); rect(g, CX + 103, CY - 11, 6, 1, C.ink);
    // Innenräume
    for (const [x, w, color] of ROOMS) {
      const l = CX + x + 2, t = CY - 10, iw = w - 4;
      rect(g, CX + x, CY - 12, w, 26, C.ink); rect(g, l, t, iw, 22, color); rect(g, CX + x + 1, CY - 12, w - 2, 1, C.hullDark);
      const warm = shade(color, 0.22), deep = shade(color, -0.3);
      for (let j = 0; j < 20; j++) for (let i = 0; i < iw; i++) {
        const lit = 1.15 - Math.hypot((i - iw / 2) / (iw * 0.55), j / 17), b = BAYER[(j % 4) * 4 + (i % 4)] / 16;
        if (lit > 0.25 + b * 0.7) rect(g, l + i, t + j, 1, 1, warm); else if (lit < -b * 0.7) rect(g, l + i, t + j, 1, 1, deep);
      }
      rect(g, l, t + 1, iw, 1, '#8d8468'); rect(g, l, t + 3, iw, 1, deep); // Rohre
      for (let i = 4; i < iw; i += 9) rect(g, l + i, t, 1, 4, C.ink);
      rect(g, l + iw / 2 - 2, t, 4, 1, C.ink); rect(g, l + iw / 2 - 2, t + 1, 4, 2, C.lamp); rect(g, l + iw / 2 - 1, t + 1, 2, 1, '#fff0bf');
      rect(g, l, CY + 11, iw, 1, '#5b4c3e'); for (let i = 0; i < iw; i += 3) rect(g, l + i, CY + 12, 1, 1, '#2b2320');
    }
    const gauge = (x, y, color) => { rect(g, CX + x, CY + y, 4, 4, C.ink); rect(g, CX + x + 1, CY + y, 2, 4, C.bone); rect(g, CX + x, CY + y + 1, 4, 2, C.bone); rect(g, CX + x + 1, CY + y + 1, 1, 1, color); };
    // Maschinenraum
    for (let i = 0; i < 3; i++) {
      const x = CX - 87 + i * 11;
      rect(g, x, CY + 1, 9, 10, steel); rect(g, x, CY + 1, 9, 1, C.bone); rect(g, x + 7, CY + 2, 2, 9, '#7a725f'); rect(g, x + 1, CY + 4, 5, 3, '#4d473b'); rect(g, x + 2, CY + 5, 1, 1, C.lamp); rect(g, x + 1, CY + 9, 6, 1, '#7a725f');
    }
    gauge(-86, -4, C.red); gauge(-80, -4, C.red); rect(g, CX - 58, CY - 4, 3, 15, '#7a725f'); rect(g, CX - 58, CY - 4, 1, 15, steel);
    // Messe mit Batterie, Herd und Töpfen
    rect(g, CX - 47, CY + 2, 14, 9, '#3b3226'); rect(g, CX - 47, CY + 2, 14, 1, steel); rect(g, CX - 45, CY, 2, 2, C.red); rect(g, CX - 38, CY, 2, 2, C.sea1);
    gauge(-46, -5, C.red); rect(g, CX - 20, CY + 3, 6, 8, '#2f3b3c'); rect(g, CX - 20, CY + 3, 6, 1, steel); rect(g, CX - 18, CY + 6, 2, 2, '#ff9a5c'); rect(g, CX - 19, CY, 4, 3, '#8d9a94'); rect(g, CX - 20, CY + 1, 1, 1, '#8d9a94');
    for (let i = 0; i < 3; i++) { rect(g, CX - 33 + i * 5, CY - 6, 1, 2, C.ink); rect(g, CX - 34 + i * 5, CY - 4, 3, 2, i % 2 ? C.redLight : steel); }
    // Zentrale: Sehrohrschacht, Leiter, Kartentisch, Ventile
    rect(g, CX - 2, CY - 10, 4, 14, C.hullLight); rect(g, CX - 2, CY - 10, 1, 14, C.bone); rect(g, CX + 1, CY - 10, 1, 14, C.hullDark); rect(g, CX - 5, CY + 2, 10, 2, C.ink); rect(g, CX - 5, CY + 1, 2, 1, C.lamp); rect(g, CX + 3, CY + 1, 2, 1, C.lamp);
    rect(g, CX + 14, CY - 10, 1, 21, C.boneDark); rect(g, CX + 18, CY - 10, 1, 21, C.boneDark); for (let y = -8; y < 11; y += 3) rect(g, CX + 14, CY + y, 5, 1, C.boneDark);
    rect(g, CX + 27, CY + 2, 9, 2, '#8a5a3c'); rect(g, CX + 28, CY + 1, 7, 1, C.paper); rect(g, CX + 28, CY + 4, 1, 7, '#5b3a26'); rect(g, CX + 34, CY + 4, 1, 7, '#5b3a26'); gauge(28, -6, C.red); gauge(33, -6, C.sea1);
    rect(g, CX - 7, CY - 5, 1, 4, C.red); rect(g, CX - 8, CY - 4, 3, 1, C.red); rect(g, CX - 8, CY + 5, 4, 6, '#23393a');
    // Schlafraum mit Kojen und Spind
    for (const y of [-3, 5]) { rect(g, CX + 43, CY + y + 3, 20, 1, '#3b2a1c'); rect(g, CX + 43, CY + y + 1, 20, 2, y < 0 ? C.redLight : C.sea1); rect(g, CX + 43, CY + y, 4, 2, C.bone); }
    rect(g, CX + 46, CY - 5, 3, 3, '#e8b48c'); rect(g, CX + 49, CY - 4, 11, 2, shade(C.redLight, 0.2)); // Freiwache
    rect(g, CX + 43, CY - 4, 1, 15, '#3b2a1c'); rect(g, CX + 62, CY - 4, 1, 15, '#3b2a1c'); rect(g, CX + 66, CY - 6, 5, 4, C.ink); rect(g, CX + 67, CY - 5, 3, 2, '#e59d86');
    // Bugraum mit Torpedos
    for (const y of [-4, 2, 7]) { rect(g, CX + 80, CY + y, 17, 3, steel); rect(g, CX + 80, CY + y, 17, 1, C.bone); rect(g, CX + 95, CY + y, 3, 3, C.red); rect(g, CX + 78, CY + y - 1, 2, 5, C.hullDark); rect(g, CX + 86, CY + y, 1, 3, '#7a725f'); }
    return c;
  }
  // Ein Matrose, 6 × 14 Pixel
  function sailor(g, x, y, shirt, hat, left, step) {
    x = Math.round(x);
    const skin = '#e8b48c', leg = step ? 1 : 0;
    rect(g, x + 1, y, 4, 2, hat); rect(g, left ? x : x + 1, y + 1, 5, 1, shade(hat, -0.3));
    rect(g, x + 1, y + 2, 4, 3, skin); rect(g, left ? x + 1 : x + 4, y + 3, 1, 1, C.ink); rect(g, left ? x + 4 : x + 1, y + 2, 1, 3, shade(skin, -0.25));
    rect(g, x, y + 5, 6, 5, shirt); rect(g, x, y + 5, 6, 1, shade(shirt, 0.3)); rect(g, left ? x + 5 : x, y + 6, 1, 4, shade(shirt, -0.3)); rect(g, left ? x : x + 5, y + 9, 1, 1, skin);
    rect(g, x + 1 - leg, y + 10, 2, 4, '#22303a'); rect(g, x + 3 + leg, y + 10, 2, 4, C.ink);
  }
  function boat(g, ox, oy, time, spinning, mast, battery) {
    ox = Math.round(ox); oy = Math.round(oy);
    const cy = oy + CY, cx = ox + CX;
    if (mast) {
      rect(g, cx - 13, oy + 28 - mast, 4, 12 + mast, C.hullDark); rect(g, cx - 13, oy + 28 - mast, 1, 12 + mast, C.hullLight);
      rect(g, cx - 14, oy + 25 - mast, 9, 5, C.hullLight); rect(g, cx - 14, oy + 29 - mast, 9, 1, C.hullDark); rect(g, cx - 6, oy + 26 - mast, 2, 3, '#8fd0c4');
    }
    hullLayer ||= drawHull();
    g.drawImage(hullLayer, ox, oy);
    // Kolben, Batterieanzeige, Tiefenrudergänger-Lampen
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const up = spinning ? Math.round(1.5 + 1.5 * Math.sin(time * 14 + i * 2 + j * 3)) : 0;
      rect(g, cx - 86 + i * 11 + j * 4, cy - 3 + up, 3, 4 - up, C.redLight); rect(g, cx - 86 + i * 11 + j * 4, cy - 3 + up, 3, 1, '#e88a6c');
    }
    rect(g, cx - 45, cy + 5, 10, 3, C.ink); rect(g, cx - 45, cy + 5, Math.max(1, 10 * battery), 3, battery < 0.2 ? '#ff7a5c' : C.lamp);
    for (let i = 0; i < 2; i++) rect(g, cx - 7 + i * 2, cy + 7, 1, 1, Math.floor(time * 1.5 + i) % 3 ? '#8fd0c4' : C.red);
    const crew = [[-62, 10, '#2f6a6c', '#3a2a20'], [-28, 10, '#c9553f', '#e0b060'], [7, 5, '#f3e8cf', '#f3e8cf'], [20, 1, '#2f6a6c', '#8c4a2a'], [66, 3, '#e59d3c', '#2b2320']];
    crew.forEach(([x, walk, shirt, hat], i) => {
      const a = time * 0.5 + i * 2, going = walk > 3 && Math.abs(Math.cos(a)) > 0.3;
      sailor(g, cx + x + Math.sin(a) * walk / 2, cy - 3, shirt, hat, Math.cos(a) < 0, going && Math.floor(time * 4) % 2);
    });
    const blade = spinning ? [14, 8, 2, 8][Math.floor(time * 12) % 4] : 14;
    rect(g, ox + 10, cy - blade, 4, blade * 2, C.lamp); rect(g, ox + 10, cy - blade, 1, blade * 2, '#fff0bf'); rect(g, ox + 13, cy - blade, 1, blade * 2, '#c08a3e'); rect(g, ox + 9, cy - 3, 6, 6, C.boneDark); rect(g, ox + 9, cy - 3, 6, 1, C.bone);
  }
  root.ART = { C, BAYER, BOAT, SHIPS, submarine, layer, rgb, hash, shade, rect, gradient, line, disc, text, cloud, ship, sinking, boat };
})(globalThis);
