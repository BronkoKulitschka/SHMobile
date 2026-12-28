// Szenenbilder für Tafeln, Porträts, Abzeichen und kleine Symbole für Knöpfe. Alles wird im Code gezeichnet.
(function (root) {
  const { C, BAYER, layer, rect, gradient, line, disc, text, cloud, shade, mix, hash } = ART;
  const cache = new Map();
  function still(key, w, h, draw) {
    const id = `${key}/${w}/${h}`;
    if (!cache.has(id)) { if (cache.size > 12) cache.clear(); const c = layer(w, h); draw(c.getContext('2d')); cache.set(id, c); }
    return cache.get(id);
  }
  const DUSK = [C.sea0, C.sea1, C.sea2, C.sea3], NIGHT = ['#3a5270', '#24455c', '#1a384c', '#122a3b'];
  function waves(g, W, y0, H, t, light) {
    for (let y = y0 + 2, r = 0; y < H; y += 2 + r * 0.35, r++) for (let i = 0; i < W / (9 + r * 2); i++) {
      const v = hash(i * 7 + r * 31), x = ((v * W * 1.2 + t * (2 + r * 0.5)) % (W * 1.1)) - 8;
      rect(g, x, y, 2 + v * (3 + r * 0.6), 1, v > 0.6 ? light[1] : light[0]);
    }
  }
  // Uferzeile mit Häusern, Speichern und Kran
  function town(k, W, water) {
    for (let x = 0; x < W; x++) { const h = 16 + 10 * Math.sin(x / 41 + 1) + 5 * Math.sin(x / 13); rect(k, x, water - 12 - h, 1, h + 12, '#6a5a72'); rect(k, x, water - 12 - h, 1, 1, '#8a7488'); if (hash(x) > 0.7) rect(k, x, water - 14 - h, 1, 3, '#5a4c66'); }
    let x = 6;
    for (let i = 0; x < W - 8; i++) {
      const w = 13 + Math.floor(hash(i) * 12), h = 12 + Math.floor(hash(i + 9) * 14), c = [C.red, '#d9cba6', C.sea1, '#c08a3e', C.bone, '#8a5a3c'][Math.floor(hash(i + 20) * 6)], y = water - 6;
      rect(k, x, y - h, w, h, c); rect(k, x + w - 3, y - h, 3, h, shade(c, -0.3)); rect(k, x, y - h, 1, h, shade(c, 0.3));
      for (let j = 0; j < w / 2 + 1; j++) rect(k, x - 1 + j, y - h - 1 - j * 0.8, w + 2 - j * 2, 1, j ? '#38313f' : '#6b5f72');
      for (let wy = y - h + 3; wy < y - 5; wy += 6) for (let wx = x + 2; wx < x + w - 4; wx += 5) { rect(k, wx, wy, 3, 4, hash(wx + wy) > 0.35 ? C.lamp : '#33505a'); rect(k, wx + 1, wy, 1, 4, shade(c, -0.2)); }
      if (hash(i + 31) > 0.5) rect(k, x + 3, y - h - 8, 3, 6, '#6b3a2c');
      x += w + (hash(i + 5) > 0.75 ? 9 : 1);
    }
    rect(k, 0, water - 6, W, 7, '#6e665f'); rect(k, 0, water - 6, W, 1, '#a79c8c'); for (let q = 4; q < W; q += 12) { rect(k, q, water - 5, 1, 6, '#4d4742'); rect(k, q + 5, water - 8, 2, 2, C.ink); }
  }
  function crane(k, x, y) {
    rect(k, x, y - 42, 3, 42, C.redDark); rect(k, x + 9, y - 42, 3, 42, C.redDark); for (let j = 0; j < 40; j += 8) { line(k, x + 1, y - j, x + 10, y - j - 8, C.red); line(k, x + 10, y - j, x + 1, y - j - 8, C.red); }
    line(k, x + 4, y - 42, x + 40, y - 62, C.redDark, 0, 2); line(k, x + 6, y - 58, x + 38, y - 62, C.red); line(k, x + 6, y - 42, x + 6, y - 58, C.redDark, 0, 2); rect(k, x - 1, y - 50, 9, 8, '#d9cba6'); rect(k, x + 3, y - 48, 4, 3, C.lamp); line(k, x + 38, y - 61, x + 38, y - 34, C.ink); rect(k, x + 34, y - 34, 9, 6, '#a08a5b');
  }
  const cheer = (g, x, y, i, t) => {
    const up = Math.sin(t * 6 + i * 2) > 0, coat = ['#2f6a6c', C.redLight, '#5d6f92', '#c08a3e', C.bone, '#6d5a7e'][i % 6], hat = ['#3a2a20', C.bone, '#e0b060', C.ink][i % 4], hop = Math.round(Math.abs(Math.sin(t * 5 + i * 1.3)) * 1.5);
    y -= hop; rect(g, x + 1, y - 13, 4, 3, '#e8b48c'); rect(g, x + 1, y - 14, 4, 1, hat); rect(g, x, y - 10, 6, 6, coat); rect(g, x, y - 10, 6, 1, shade(coat, 0.3)); rect(g, x + 1, y - 4, 1, 4, C.ink); rect(g, x + 4, y - 4, 1, 4, C.ink);
    if (up) { rect(g, x - 1, y - 14, 1, 5, coat); rect(g, x + 6, y - 14, 1, 5, coat); if (i % 3 === 0) { rect(g, x + 5, y - 18 - hop * 3, 4, 1, hat); rect(g, x + 6, y - 20 - hop * 3, 2, 2, hat); } } else { rect(g, x - 1, y - 10, 1, 5, coat); rect(g, x + 6, y - 10, 1, 5, coat); }
  };

  const KINDS = {
    harbour(g, W, H, t, info) {
      const water = Math.round(H * 0.66);
      g.drawImage(still('harbour', W, H, (k) => { gradient(k, 0, water, C.sky); disc(k, W * 0.2, water - 26, 13, C.sun); cloud(k, W * 0.45, 14, 90, 3); cloud(k, W * 0.85, 22, 64, 5); town(k, W, water); crane(k, Math.round(W * 0.62), water - 5); gradient(k, water, H - water, DUSK); }), 0, 0);
      for (let i = 0; i < W / 9; i++) { const x = hash(i) * W; rect(g, x, water + 2 + hash(i + 3) * 12, 1 + Math.sin(t * 2 + i) * 2, 1, i % 2 ? C.lamp : '#b98291'); }
      waves(g, W, water, H, t, ['#5d9790', C.foam]);
      const x = W * 0.4 + Math.sin(t * 0.15) * W * 0.05; ART.icon(g, info.type || 'standard', info.color || C.redLight, x, H - 8 + Math.round(Math.sin(t)), W * 0.42, t);
    },
    victory(g, W, H, t, info) {
      const water = Math.round(H * 0.74);
      g.drawImage(still('victory', W, H, (k) => { gradient(k, 0, water, ['#1d2b45', '#33406a', '#5d5f86', '#a07692', '#e59d86']); town(k, W, water); gradient(k, water, H - water, [C.sea1, C.sea2, C.sea3]); }), 0, 0);
      for (let i = 0; i < 5; i++) { // Feuerwerk
        const age = ((t * 0.55 + i * 0.37) % 1.4), n = Math.floor(t * 0.55 / 1.4 + i), x = W * (0.1 + 0.8 * hash(n + i * 5)), y = H * (0.12 + 0.2 * hash(n + i * 9)), c = [C.lamp, C.redLight, '#8fd0c4', C.bone, '#c48fc0'][i];
        if (age < 0.4) { rect(g, x, water - 20 - (water - 20 - y) * (age / 0.4), 1, 4, C.lamp); continue; }
        const q = age - 0.4; g.globalAlpha = Math.max(0, 1 - q); for (let j = 0; j < 22; j++) { const a = j / 22 * 6.28, r = Math.sqrt(q) * (13 + 7 * (j % 3)); rect(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85 + q * q * 9, 1 + (j % 3 === 0), 1, j % 4 ? c : '#fffbea'); } g.globalAlpha = 1;
      }
      for (let p = 0; p < 3; p++) for (let i = 0; i < W / 3; i++) { const u = (i % 28) / 28; if (i % 3 === 0) rect(g, i, water - 38 + Math.sin(u * 3.14) * 5 + p * 0, 0, 0, C.bone); }
      for (let i = 0; i < W; i += 7) { const u = (i % 84) / 84, y = water - 40 + Math.sin(u * 3.14) * 7; rect(g, i, y, 7, 1, C.boneDark); const c = [C.red, C.lamp, C.sea0, C.bone][(i / 7) % 4]; rect(g, i + 1, y + 1, 5, 2, c); rect(g, i + 2, y + 3, 3, 1, c); rect(g, i + 3, y + 4, 1, 1, c); }
      for (let i = 0; i < Math.floor(W / 11); i++) cheer(g, Math.round(4 + i * 11 + hash(i) * 4), water - 5, i, t);
      waves(g, W, water, H, t, ['#3b7675', C.foam]); ART.icon(g, info.type || 'standard', info.color || C.redLight, W * 0.5, H - 5, W * 0.5, t);
    },
    lost(g, W, H, t) {
      const water = Math.round(H * 0.5);
      g.drawImage(still('lost', W, H, (k) => { gradient(k, 0, water, ['#0e1630', '#16213f', '#22305a', '#31426e', '#4a5e86']); for (let i = 0; i < 70; i++) rect(k, hash(i) * W, hash(i + 50) * water, 1, 1, i % 3 ? '#8f98b4' : C.sun); disc(k, W * 0.78, 20, 10, '#f3ecd2'); disc(k, W * 0.78 + 3, 21, 7, '#fffbea'); for (const [x, y, w, s] of [[0.3, 18, 80, 2], [0.62, 34, 100, 4]]) cloud(k, W * x, y, w, s, ['#7f8db0', '#5f6d95', '#465479', '#354263']); gradient(k, water, H - water, NIGHT); }), 0, 0);
      for (let i = 0; i < 22; i++) { const y = water + 2 + i * 2; rect(g, W * 0.78 - 6 + Math.sin(i + t) * (3 + i * 0.4), y, 5 + hash(i) * 9, 1, '#b9c6d8'); }
      waves(g, W, water, H, t, ['#41627c', '#7f9db0']);
      for (const [u, d, n] of [[0.24, 0.72, 4], [0.56, 0.84, 5], [0.42, 0.6, 3]]) { // Rettungsinseln
        const z = 0.7 + d * 0.9, x = Math.round(W * u + Math.sin(t * 0.4 + n) * 3), y = Math.round(water + (H - water) * d + Math.sin(t * 1.4 + n) * 1.5), w = Math.round(15 * z);
        for (let i = 0; i < n; i++) { const px = x - w + 4 + i * ((w * 2 - 8) / n); rect(g, px, y - 9 * z, 4, 6 * z, ['#2f6a6c', '#e59d3c', C.redLight][i % 3]); rect(g, px, y - 13 * z, 4, 4 * z, '#d9a680'); rect(g, px, y - 14 * z, 4, 2, i % 2 ? C.ink : C.boneDark); }
        rect(g, x - w, y - 4 * z, w * 2, 5 * z, '#e59d3c'); rect(g, x - w, y - 4 * z, w * 2, 1, C.lamp); rect(g, x - w + 1, y + z, w * 2 - 2, 1, '#8a5a3c'); rect(g, x - w - 3, y + z + 1, w * 2 + 6, 1, '#7f9db0');
        if (n === 5) { const glow = Math.floor(t * 3) % 2; rect(g, x + w - 5, y - 20 * z, 1, 9 * z, '#d9a680'); disc(g, x + w - 5, y - 21 * z, glow ? 3 : 2, '#ff7a5c'); disc(g, x + w - 5, y - 21 * z, 1, '#fffbea'); }
      }
      for (let i = 0; i < 9; i++) rect(g, hash(i + 70) * W + Math.sin(t + i) * 2, water + 6 + hash(i + 80) * (H - water - 8), 3 + i % 4, 1, i % 2 ? '#8a5a3c' : '#a08a5b');
    },
    convoy(g, W, H, t) {
      const water = Math.round(H * 0.6);
      g.drawImage(still('convoy', W, H, (k) => { gradient(k, 0, water, C.sky); disc(k, W * 0.72, water - 6, 18, '#fbdca4'); disc(k, W * 0.72, water - 6, 16, C.sun); for (const [x, y, w, s] of [[0.2, 20, 100, 1], [0.55, 12, 70, 6], [0.9, 26, 80, 2]]) cloud(k, W * x, y, w, s); gradient(k, water, H - water, ['#c98f82', ...DUSK]); }), 0, 0);
      waves(g, W, water, H, t, ['#5d9790', '#9cc2ae']);
      [['cargo', 110, 0.14, 0.62], ['ore', 150, 0.4, 0.55], ['liner', 120, 0.68, 0.66], ['tanker', 130, 0.92, 0.58]].forEach(([kind, length, u, k], i) => ART.ship(g, ART.SHIPS[kind] ? kind : 'cargo', length, W * u + Math.sin(t * 0.1) * 4, water + 3 + i % 2 * 2, k * W / 320, 90, t + i * 3));
      ART.ship(g, 'escort', 70, W * 0.3, water + 15, W / 320, 90, t);
      const x = Math.round(W * 0.8), y = H - 12; rect(g, x, y - 24, 4, 26, C.hullDark); rect(g, x, y - 24, 1, 26, C.hullLight); rect(g, x - 7, y - 28, 11, 6, C.hullLight); rect(g, x - 7, y - 23, 11, 1, C.hullDark); rect(g, x - 9, y - 27, 2, 4, '#8fd0c4'); for (let i = -6; i < 7; i++) rect(g, x + i * 3, y + 2 + Math.abs(i) * 0.6, 3, 1, i % 2 ? C.foam : C.bone);
    },
    briefing(g, W, H, t) {
      g.drawImage(still('briefing', W, H, (k) => {
        for (let y = 0; y < H; y++) { const c = ['#6b4530', '#5f3d2b', '#744c35'][Math.floor(y / 13) % 3]; rect(k, 0, y, W, 1, y % 13 ? c : '#3d271c'); for (let i = 0; i < 9; i++) rect(k, hash(y * 9 + i) * W, y, 4 + hash(i + y) * 18, 1, shade(c, -0.12)); }
        const l = Math.round(W * 0.09), r = Math.round(W * 0.84), top = 9, low = H - 8;
        rect(k, l + 3, top + 4, r - l, low - top, '#2e1d15'); rect(k, l, top, r - l, low - top, C.paper); rect(k, l + 3, top + 3, r - l - 6, 1, C.coast); rect(k, l + 3, low - 4, r - l - 6, 1, C.coast); rect(k, l + 3, top + 3, 1, low - top - 6, C.coast); rect(k, r - 4, top + 3, 1, low - top - 6, C.coast);
        for (let x = l + 24; x < r - 4; x += 28) rect(k, x, top + 4, 1, low - top - 8, C.paper2); for (let y = top + 22; y < low - 4; y += 24) rect(k, l + 4, y, r - l - 8, 1, C.paper2);
        for (const [u, v, q, s] of [[0.16, 0.66, 17, 1], [0.44, 0.34, 21, 4], [0.76, 0.62, 18, 6], [0.62, 0.9, 11, 3]]) for (let y = -q * 1.4; y < q * 1.4; y++) for (let x = -q * 1.5; x < q * 1.5; x++) {
          const px = Math.round(l + (r - l) * u + x), py = Math.round(top + (low - top) * v + y), a = Math.atan2(y, x), e = Math.hypot(x, y * 1.25) / (q * (1 + 0.16 * Math.sin(3 * a + s) + 0.1 * Math.sin(5 * a + s * 2)));
          if (px < l + 4 || px > r - 5 || py < top + 4 || py > low - 5 || e > 1.22) continue;
          if (e > 1.05) { if ((px + py) % 2 && e < 1.2) rect(k, px, py, 1, 1, '#bcc3a0'); } else rect(k, px, py, 1, 1, e > 0.94 ? C.coast : BAYER[(py & 3) * 4 + (px & 3)] / 16 < (e - 0.2) * 0.8 && x > 0 ? C.land1 : C.land);
        }
        const at = (u, v) => [l + (r - l) * u, top + (low - top) * v], path = [at(0.24, 0.5), at(0.3, 0.24), at(0.58, 0.16), at(0.66, 0.42), at(0.52, 0.72)];
        for (let i = 1; i < path.length; i++) line(k, ...path[i - 1], ...path[i], C.red, 4, 2); const [ex, ey] = path[4]; line(k, ex - 4, ey - 4, ex + 4, ey + 4, C.red, 0, 2); line(k, ex - 4, ey + 4, ex + 4, ey - 4, C.red, 0, 2);
        const cx = r - 26, cy = top + 20; for (let a = 0; a < 360; a += 45) { const q = a % 90 ? 6 : 11, s = Math.sin(a / 57.3), d = -Math.cos(a / 57.3); line(k, cx, cy, cx + s * q, cy + d * q, a ? '#a8946a' : C.red, 0, a % 90 ? 1 : 2); }
        // Zirkel, Bleistift, Becher
        line(k, l + 44, low - 12, l + 58, low - 42, STEEL, 0, 2); line(k, l + 72, low - 14, l + 58, low - 42, STEEL, 0, 2); disc(k, l + 58, low - 43, 3, C.lamp); line(k, r - 46, low - 18, r - 10, low - 30, '#c08a3e', 0, 3); line(k, r - 49, low - 17, r - 46, low - 18, C.ink, 0, 2); line(k, r - 12, low - 29, r - 9, low - 30, C.redLight, 0, 3);
        const mx = Math.round(W * 0.92), my = Math.round(H * 0.66); disc(k, mx + 2, my + 3, 13, '#2e1d15'); disc(k, mx, my, 12, C.sea1); disc(k, mx - 1, my - 1, 11, C.sea0); disc(k, mx, my, 9, '#2b1a12'); disc(k, mx - 1, my - 1, 7, '#4a2d1e'); rect(k, mx + 10, my - 3, 7, 6, C.sea1); rect(k, mx + 12, my - 1, 3, 2, '#5f3d2b');
        // Lampenschein: außen gerastert dunkler
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot((x - W * 0.45) / (W * 0.62), (y - H * 0.4) / (H * 0.95)) > 0.62 + BAYER[(y & 3) * 4 + (x & 3)] / 16 * 0.45) rect(k, x, y, 1, 1, '#24160f');
      }), 0, 0);
      const mx = W * 0.92, my = H * 0.6; for (let i = 0; i < 6; i++) { const k = (t * 0.25 + i / 6) % 1; g.globalAlpha = 0.35 * (1 - k); disc(g, mx + Math.sin(k * 6 + i) * 3, my - k * 26, 1 + k * 2, C.bone); } g.globalAlpha = 1;
      const u = (t * 0.12) % 1, l = W * 0.09, r = W * 0.84; ART.planeTop && rect(g, l + (r - l) * (0.24 + 0.06 * u) - 1, 9 + (H - 17) * (0.5 - 0.26 * u) - 1, 4, 4, Math.floor(t * 3) % 2 ? C.lamp : C.ink);
    },
  };
  const STEEL = '#a9a08a';
  // Füllt eine Fläche mit einer Szene. info: { type, color } des eigenen Fahrzeugs
  function draw(g, W, H, kind, t = 0, info = {}) { (KINDS[kind] || KINDS.harbour)(g, W, H, t, info); rect(g, 0, 0, W, 2, '#5f1f19'); rect(g, 0, H - 2, W, 2, '#5f1f19'); rect(g, 0, 0, 2, H, '#5f1f19'); rect(g, W - 2, 0, 2, H, '#5f1f19'); rect(g, 2, 2, W - 4, 1, C.lamp); rect(g, 2, H - 3, W - 4, 1, '#c08a3e'); }

  // Offiziersporträt, 40 × 48 Pixel, je seed immer dieselbe Person
  function portrait(g, x, y, seed) {
    const h = (n) => hash(seed * 13.7 + n), pick = (list, n) => list[Math.floor(h(n) * list.length)];
    const skin = pick(['#f0c49c', '#e8b48c', '#c98f68', '#9a6748', '#6f4632'], 1), hair = pick(['#3a2a20', '#1d1a1c', '#8c4a2a', '#c9a35c', '#a9a29a'], 2), coat = pick(['#22334a', '#23423f', '#3a2f3f'], 3), dark = shade(skin, -0.22), glow = shade(skin, 0.25);
    rect(g, x, y, 40, 48, '#5f1f19'); rect(g, x + 1, y + 1, 38, 46, '#c08a3e'); rect(g, x + 1, y + 1, 38, 1, C.lamp); rect(g, x + 2, y + 2, 36, 44, pick(['#4f8a86', '#5d5f86', '#b98291', '#6d5a33'], 4));
    for (let j = 0; j < 44; j++) for (let i = 0; i < 36; i++) if (BAYER[(j & 3) * 4 + (i & 3)] / 16 < (i + j) / 95 - 0.15) rect(g, x + 2 + i, y + 2 + j, 1, 1, '#2b3a46');
    for (let j = 0; j < 12; j++) { const w = 13 + Math.min(4, j); rect(g, x + 20 - w, y + 34 + j, w * 2, 1, coat); rect(g, x + 20 - w, y + 34 + j, 2, 1, shade(coat, 0.25)); }
    rect(g, x + 16, y + 30, 8, 6, dark); for (let j = 0; j < 7; j++) rect(g, x + 20 - (4 - j * 0.5), y + 34 + j, 8 - j, 1, C.bone); rect(g, x + 19, y + 36, 2, 9, C.ink); rect(g, x + 13, y + 38, 1, 1, C.lamp); rect(g, x + 26, y + 38, 1, 1, C.lamp); rect(g, x + 13, y + 42, 1, 1, C.lamp); rect(g, x + 26, y + 42, 1, 1, C.lamp); rect(g, x + 5, y + 36, 6, 2, C.lamp); rect(g, x + 29, y + 36, 6, 2, '#c08a3e');
    if (h(5) > 0.6) { rect(g, x + 9, y + 15, 22, 17, hair); rect(g, x + 9, y + 15, 2, 17, shade(hair, 0.2)); } // längeres Haar
    for (let j = 0; j < 19; j++) { const w = j < 12 ? 9 : 9 - Math.floor((j - 11) * 0.7); rect(g, x + 20 - w, y + 14 + j, w * 2, 1, skin); rect(g, x + 20 + w - 3, y + 14 + j, 3, 1, dark); rect(g, x + 20 - w, y + 14 + j, 1, 1, glow); }
    rect(g, x + 10, y + 20, 1, 5, skin); rect(g, x + 29, y + 20, 1, 5, dark); rect(g, x + 11, y + 14, 2, 7, hair); rect(g, x + 27, y + 14, 2, 7, hair);
    for (const e of [15, 22]) { rect(g, x + e, y + 20, 4, 2, C.bone); rect(g, x + e + 1 + Math.round(h(6)), y + 20, 2, 2, pick(['#2f6a6c', '#3a2a20', '#4a6d92'], 7)); rect(g, x + e - 1, y + 18, 5, 1, hair); }
    rect(g, x + 19, y + 21, 2, 5, glow); rect(g, x + 21, y + 22, 1, 4, dark); rect(g, x + 17, y + 29, 6, 1, '#8c4438');
    const face = h(8); if (face > 0.66) { for (let j = 0; j < 7; j++) { const w = 8 - Math.floor(j * 0.6); rect(g, x + 20 - w, y + 27 + j, w * 2, 1, hair); } rect(g, x + 17, y + 29, 6, 1, '#c4705c'); rect(g, x + 13, y + 28, 2, 3, shade(hair, 0.2)); } else if (face > 0.45) rect(g, x + 16, y + 27, 8, 1, hair);
    if (h(9) > 0.75) { for (const e of [13, 21]) { rect(g, x + e, y + 19, 6, 1, C.ink); rect(g, x + e, y + 23, 6, 1, C.ink); rect(g, x + e, y + 19, 1, 5, C.ink); rect(g, x + e + 6, y + 19, 1, 5, C.ink); } }
    rect(g, x + 8, y + 7, 24, 6, C.bone); rect(g, x + 10, y + 5, 20, 2, C.bone); rect(g, x + 26, y + 6, 6, 7, C.boneDark); rect(g, x + 10, y + 12, 20, 3, coat); rect(g, x + 10, y + 12, 20, 1, C.lamp); rect(g, x + 9, y + 15, 22, 2, C.ink); rect(g, x + 11, y + 15, 14, 1, '#4b5a66'); rect(g, x + 18, y + 8, 4, 4, C.lamp); rect(g, x + 19, y + 9, 2, 2, C.redDark);
  }
  // Schulterklappe, 24 × 16 Pixel, level 0 bis 7
  function rank(g, x, y, level) {
    rect(g, x, y, 24, 16, '#c08a3e'); rect(g, x + 1, y + 1, 22, 14, '#1c2b40'); rect(g, x + 1, y + 1, 22, 1, '#33476a');
    const star = level >= 4, bars = star ? level - 3 : level;
    for (let i = 0; i < bars; i++) { rect(g, x + 4 + i * 4, y + 3, 2, 10, C.lamp); rect(g, x + 5 + i * 4, y + 3, 1, 10, '#c08a3e'); }
    if (star) { const cx = x + 19, cy = y + 8; rect(g, cx, cy - 3, 1, 7, C.lamp); rect(g, cx - 3, cy, 7, 1, C.lamp); rect(g, cx - 1, cy - 1, 3, 3, '#fff0bf'); }
    if (!level) rect(g, x + 10, y + 7, 4, 2, '#c08a3e');
  }
  // Orden am Band, 16 × 28 Pixel, n 0 bis 5
  function medal(g, x, y, n) {
    const [a, b, metal] = [[C.red, C.bone, '#c08a3e'], [C.sea1, C.lamp, '#c3cfc6'], ['#33476a', C.bone, C.lamp], [C.redDark, C.lamp, C.lamp], ['#4f5a2c', C.bone, '#c3cfc6'], [C.ink, C.redLight, C.lamp]][n % 6], dark = shade(metal, -0.35), cx = x + 8, cy = y + 20;
    for (let j = 0; j < 13; j++) { const w = j < 9 ? 5 : 5 - (j - 8); rect(g, cx - w, y + j, w * 2, 1, a); rect(g, cx - 1, y + j, 2, 1, b); if (w === 5) { rect(g, cx - 4, y + j, 1, 1, b); rect(g, cx + 3, y + j, 1, 1, b); } }
    if (n % 3 === 0) { disc(g, cx - 1, cy, 6, dark); disc(g, cx - 1, cy, 5, metal); } else if (n % 3 === 1) { for (let i = -7; i <= 6; i++) { const h = 6 - Math.abs(i + 0.5) * 0.85; rect(g, cx + i, cy - h, 1, h * 2, metal); rect(g, cx - h, cy + i, h * 2, 1, metal); } } else { rect(g, cx - 2, cy - 7, 4, 14, metal); rect(g, cx - 7, cy - 2, 14, 4, metal); rect(g, cx - 5, cy - 5, 10, 10, dark); rect(g, cx - 4, cy - 4, 8, 8, metal); }
    rect(g, cx - 1, cy - 3, 1, 7, dark); rect(g, cx - 3, cy + 2, 5, 1, dark); rect(g, cx - 3, cy - 2, 5, 1, dark); rect(g, cx - 5, cy - 3, 1, 3, '#fffbea');
  }

  // --- Symbole für Knöpfe: 12 × 12 Raster, als Maske in Schriftfarbe (style.css) ---
  const ICONS = {
    control: '.....##..... .....#...... ...#####.... ...#####.... .##########. ############ #.##.##.#### ############ .##########. ............ .#..##..##.. #.##..##..##',
    sea: '....####.... ..##....##.. .#...##...#. .#...##...#. #...####...# #..##..##..# #...####...# #....##....# .#...##...#. .#........#. ..##....##.. ....####....',
    look: '..#######... ..########.. ..#######... .....###.... .....###.... .....###.... .....###.... .....###.... .....###.... ...#######.. ##..###...## ..##....##..',
    radio: '....####.... ..##....##.. .#........#. .#........#. #..........# #..........# ###......### ###......### ###......### ###......### .##......##. ............',
    engine: '..#..##..#.. .##.####.##. .##########. ..###..###.. .##......##. ###......### ###......### .##......##. ..###..###.. .##########. .##.####.##. ..#..##..#..',
    fire: '............ ............ #..........  ##.########. .###########  ############ ############ .########### ##.########. #........... ............ ............',
    sonar: '....####.... ..##....##.. .#........#. #...####...# ...#....#... ............ .....##..... ....####.... .....##..... .....##..... ....####.... ...######...',
    plane: '.....##..... .....##..... .....##..... ############ ############ .....##..... .....##..... .....##..... .....##..... ...######... ...######... .....##.....',
    bomb: '..########.. ..########.. ..#......#.. ..########.. ..########.. ..########.. ..########.. ..#......#.. ..########.. ..########.. ............ .#..#..#..#.',
  };
  for (const [name, art] of Object.entries(ICONS)) {
    const c = layer(12, 12), g = c.getContext('2d'); g.fillStyle = '#000';
    art.split(/\s+/).forEach((row, y) => [...row].forEach((q, x) => { if (q === '#') g.fillRect(x, y, 1, 1); }));
    document.documentElement.style.setProperty('--icon-' + name, `url(${c.toDataURL()})`);
  }
  root.SCENES = { draw, portrait, rank, medal, kinds: Object.keys(KINDS) };
})(globalThis);
