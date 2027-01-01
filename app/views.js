// Die Ansichten: Übersicht (control), Karte, Periskop. Jede zeichnet auf eine niedrig aufgelöste Fläche.
(function (root) {
  const { C, BAYER, layer, rect, gradient, line, disc, text, cloud, streak, puff, halo, tinted, shade, mix, hash } = ART;
  const RAD = Math.PI / 180;
  const cache = {};
  function cached(key, w, h, draw, variant = '') {
    const id = `${w}x${h}${variant}`;
    if (!cache[key] || cache[key].id !== id) { const c = layer(w, h); draw(c.getContext('2d'), w, h); cache[key] = { id, c }; }
    return cache[key].c;
  }

  // --- Tageszeit und Wetter: folgen nur der Bordzeit, deshalb sehen in der Arcade-Runde alle dasselbe
  const DAY = 3600;
  const HOURS = [ // [Anteil des Tages, Himmel, See, Wolken, Sterne, Abdunklung, Sonnenhöhe]
    [0, C.sky, ['#c98f82', C.sea0, C.sea1, C.sea2, C.sea3], ['#f6cfae', '#e2ab9c', '#c48f98', '#a87c90'], 0, 0, 0],
    [0.12, ['#2b3358', '#4a4a78', '#7a5f86', '#b07a86', '#d99a80'], ['#9a7480', '#3f6f75', '#28595f', '#1a444c', '#11323b'], ['#c99a9a', '#a87c90', '#7d6688', '#5f5579'], 0.4, 0.1, -0.2],
    [0.25, ['#0e1630', '#16213f', '#22305a', '#31426e', '#4a5e86'], ['#4a6282', '#2a4d64', '#1d3d52', '#142e40', '#0d2030'], ['#7f8db0', '#5f6d95', '#465479', '#354263'], 1, 0.15, -1],
    [0.58, ['#0e1630', '#16213f', '#22305a', '#31426e', '#4a5e86'], ['#4a6282', '#2a4d64', '#1d3d52', '#142e40', '#0d2030'], ['#7f8db0', '#5f6d95', '#465479', '#354263'], 1, 0.15, -1],
    [0.68, ['#3a4a7c', '#6a6c9c', '#a58aac', '#e0a8a4', '#fbd3a4'], ['#d0aa9c', '#5a8f94', '#35747a', '#22555e', '#153f49'], ['#ffe0c4', '#eebbaa', '#c99aac', '#9a86a8'], 0.15, 0.04, 0],
    [0.8, ['#4f86b4', '#6fa2c4', '#95bfd0', '#bcd8d8', '#e6ecd6'], ['#a6cfc8', '#4f9a9a', '#2f7d82', '#22626a', '#184a54'], ['#ffffff', '#e9f0ee', '#c4d6dc', '#a3bccb'], 0, 0, 0.75],
    [0.92, ['#5a7aa6', '#8a97b4', '#c3a9a8', '#eebb92', '#fbd79c'], ['#d6b490', '#549490', '#31757a', '#205a62', '#164650'], ['#fff0d2', '#f3cfae', '#d0a8a4', '#ac94a6'], 0, 0, 0.3],
  ];
  HOURS.push([1, ...HOURS[0].slice(1)]);
  let nowAt = -1, now = null;
  function sky(time) {
    const step = Math.floor(((time % DAY) + DAY) % DAY / 40), p = step * 40 / DAY; // alle 40 Sekunden ein kleiner Schritt
    if (step === nowAt) return now;
    const i = HOURS.findIndex((h, n) => p < HOURS[n + 1][0]), a = HOURS[i], b = HOURS[i + 1], k = (p - a[0]) / (b[0] - a[0]);
    const list = (n) => a[n].map((c, j) => mix(c, b[n][j], k)), num = (n) => a[n] + (b[n] - a[n]) * k, bump = (from, to) => SIM.clamp(Math.min(p - from, to - p) / 0.03, 0, 1);
    nowAt = step;
    now = { step, sky: list(1), sea: list(2), clouds: list(3), stars: num(4), dim: num(5), sun: num(6), moon: p > 0.18 && p < 0.66 ? Math.sin((p - 0.18) / 0.48 * Math.PI) : 0, rain: Math.max(bump(0.4, 0.52), bump(0.84, 0.9) * 0.7) };
    if (now.rain) now.clouds = now.clouds.map((c) => mix(c, '#4a5568', now.rain * 0.4));
    return now;
  }
  // Sonne und Mond als Lichtquellen für Wasser, Strahlen und Normal Maps. Sie stehen so hoch, wie look() sie zeichnet. Bei Regen bleibt nur wenig Glanz.
  // f: Brennweite in Bildpunkten. Ergebnis: [Sonne, Mond] mit Peilung und Höhe in Grad
  function skylights(day, H, f) {
    const lamp = (bearing, high, color, power) => ({ bearing, up: Math.atan(high / f) / RAD, color, power: power * (1 - 0.85 * day.rain) });
    return [lamp(70, 5 + Math.max(0, day.sun) * H * 0.34, C.sun, SIM.clamp((day.sun + 0.3) / 0.4, 0, 1)), lamp(110, day.moon * H * 0.3, '#dfe6f0', SIM.clamp(day.moon * 4, 0, 0.8))];
  }
  function moon(g, x, y, r) {
    halo(g, x, y, r + 1, r * 3.2, '#5a6c9c', 0.6); disc(g, x, y, r, '#f3ecd2'); disc(g, x + r * 0.3, y + r * 0.1, r * 0.75, '#fffbea');
    for (const [dx, dy, q] of [[-0.45, -0.2, 0.2], [0.1, 0.45, 0.24], [-0.1, -0.55, 0.13], [0.5, -0.1, 0.14]]) disc(g, x + dx * r, y + dy * r, q * r, '#d3cbb0');
  }
  function stars(g, W, H, day, t, shift = 0) {
    if (day.stars < 0.1 || day.rain > 0.5) return; // Regenwolken verdecken sie
    if (day.stars > 0.6) { // Milchstraße
      const w = Math.round(W * 1.3), c = cached('galaxy', w, Math.max(1, Math.round(H)), (k, _, h) => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const at = h * 0.48 + h * 0.3 * Math.sin(x / w * Math.PI * 2) + 9 * Math.sin(x / w * Math.PI * 10), off = Math.abs(y - at) / (h * 0.17), rift = Math.abs(y - at + 5 * Math.sin(x / w * Math.PI * 14)) < 3 + 2 * Math.sin(x / 9) ? 0.45 : 1, v = (1 - off) * 0.5 * rift * (0.75 + 0.25 * Math.sin(x / 13 + y / 7));
          if (v > 0.05 && BAYER[(y & 3) * 4 + (x & 3)] / 16 < v) rect(k, x, y, 1, 1, off < 0.4 ? '#3d4c7e' : '#2c3a68');
          if (off < 1 && hash(x * 7.3 + y * 131.7) > 0.985) rect(k, x, y, 1, 1, '#7c88b0');
        }
      }), at = ((Math.round(shift) % w) + w) % w;
      g.drawImage(c, at, 0); g.drawImage(c, at - w, 0);
    }
    for (let i = 0; i < 110 * day.stars; i++) {
      const x = ((hash(i) * W * 1.3 + shift) % (W * 1.3) + W * 1.3) % (W * 1.3), y = hash(i + 300) * hash(i + 77) * H, twinkle = Math.sin(t * 1.5 + i * 2.4);
      rect(g, x, y, 1, 1, twinkle > 0.3 ? '#fff0bf' : '#8f98b4');
      if (i % 17 === 0 && twinkle > 0.4) { rect(g, x - 1, y, 3, 1, '#c3cbe0'); rect(g, x, y - 1, 1, 3, '#c3cbe0'); }
    }
  }
  function rain(g, W, H, t, amount) {
    if (!amount) return;
    g.globalAlpha = 0.45;
    for (let i = 0; i < 130 * amount; i++) {
      const v = 220 + hash(i) * 120, y = (hash(i + 5) * H + t * v) % (H + 20) - 10, x = ((hash(i + 9) * W * 1.2 - t * v * 0.25) % (W * 1.2) + W * 1.2) % (W * 1.2);
      rect(g, x, y, 1, 4, '#b6cbd8'); rect(g, x - 1, y + 4, 1, 4, '#b6cbd8');
    }
    g.globalAlpha = 1;
  }

  // Ferne Hügelkette mit hellem Kamm, unten im Dunst gerastert
  function hills(k, W, water, height, color, seed) {
    const crest = shade(color, 0.16), haze = shade(color, 0.3);
    for (let x = 0; x < W; x++) {
      const h = Math.round(height * (0.5 + 0.42 * Math.sin(x / 46 + seed) + 0.25 * Math.sin(x / 18 + 1 + seed) + 0.07 * Math.sin(x / 5 + seed * 3)));
      if (h < 2) continue;
      rect(k, x, water - h, 1, h + 1, color); rect(k, x, water - h, 1, 1, crest);
      for (let y = 1; y < h * 0.45; y++) if (BAYER[(y % 4) * 4 + (x % 4)] / 16 > y / (h * 0.45)) rect(k, x, water - y, 1, 1, haze);
    }
  }
  // Glitzern unter Sonne oder Lampe
  function glitter(g, x, y0, y1, t, color, spread) {
    for (let y = y0, i = 0; y < y1; y += 3, i++) {
      const far = (y - y0) / (y1 - y0), w = (3 + spread * far) * (0.5 + 0.5 * hash(i + Math.floor(t * 2 + hash(i) * 5)));
      g.globalAlpha = 0.75 * (1 - far); rect(g, x - w / 2 + Math.sin(i * 2.1 + t) * spread * far * 0.5, y, w, 1, color);
    }
    g.globalAlpha = 1;
  }

  // --- Übersicht -------------------------------------------------------------
  // Zurückgelegter Weg in Bildpunkten, Bild für Bild aufsummiert. Bordzeit mal Tempo ginge nicht: Dann spränge
  // bei jeder Tempoänderung der ganze bisherige Weg mit. Der große Startwert hält ihn auch bei Rückwärtsfahrt positiv.
  let way = 620000, wayAt = 0;
  function travel(time, speed) {
    const dt = time - wayAt; wayAt = time;
    if (dt > 0 && dt < 5) way += dt * speed * 1.4; // größere Sprünge: neue Fahrt oder die Zentrale war nicht zu sehen
    return way;
  }
  // Bauplan des Schnittbilds in Bildpunkten. Am Desktop ist das Boot doppelt so groß gezeichnet, k sagt wie viel
  const plans = new Map();
  function planOf(type) {
    const plan = ART.planOf(type); if (!((root.SCREEN?.unit || 1) >= 1.5)) return plan;
    const twice = (v) => (typeof v === 'number' ? v * 2 : Array.isArray(v) ? v.map(twice) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([id, q]) => [id, twice(q)])) : v);
    if (!plans.has(plan)) plans.set(plan, { ...twice(plan), k: 2 });
    return plans.get(plan);
  }
  const berth = { x: 0, y: 0, calm: 0 }; // wo das Schnittbild zuletzt lag, calm: Höhe ohne Schaukeln
  function control(g, W, H, s, t) {
    const water = Math.round(H * 0.36), b = s.boat, plan = planOf(b.type), size = plan.k || 1, sunX = Math.round(W * 0.78), day = sky(s.time), sunY = water - 18 - day.sun * water * 0.45;
    const deep = (c) => mix(c, '#0b1a2c', day.dim * 2.6);
    g.drawImage(cached('control', W, H, (k) => {
      gradient(k, 0, water, day.sky); stars(k, W, water * 0.9, day, 0);
      if (day.moon) moon(k, W * 0.24, water * (0.75 - day.moon * 0.4), 11);
      if (day.sun > -0.9) { halo(k, sunX, sunY, 19, 74, mix(day.sky[4], C.sun, 0.55)); disc(k, sunX, sunY, 21, mix(day.sky[4], C.sun, 0.5)); disc(k, sunX, sunY, 19, C.sun); disc(k, sunX - 1, sunY - 2, 14, '#fffbea'); }
      for (const [x, y, w, seed] of [[0.2, 0.5, 90, 1], [0.62, 0.36, 120, 2], [0.42, 0.7, 54, 3], [0.92, 0.62, 70, 4]]) cloud(k, W * x, water * y, w, seed, day.clouds);
      hills(k, W, water, 22, mix('#9c7088', day.sky[1], 0.45 + day.stars * 0.4), 4); hills(k, W, water, 14, mix('#7a5a78', day.sky[0], 0.4 + day.stars * 0.4), 1);
      gradient(k, water, H - water, [C.sea1, C.sea2, C.sea3, C.sea4, C.sea4].map(deep));
    }, day.step), 0, 0);
    const mask = BEAMS.open('control', W, H);
    shafts(g, W, H, water, t, day, deep, !mask);
    const drift = travel(s.time, b.speed);
    for (let i = 0; i < 4 && day.stars < 0.5; i++) { // Möwen
      const x = W + 30 - ((t * (12 + i * 2) + i * 97) % (W + 60)), y = water * (0.42 + i * 0.08) + Math.sin(t * 0.8 + i) * 6, up = Math.floor(t * 4 + i * 1.3) % 3;
      rect(g, x - 5, y - up, 3, 1, C.bone); rect(g, x - 2, y + (up ? 0 : 1), 4, 1, C.bone); rect(g, x + 2, y - up, 3, 1, C.bone); rect(g, x - 2, y + 1, 1, 1, C.lamp);
    }
    // Ferne Unterwasserberge, je weiter weg, desto langsamer und blasser
    for (const [part, high, slow, tone, seed] of [[0.7, 46, 0.12, '#173f47', 3], [0.86, 38, 0.25, '#123139', 8]]) {
      const c = deep(tone), crest = deep(shade(tone, 0.12)), base = water + (H - water) * part, off = Math.floor(drift * slow);
      for (let x = -(off & 1); x < W; x += 2) {
        const u = x + off, y = Math.round(base - high * (0.35 + 0.35 * Math.sin(u / 61 + seed) + 0.22 * Math.sin(u / 23 + seed * 2) + 0.08 * Math.abs(Math.sin(u / 7))));
        if (y >= H) continue;
        const fade = Math.min(48, H - y); g.drawImage(ridgeStrip(c), u & 2, 0, 2, fade, x, y, 2, fade); if ((u >> 1) % 3) rect(g, x, y, 2, 1, crest);
      }
    }
    const bed = SIM.clamp(SIM.depthAt(b.x, b.y), 4, 90);
    const deepest = H - water - 44 * size, toY = (d) => water + (Math.min(d, 60) / 60) * deepest;
    const floorY = bed < 60 ? toY(bed) + Math.max(48, plan.draft + 18) : H + 60;
    if (floorY - 20 < H) {
      const from = Math.floor(drift);
      const ground = (x) => floorY + 10 * Math.sin(x / 34) + 6 * Math.sin(x / 14) + 1.5 * Math.sin(x / 3.7);
      for (let x = -20; x < W + 20; x++) {
        const at = x + from, y = Math.round(ground(at)), r = hash(at);
        if (y < H) {
          rect(g, x, y, 1, H - y, '#0a1d22'); rect(g, x, y, 1, 1, '#4a6d5c'); rect(g, x, y + 1, 1, 1 + (at % 3 ? 1 : 2), '#274840'); rect(g, x, y + 5 + r * 14, 1, 1, '#1a363a');
        }
        if (at % 620 === 300) wreck(g, x, y);
        if (at % 41 === 7 && r < 0.6) { // Korallen und Seesterne
          const c = ['#a85a5c', '#b9855a', '#7d5f8c'][Math.floor(r * 10) % 3];
          if (r < 0.3) for (let j = 0; j < 5; j++) { const h = 4 + hash(at + j) * 7; rect(g, x + j * 2, y - h, 1, h, c); rect(g, x + j * 2 - 1, y - h, 3, 1, shade(c, 0.25)); }
          else { rect(g, x - 2, y - 1, 5, 1, c); rect(g, x, y - 3, 1, 4, c); rect(g, x - 1, y, 1, 1, c); rect(g, x + 1, y, 1, 1, c); }
        }
        if (r > 0.955) { const size = 3 + hash(at + 9) * 5; disc(g, x, y + 1, size, '#16302f'); disc(g, x - 1, y - 1, size * 0.55, '#31534b'); }
        else if (r < 0.06) {
          const tall = 14 + hash(at + 5) * 26; // Seetang
          for (let j = 0; j < tall; j++) { const sx = x + Math.sin(j / 7 + t * 0.9 + at) * (j / 9); rect(g, sx, y - j, 2, 1, j % 6 < 3 ? '#2d5f4c' : '#3f7a58'); if (j % 5 === 2) rect(g, sx + (j % 2 ? 2 : -2), y - j, 2, 1, '#4d8a62'); }
        }
      }
    }
    for (let i = 0; i < 60; i++) {
      const x = ((i * 53 - drift * (0.6 + (i % 3) * 0.3)) % W + W) % W, y = water + 14 + ((i * 37) % Math.max(1, H - water - 18));
      if (y < floorY - 16) rect(g, x, y + Math.sin(t * 0.6 + i) * 2, 1 + (i % 9 === 0), 1, i % 4 ? '#3f7674' : '#7fae9f');
    }
    // Quallen und ein ferner Wal
    for (let i = 0; i < 4; i++) {
      const x = ((i * 137 + 60 - t * 2 - drift * 0.5) % (W + 40) + W + 40) % (W + 40) - 20, pulse = Math.sin(t * 1.6 + i * 2), y = water + (H - water) * (0.3 + 0.16 * i) - ((t * 1.5 + i * 11) % 30) + pulse * 2, w = 5 + Math.round(pulse), c = i % 2 ? '#c48f98' : '#8fd0c4';
      if (y > floorY - 24) continue;
      g.globalAlpha = 0.7; rect(g, x - w + 2, y - 2, w * 2 - 3, 1, c); rect(g, x - w, y - 1, w * 2 + 1, 3, c); rect(g, x - w + 1, y - 1, 2, 1, C.bone); g.globalAlpha = 0.45;
      for (let j = 0; j < 9; j++) for (const q of [-3, 0, 3]) rect(g, x + q + Math.sin(j * 0.8 + t * 2 + q) * 1.3, y + 2 + j, 1, 1, c);
      g.globalAlpha = 1;
    }
    { const x = ((t * 3.5 - drift * 0.2 + 40) % (W + 420) + W + 420) % (W + 420) - 90, y = water + (H - water) * 0.68 + Math.sin(t * 0.3) * 8; if (bed > 40 && x < W + 80) whale(g, x, y, t, deep('#1c474e'), deep('#25565c')); }
    // Fischschwarm
    for (let i = 0; i < 9; i++) {
      const x = W + 40 - ((t * 9 + drift * 0.8 + (i % 3) * 13 + i * 9) % (W + 90)), y = water + (H - water) * 0.52 + ((i * 29) % 34) + Math.sin(t + i) * 2, tail = Math.floor(t * 5 + i) % 2;
      if (y > floorY - 14) continue;
      rect(g, x, y, 6, 2, '#6fa596'); rect(g, x + 1, y - 1, 3, 1, '#8fc0aa'); rect(g, x + 1, y + 2, 3, 1, '#467f7a'); rect(g, x + 6, y - tail, 2, 3, '#467f7a'); rect(g, x + 1, y, 1, 1, C.ink);
    }
    if (day.sun > -0.3) glitter(g, sunX, water + 5, water + 40, t, C.sun, 26); else if (day.moon) glitter(g, W * 0.24, water + 5, water + 40, t, '#dfe6f0', 18);
    // Wasserbomben und Explosionen in der Nähe
    for (const q of s.charges || []) { const d = SIM.dist(q, b), age = s.time - q.t; if (d > 700) continue; const x = W / 2 + SIM.clamp(Math.sin(SIM.angleDiff(SIM.bearing(b, q), b.heading) * RAD + Math.PI / 2) * d * 0.5, -W / 2, W / 2), y = water + Math.min(1, age / 8) * deepest; rect(g, x - 3, y - 4, 6, 8, '#6f8180'); rect(g, x - 3, y - 4, 2, 8, '#a9b8b2'); rect(g, x - 3, y - 2, 6, 1, C.ink); rect(g, x - 3, y + 2, 6, 1, C.ink); for (let i = 1; i < 5; i++) rect(g, x + Math.sin(t * 5 + i) * 2, y - 4 - i * 5, 1, 1, C.foam); }
    for (const q of s.blasts || []) { const d = SIM.dist(q, b), age = (s.time - q.t) / 8; if (d > 900 || age < 0 || age > 1) continue; const x = W / 2 + SIM.clamp(Math.sin(SIM.angleDiff(SIM.bearing(b, q), b.heading) * RAD + Math.PI / 2) * d * 0.5, -W / 2, W / 2), y = q.kind === 'shell' ? water : water + deepest * 0.75; for (let i = 0; i < 26; i++) { const a = hash(i) * 6.3, v = Math.sqrt(age) * (8 + 34 * hash(i + 3)); puff(g, x + Math.cos(a) * v, y + Math.sin(a) * v * 0.85 - age * 44, 5 + 8 * hash(i + 8) * (1 - age * 0.4), Math.max(0, age * 1.15 - 0.15), ['#f3f6e4', '#8fc0b2', '#4f8a86'], i); } if (age < 0.12) disc(g, x, y, 6 + age * 120, '#fff8e2'); }
    const top = b.depth < 4, bob = Math.sin(t * 1.3) * (top ? 3 : 1.2);
    const x0 = Math.round((W - plan.w) / 2), y0 = Math.round(toY(b.depth) - plan.water + bob);
    Object.assign(berth, { x: x0, y: y0, calm: Math.round(toY(b.depth) - plan.water) });
    if (mask) { // Lichtbahnen von Sonne oder Mond. Der Rumpf wirft seinen Schatten hinein
      const shape = cached('hull', plan.w + 20, plan.h + 20, (k) => { k.imageSmoothingEnabled = false; k.setTransform(size, 0, 0, size, 10, 10); ART.boat(k, 0, 0, 0, false, 0, 1, b.type, b.color); }, b.type), night = day.sun <= -0.5;
      mask.drawImage(shape, x0 - 10, y0 - 10);
      BEAMS.deep(g, W, H, water, t, { x: night ? W * 0.24 : sunX, high: (H - water) * 0.9, fade: (H - water) * 0.42, color: night ? '#8fb4d8' : mix('#a8e0c8', C.sun, 0.25), power: (night ? 0.3 * day.moon : 0.62 * SIM.clamp(0.75 + day.sun, 0.35, 1.2)) * (1 - 0.6 * day.rain) });
    }
    const moving = Math.abs(b.speed) > 0.2;
    // Auf Sehrohrtiefe fährt das Sehrohr so weit aus, dass es über die Wellen schaut
    const mast = b.depth > 13 ? 0 : Math.max(ART.SCOPE_OUT, ART.SCOPE_OUT + 12 + (y0 + plan.water - water - (plan.scope || 0)) / size);
    const paint = (k, x, y, surface) => { if (SIM.snorkeling(s)) ART.snorkel(k, x, y, b.type, surface, t); ART.boat(k, x, y, t, moving, mast, b.battery, b.type, b.color, s.suspicion || 0, b.maxHull ? 1 - b.hull / b.maxHull : 0, s.planeReady); };
    const paintBoat = () => {
      if (size === 1) return paint(g, x0, y0, water);
      const more = 50, small = ART.planOf(b.type), image = () => FINE.twice('boat', small.w + more * 2, small.h + more * 2, (k) => paint(k, more, more, more + Math.round((water - y0) / 2)));
      g.drawImage(root.RELIEF ? RELIEF.lit(null, image) : image(), x0 - more * 2, y0 - more * 2);
      root.RELIEF?.stamp(g, 'boat2' + b.type + b.color, ART.drawnTwice(b.type, b.color), x0, y0, undefined, { ambient: 0.43, gain: 0.3, strength: 0.8, gloss: 0.08 });
    };
    if (root.RELIEF) RELIEF.lit(boatLights(plan, day, b.depth, W, sunX, (s.suspicion || 0) >= 0.4 && Math.floor(t * 3) % 2 === 1), paintBoat); else paintBoat();
    if (!top && moving) for (let i = 0; i < 18; i++) {
      const k = (t * 0.6 + i / 18) % 1, r = 1 + (i % 3) * 0.7, x = x0 + 8 - k * 56, y = y0 + plan.cy - k * 18 + Math.sin(i * 5) * 9;
      g.globalAlpha = 1 - k; disc(g, x, y, r, '#8fc0b2'); rect(g, x, y - r / 2, 1, 1, C.bone);
    }
    g.globalAlpha = 1;
    if (b.depth > 24) { // Scheinwerfer am Bug
      const lx = x0 + plan.cx + (plan.nose || 100) - 2, ly = y0 + plan.cy + 4;
      if (!BEAMS.cone(g, W, H, 0, t, { x0: lx, y0: ly, x1: lx + 150, y1: ly + 20, r0: 2, r1: 34, color: '#c8ecc0', power: 0.75 })) for (let i = 0; i < 86 && lx + i < W; i++) { const high = 2 + i * 0.3; for (let j = -high; j < high; j++) if (BAYER[((ly + j + 400) & 3) * 4 + ((lx + i) & 3)] / 16 > 0.35 + i / 86 * 0.65) rect(g, lx + i, ly + j + i * 0.12, 1, 1, i < 20 ? '#a9c9a8' : '#4f8f88'); }
      disc(g, lx, ly, 2, C.sun);
    }
    const cut = plan.rooms.reduce((a, q) => [Math.min(a[0], q[1]), Math.max(a[1], q[1] + q[2])], [999, -999]).map((q) => x0 + plan.cx + q);
    for (let x = 0; x < W; x++) {
      if (top && x >= cut[0] && x < cut[1]) continue; // Vor den offenen Räumen steht kein Wasser
      const y = water + Math.round(Math.sin((x + drift + t * 12) / 22) * 2.6 + Math.sin(x / 10 - t) * 1.2 + Math.sin(x / 4 + t * 2) * 0.4);
      rect(g, x, y, 1, 1, C.bone); rect(g, x, y + 1, 1, 1, C.foam); rect(g, x, y + 2, 1, 2, C.sea0); if (x % 2) rect(g, x, y + 4, 1, 1, C.sea0);
      if (top && moving && x > x0 + 8 && x < x0 + plan.w - 2) {
        const n = (x + Math.floor(t * 18)) % 14;
        if (n < 7) rect(g, x, y - 1, 1, 1, C.foam); if (n < 3) rect(g, x, y - 2, 1, 1, C.bone);
      }
    }
    rain(g, W, water, t, day.rain);
    if (day.rain) for (let i = 0; i < 30 * day.rain; i++) { const n = Math.floor(t * 6 + i * 0.37), x = hash(n * 13 + i) * W; rect(g, x - 1, water - 1, 3, 1, C.bone); }
  }
  // Licht auf dem Schnittbild: oben Sonne oder Mond, mit der Tiefe schwächer, dazu in jedem Raum eine Lampe, bei Alarm rot
  function boatLights(plan, day, depth, W, sunX, alarm) {
    const reach = Math.round(Math.max(0.15, 1 - depth / 45) * (1 - 0.7 * day.rain) * 5) / 5, list = [];
    if (day.sun > -0.3) list.push({ x: (sunX - W / 2) / W * 1.6, y: 0.7, z: 0.45, color: C.sun, power: Math.min(1, day.sun + 0.6) * reach }); else if (day.moon) list.push({ x: -0.5, y: 0.7, z: 0.45, color: '#b9c6e8', power: 0.6 * reach });
    for (const [, x, w, dy = 0] of plan.rooms) list.push({ x: plan.cx + x + w / 2, y: plan.cy + dy - 8 * (plan.k || 1), z: 9 * (plan.k || 1), r: Math.round(w * 0.55), color: alarm ? '#ff5a3c' : C.lamp, power: alarm ? 0.9 : 0.6 });
    return list;
  }
  const ridges = new Map();
  function ridgeStrip(color) {
    if (!ridges.has(color)) {
      if (ridges.size > 40) ridges.clear();
      const c = layer(4, 48), k = c.getContext('2d'); for (let y = 0; y < 48; y++) for (let x = 0; x < 4; x++) if (BAYER[(y & 3) * 4 + x] / 16 < 1 - (y / 48) ** 1.6) rect(k, x, y, 1, 1, color);
      ridges.set(color, c);
    }
    return ridges.get(color);
  }
  // Betretbare Räume: gelber Rahmen und eine Linie zum Schild. signs: Flächen der Schilder in derselben Reihenfolge
  function doors(g, list, signs) {
    list.forEach((d, i) => {
      const q = signs[i], x = Math.round(d.x), y = Math.round(d.y), cx = x + (d.w >> 1), cy = y + (d.h >> 1);
      const ex = SIM.clamp(cx, q.x + 6, q.x + q.w - 6), up = q.y + q.h <= y, down = q.y >= y + d.h;
      const path = up || down ? [[cx, up ? y : y + d.h], [cx, up ? q.y + q.h : q.y], [ex, up ? q.y + q.h : q.y]] : [[q.x > x ? x + d.w : x, cy], [q.x > x ? q.x : q.x + q.w, cy]];
      for (const [size, color] of [[3, C.ink], [1, C.lamp]]) for (let j = 1; j < path.length; j++) {
        const [ax, ay] = path[j - 1], [bx, by] = path[j], o = size >> 1;
        rect(g, Math.min(ax, bx) - o, Math.min(ay, by) - o, Math.abs(ax - bx) + size, Math.abs(ay - by) + size, color);
      }
      for (const [o, color] of [[1, C.ink], [0, C.lamp]]) { rect(g, x - o, y - o, d.w + 2 * o, 1, color); rect(g, x - o, y + d.h - 1 + o, d.w + 2 * o, 1, color); rect(g, x - o, y - o, 1, d.h + 2 * o, color); rect(g, x + d.w - 1 + o, y - o, 1, d.h + 2 * o, color); }
    });
  }
  // Unter Wasser: das Lichtnetz dicht unter der Oberfläche. plain: dazu einfache Lichtbahnen, wenn beams.js keine zeichnen kann
  function shafts(g, W, H, water, t, day, deep, plain) {
    const low = Math.round(H * 0.45);
    for (let n = 0; plain && n < 2; n++) {
      const c = cached('shafts' + n, W + 80, low, (k) => {
        for (let i = n; i < 8; i += 2) for (let y = 0; y < low; y++) {
          const wide = 9 + hash(i) * 12 + y / 14, left = Math.round((W + 80) * (0.1 + i * 0.13) - y * 0.5);
          for (let x = 0; x < wide; x++) if (BAYER[(y & 3) * 4 + ((left + x + 400) & 3)] / 16 > 0.25 + 0.75 * y / low) rect(k, left + x, y, 1, 1, deep(n ? '#357173' : '#43827e'));
        }
      }, day.step);
      g.globalAlpha = 0.55 + 0.4 * Math.sin(t * 0.5 + n * 2.6); g.drawImage(c, Math.round(-40 + Math.sin(t * 0.17 + n * 2) * 26), water);
    }
    g.globalAlpha = 1;
    const tones = ['#79b3a6', '#569690', '#3f7f7c'].map(deep);
    for (let y = 5; y < 34; y += 2) for (let x = 0, run = 0; x <= W; x += 3) {
      const v = Math.sin(x / 13 + y * 0.35 + t * 0.9 + 1.8 * Math.sin(x / 31 - y * 0.16 - t * 0.4)) + Math.sin(x / 9 - y * 0.42 - t * 0.7 + 1.5 * Math.sin(x / 23 + t * 0.3));
      if (x < W && Math.abs(v) < 0.34 - y * 0.008) run += 3;
      else if (run) { rect(g, x - run, water + y, run, 1, tones[y < 12 ? 0 : y < 22 ? 1 : 2]); run = 0; }
    }
  }
  function wreck(g, x, y) {
    const c = '#1c3a3a', l = '#3a5f58';
    for (let i = 0; i < 74; i++) { const h = Math.round(20 - Math.abs(i - 30) * 0.24 + Math.sin(i / 3) * 1.5 + i * 0.1); if (hash(i + 5) > 0.1) { rect(g, x - 37 + i, y - h + 4, 1, h, c); rect(g, x - 37 + i, y - h + 4, 1, 1, l); } }
    for (let i = 0; i < 5; i++) rect(g, x - 26 + i * 11, y - 9, 4, 4, '#0a1d22');
    line(g, x - 6, y - 14, x + 4, y - 46, l, 0, 2); line(g, x + 3, y - 42, x + 32, y - 15, c); line(g, x - 6, y - 34, x + 10, y - 31, l); rect(g, x + 14, y - 26, 12, 12, c); rect(g, x + 14, y - 26, 12, 1, l); rect(g, x + 17, y - 22, 3, 3, '#0a1d22');
  }
  function whale(g, x, y, t, c, light) {
    for (let i = 0; i < 74; i++) {
      const u = i / 74, h = u < 0.72 ? 13 * Math.pow(Math.sin(Math.min(1, (u + 0.06) / 0.62) * 1.57), 0.8) * (u > 0.5 ? 1 - (u - 0.5) * 0.8 : 1) : 2 + (1 - u) * 14, wave = Math.sin(t * 1.1 - u * 3) * u * 5;
      rect(g, x + 74 - i, y - h / 2 + wave, 1, h, c); if (u < 0.6) rect(g, x + 74 - i, y - h / 2 + wave, 1, 1, light);
    }
    const w = Math.sin(t * 1.1 - 3) * 5; rect(g, x - 7, y - 3 + w, 10, 2, c); rect(g, x - 9, y - 5 + w, 6, 2, c); line(g, x + 48, y + 5, x + 38, y + 13, c, 0, 3); rect(g, x + 62, y, 1, 1, C.ink);
  }

  // --- Hauptmenü: Abend vor dem Leuchtturm ----------------------------------
  // floor: Oberkante der Knöpfe. Auf kleinen Bildschirmen rückt der Horizont höher, damit das Boot darüber zu sehen ist
  function menu(g, W, H, t, floor = H) {
    const water = Math.round(Math.min(H * 0.42, Math.max(234, floor - 12))), sea = Math.min(water + 38, Math.max(water + 9, floor - 4)), towerX = Math.round(W * 0.8), isle = Math.min(W * 0.36, 180);
    const land = (x) => { const u = (x - towerX) / isle; return Math.abs(u) < 1 ? 40 * Math.pow(1 - u * u, 0.6) + 4 * Math.sin(x / 10) + 1.5 * Math.sin(x / 3.1) : 0; };
    const lampY = water - 132;
    g.drawImage(cached('menu', W, H, (k) => {
      gradient(k, 0, water, ['#1d2b45', '#33406a', '#5d5f86', '#a07692', '#e59d86', '#f8c48c']);
      halo(k, W * 0.3, water + 6, 1, Math.min(170, W * 0.42), '#fbd79c', 0.6);
      for (let i = 0; i < 130; i++) rect(k, hash(i) * W, hash(i + 200) * water * 0.6, 1, 1, i % 3 ? '#8f98b4' : C.sun);
      for (const [x, y, w, seed] of [[0.18, 0.72, 100, 5], [0.55, 0.62, 70, 6], [0.38, 0.84, 130, 7]]) cloud(k, W * x, water * y, w, seed);
      hills(k, W, water, 18, '#7f6688', 2); hills(k, W, water, 11, '#5f5075', 5);
      gradient(k, water, H - water, [C.sea1, C.sea2, C.sea3, C.sea4, C.sea4]);
      for (let i = 0; i < 9; i++) cloud(k, W * (i + 0.5) / 9 + hash(i + 3) * 20, water - 15 - hash(i) * 6, 34 + hash(i + 8) * 40, 30 + i % 7, ['#eebb9c', '#d99a94', '#b98291', '#97748e']);
      hills(k, W, water, 11, '#5f5075', 5);
    }, water), 0, 0);
    WATER.sea(g, 'menu', W, H - water, water, t * 0.7, ['#8a7f8c', C.sea1, C.sea2, C.sea3, C.sea4], 0, 1, 0, 0, WATER.facing(W, 0.3, 3, '#fbd79c', 0.8));
    for (let i = 0; i < 9; i++) if (Math.sin(t * 1.7 + i * 2.4) > 0.2) { // Funkeln
      const x = Math.round(hash(i + 60) * W), y = Math.round(hash(i + 90) * water * 0.45);
      rect(g, x - 1, y, 3, 1, '#a9b0c4'); rect(g, x, y - 1, 1, 3, '#a9b0c4'); rect(g, x, y, 1, 1, C.sun);
    }
    const sweep = Math.sin(t * 0.45), reach = Math.round(W * Math.abs(sweep));
    const facing = Math.max(0.2, Math.abs(sweep)), swept = BEAMS.cone(g, W, H, 0, t, { x0: towerX, y0: lampY, x1: towerX - Math.sign(sweep) * W * Math.abs(sweep), y1: lampY + W * 0.12 * Math.abs(sweep) / facing, r0: 3, r1: 2 + W * 0.09 * Math.abs(sweep) / facing, color: C.sun, power: 0.6 });
    if (!swept) for (const [alpha, size] of [[0.1, 1], [0.1, 0.5]]) {
      g.globalAlpha = alpha;
      for (let i = 10; i < reach; i++) {
        g.globalAlpha = alpha * (1 - 0.95 * (i / reach) ** 2);
        const far = i / Math.max(0.2, Math.abs(sweep)), w = (4 + far * 0.16) * size;
        rect(g, towerX - Math.sign(sweep) * i, lampY - w / 2 + far * 0.12, 1, w, C.sun);
      }
    }
    g.globalAlpha = 1;
    g.drawImage(cached('shore', W, H, (k) => {
      for (let x = Math.max(0, Math.round(towerX - isle)); x < W; x++) {
        const h = Math.round(land(x)); if (h <= 0) continue;
        rect(k, x, water - h, 1, h + 2, '#2c3a34');
        for (let y = 0; y < h; y++) {
          const v = y / h + (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.3;
          if (v < 0.22) rect(k, x, water - h + y, 1, 1, '#56663f'); else if (v < 0.4) rect(k, x, water - h + y, 1, 1, '#3e4d39');
        }
        rect(k, x, water - h, 1, 1, '#7c8a4c');
        if (hash(x) > 0.72) rect(k, x, water - h - 1 - hash(x + 5) * 2, 1, 2, '#56663f');
        const rock = 3 + Math.round(3 * Math.abs(Math.sin(x / 7)) + 2 * hash(Math.floor(x / 3)));
        rect(k, x, water - rock, 1, rock + 2, '#4a4a50'); rect(k, x, water - rock, 1, 1, '#77707a');
      }
      for (let i = 0; i < 6; i++) { // Kiefern
        const x = Math.round(towerX + 24 + i * 9 + hash(i) * 4), y = water - Math.round(land(x)), tall = 15 + Math.round(hash(i + 3) * 9);
        rect(k, x, y - 4, 1, 5, '#3a2a24'); for (let j = 0; j < tall; j++) { const w = 1 + Math.round((j % 5) * 0.8 + (j / tall) * 5); rect(k, x - w / 2, y - 3 - tall + j, w, 1, j % 5 < 2 ? '#3f5a45' : '#243a34'); }
      }
      // Leuchtturm: Licht von links, Fenster, Galerie
      for (let y = 0; y < 90; y++) {
        const w = 13 + Math.floor(y / 9), left = Math.round(towerX - w / 2), stripe = y % 44 < 22;
        rect(k, left, water - 124 + y, w, 1, stripe ? C.bone : C.red); rect(k, left, water - 124 + y, 2, 1, stripe ? '#fff8e2' : C.redLight);
        for (let x = 0; x < w * 0.45; x++) if (BAYER[(y % 4) * 4 + (x % 4)] / 16 < x / (w * 0.45)) rect(k, left + w - Math.floor(w * 0.45) + x, water - 124 + y, 1, 1, stripe ? C.boneDark : C.redDark);
      }
      for (const y of [-108, -84, -62]) { rect(k, towerX - 2, water + y, 4, 6, C.ink); rect(k, towerX - 1, water + y + 1, 2, 4, C.lamp); }
      rect(k, towerX - 4, water - 47, 8, 13, '#3a2a24'); rect(k, towerX - 3, water - 46, 6, 12, '#6b3a2c'); rect(k, towerX + 1, water - 40, 1, 1, C.lamp);
      rect(k, towerX - 12, water - 125, 24, 2, C.ink); rect(k, towerX - 12, water - 131, 24, 1, C.boneDark); for (let x = -12; x <= 12; x += 4) rect(k, towerX + x - (x === 12), water - 131, 1, 6, C.boneDark);
      rect(k, towerX - 6, lampY - 7, 12, 14, C.ink); rect(k, towerX - 5, lampY - 6, 10, 11, C.lamp); rect(k, towerX - 2, lampY - 4, 4, 7, '#fff8e2'); rect(k, towerX, lampY - 6, 1, 11, '#b5803c');
      for (let i = 0; i < 6; i++) rect(k, towerX - 8 + i, lampY - 8 - i, 16 - i * 2, 1, i ? C.redDark : C.red); rect(k, towerX - 1, lampY - 18, 1, 5, C.ink);
      // Häuser mit Giebeldach
      for (const [dx, c] of [[-54, C.red], [-86, '#d9cba6']]) {
        const x = towerX + dx, y = Math.round(water - land(x + 12) + 4), dark = shade(c, -0.3);
        rect(k, x, y - 16, 25, 17, c); for (let i = 3; i < 16; i += 3) rect(k, x, y - i, 25, 1, shade(c, -0.12)); rect(k, x + 21, y - 16, 4, 17, dark);
        rect(k, x + 17, y - 29, 4, 9, '#6b3a2c'); rect(k, x + 16, y - 30, 6, 1, C.boneDark);
        for (let i = 0; i < 11; i++) { rect(k, x - 2 + i, y - 17 - i, 29 - i * 2, 1, i % 3 ? '#2b3640' : '#3d4a55'); rect(k, x - 2 + i, y - 17 - i, 1, 1, '#8a8294'); }
        for (const wx of [3, 15]) { rect(k, x + wx, y - 12, 6, 7, C.bone); rect(k, x + wx + 1, y - 11, 4, 5, C.lamp); rect(k, x + wx + 3, y - 11, 1, 5, C.bone); rect(k, x + wx + 1, y - 9, 4, 1, C.bone); }
        rect(k, x + 10, y - 9, 4, 10, '#3a2a24'); rect(k, x + 13, y - 5, 1, 1, C.lamp);
      }
      // Steg
      const px = Math.round(towerX - isle) - 12;
      rect(k, px, water - 5, 40, 2, '#8a6a4c'); rect(k, px, water - 5, 40, 1, '#b08a62'); for (let x = 2; x < 40; x += 9) rect(k, px + x, water - 7, 2, 11, '#4a3628');
      root.RELIEF?.bake(k, [{ x: -0.8, y: 0.35, z: 0.5, color: '#f8c48c', power: 0.8 }, { x: towerX, y: lampY, z: 30, r: 60, color: C.lamp, power: 0.6 }], { ambient: 0.4, gain: 0.32 });
    }, water), 0, 0);
    for (let i = 0; i < 7; i++) { // Rauch aus den Schornsteinen
      const k = (t * 0.12 + i / 7) % 1, x = towerX + (i % 2 ? -36 : -68), y = water - land(x) - 24;
      puff(g, x - k * 16 + Math.sin(k * 7) * 2, y - k * 34, 1.5 + k * 4, k, ['#b9a9b8', '#8d86a0', '#6d6684'], i);
    }
    g.globalAlpha = 1; halo(g, towerX, lampY, 5, 24, C.lamp, 0.55);
    glitter(g, towerX, water + 3, water + 50, t, C.lamp, 18);
    SCENES.bow(g, W > 620 ? Math.min((W - 330) / 2, towerX - isle - 310) : (W - 320) / 2, sea, t);
    if (t) for (let i = 0; i < 3; i++) { // Möwen
      const x = (W + 40 - (t * 11 + i * 23) % (W + 80)), y = water * 0.6 + i * 9 + Math.sin(t + i) * 4, up = Math.floor(t * 4 + i) % 2;
      rect(g, x - 4, y - up, 3, 1, C.bone); rect(g, x - 1, y + 1 - up, 2, 1, C.bone); rect(g, x + 1, y - up, 3, 1, C.bone);
    }
  }

  // --- Seekarte -------------------------------------------------------------
  // Die Karte entsteht in Kacheln genau in Bildschirmauflösung, deshalb bleiben Küsten in jeder Stufe fein.
  const TILE = 128, tiles = new Map(); let tileScale = 0;
  const INK = ART.rgb('#8c7f58'), GRID = ART.rgb('#b3a06e'), GROUND = [C.paper, C.paper1, C.paper2, '#bcc3a0', C.land, C.land1, '#aaa460', C.coast, '#6a6636'].map(ART.rgb);
  const FOLDS = [3350, 6650]; // Meter
  const reach = (i) => i.r * 1.25 + 45 * 6 + 60;
  let near = [], stamp = -1;
  // Andere Karte oder geändertes Land: alles Gezeichnete verwerfen. changed: Nur rund um diese Inseln hat sich etwas geändert.
  function landChanged(changed = null) {
    if (stamp === WORLD.stamp) return;
    stamp = WORLD.stamp; near = WORLD.islands.map((i) => ({ ...i, far: reach(i) }));
    for (const id of Object.keys(shores)) delete shores[id];
    if (!changed) return tiles.clear();
    // Kartenzeichen ragen etwas über ihren Ort hinaus
    const size = TILE / tileScale, edge = 14 / tileScale;
    for (const id of tiles.keys()) {
      const [x, y] = id.split('/').map((v) => v * size);
      if (changed.some((i) => i.x + reach(i) + edge > x && i.x - reach(i) - edge < x + size && i.y + reach(i) + edge > y && i.y - reach(i) - edge < y + size)) tiles.delete(id);
    }
  }
  // Außerhalb der Küstengewässer ist die Karte überall gleich, dort lohnt die genaue Tiefe nicht
  const shoal = (x, y) => WORLD.coast || near.some((i) => Math.abs(x - i.x) < i.far && Math.abs(y - i.y) < i.far) ? SIM.depthAt(x, y) : 90;
  function tile(tx, ty, k) {
    const id = tx + '/' + ty;
    if (tiles.has(id)) return tiles.get(id);
    const c = layer(TILE, TILE), g = c.getContext('2d'), img = g.createImageData(TILE, TILE), N = TILE + 1, depth = new Float32Array(N * N);
    // Tiefe an jedem vierten Punkt genau, dazwischen gemittelt
    for (let j = 0; j < N; j += 4) {
      for (let i = 0; i < N; i += 4) depth[j * N + i] = shoal((tx * TILE + i) / k, (ty * TILE + j) / k);
      for (let i = 0; i < N - 1; i++) if (i & 3) { const a = i & ~3; depth[j * N + i] = depth[j * N + a] + (depth[j * N + a + 4] - depth[j * N + a]) * (i & 3) / 4; }
    }
    for (let j = 0; j < N; j++) if (j & 3) { const a = (j & ~3) * N, b = a + 4 * N; for (let i = 0; i < N; i++) depth[j * N + i] = depth[a + i] + (depth[b + i] - depth[a + i]) * (j & 3) / 4; }
    for (let j = 0, o = 0; j < TILE; j++) for (let i = 0; i < TILE; i++, o += 4) {
      const X = tx * TILE + i, Y = ty * TILE + j, x = X / k, y = Y / k, d = depth[j * N + i], r = depth[j * N + i + 1], u = depth[(j + 1) * N + i], b = BAYER[(Y & 3) * 4 + (X & 3)] / 16;
      const cross = (v) => (d > v) !== (r > v) || (d > v) !== (u > v);
      let p;
      if (cross(0)) p = GROUND[7];
      else if (d <= 0) {
        // Land: ruhige Fläche, Schatten an Osthängen, dünne Höhenlinien
        const high = (v, a, c) => -v + 7 * Math.sin(a / 130 + c / 190) + 5 * Math.sin(c / 110 - a / 210), here = high(d, x, y), east = high(r, x + 1 / k, y), south = high(u, x, y + 1 / k);
        const slope = (here - east) * k * 5, level = (v) => Math.floor(v / 30);
        p = d > -5 ? (b > 0.5 ? GROUND[6] : GROUND[4]) : slope > 0.45 + b * 1.4 ? GROUND[5] : slope < -0.45 - b * 1.4 ? GROUND[6] : GROUND[4];
        if (d < -12 && k > 0.06 && (level(here) !== level(east) || level(here) !== level(south))) p = GROUND[5];
      } else {
        p = d < 8 ? (b < 0.75 ? GROUND[3] : GROUND[1]) : d < 18 ? (b < 0.35 ? GROUND[3] : GROUND[1]) : d < 45 ? (b < 1 - (d - 18) / 27 ? GROUND[1] : GROUND[0]) : GROUND[0];
        if ((cross(18) && (X + Y) % 6 < 4) || (cross(40) && (X + Y) % 4 < 2)) p = INK;
        if (Math.floor(x / 2000) !== Math.floor((X + 1) / k / 2000) || Math.floor(y / 2000) !== Math.floor((Y + 1) / k / 2000)) p = GRID; // Sektorgrenzen
        else if (d > 40 && hash(X * 3.1 + Y * 57.7) > 0.985) p = GROUND[1];
      }
      // Knicke vom Zusammenfalten: heller Grat, daneben ein Schatten, an manchen Stellen abgerieben
      let worn = 0;
      for (const f of FOLDS) { const at = Math.round(f * k); if (X === at || Y === at) worn = 14; else if (X === at + 1 || Y === at + 1) worn = -13; else if ((X > at + 1 && X < at + 7 && b > (X - at) / 7) || (Y > at + 1 && Y < at + 7 && b > (Y - at) / 7)) worn = -5; }
      if (worn && hash(Math.floor((X + Y) / 3) * 1.7 + Math.abs(X - Y) * 0.31) < 0.18) worn = 0;
      img.data[o] = p[0] + worn; img.data[o + 1] = p[1] + worn; img.data[o + 2] = p[2] + worn; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Gelotete Tiefen in Küstennähe
    const step = k > 0.12 ? 160 : k > 0.06 ? 320 : 640, reach = 8 / k;
    for (let j = Math.floor((ty * TILE / k - reach) / step); j * step < (ty + 1) * TILE / k + reach; j++) for (let i = Math.floor((tx * TILE / k - reach) / step); i * step < (tx + 1) * TILE / k + reach; i++) {
      const n = i * 41 + j * 97, x = (i + 0.2 + 0.6 * hash(n)) * step, y = (j + 0.2 + 0.6 * hash(n + 0.5)) * step, d = shoal(x, y);
      if (d > 5 && d < 44 && x > 0 && y > 0 && x < WORLD.size && y < WORLD.size) text(g, String(Math.round(d)), x * k - tx * TILE, y * k - ty * TILE, '#8c7f58');
    }
    // Wälder, Hütten und Wracks als Kartenzeichen
    const wood = k > 0.12 ? 90 : k > 0.06 ? 170 : 330, X0 = tx * TILE, Y0 = ty * TILE;
    for (let j = Math.floor((Y0 / k - 90) / wood); j * wood < (Y0 + TILE) / k + 90; j++) for (let i = Math.floor((X0 / k - 90) / wood); i * wood < (X0 + TILE) / k + 90; i++) {
      const n = i * 61 + j * 83, x = (i + 0.2 + 0.6 * hash(n + 7)) * wood, y = (j + 0.2 + 0.6 * hash(n + 8)) * wood; if (shoal(x, y) > -14 || hash(n) < 0.35) continue;
      const px = Math.round(x * k - X0), py = Math.round(y * k - Y0);
      rect(g, px, py - 4, 1, 1, '#4f5a2c'); rect(g, px - 1, py - 3, 3, 1, '#4f5a2c'); rect(g, px - 1, py - 2, 3, 1, '#5f6a34'); rect(g, px - 2, py - 1, 5, 1, '#4f5a2c'); rect(g, px, py, 1, 1, C.coast);
    }
    if (!WORLD.chart) for (const q of TOWN) { const px = Math.round(q.x * k - X0), py = Math.round(q.y * k - Y0); if (px < -9 || py < -14 || px > TILE + 9 || py > TILE + 9 || k < 0.06) continue; if (q.tower) { rect(g, px - 1, py - 8, 3, 8, C.bone); rect(g, px - 1, py - 6, 3, 2, C.red); rect(g, px - 2, py - 10, 5, 2, C.red); rect(g, px, py - 11, 1, 1, C.lamp); } else { rect(g, px - 2, py - 3, 5, 4, C.redDark); rect(g, px - 3, py - 4, 7, 1, C.coast); rect(g, px - 2, py - 5, 5, 1, C.coast); rect(g, px, py - 1, 1, 2, C.lamp); } }
    if (!WORLD.chart) for (const [wx, wy] of [[3500, 7100], [6600, 2700], [8600, 3900], [4100, 1300]]) { const px = Math.round(wx * k - X0), py = Math.round(wy * k - Y0); if (px < -12 || py < -12 || px > TILE + 12 || py > TILE + 12) continue; rect(g, px - 6, py, 13, 1, '#8c7f58'); for (const q of [-3, 0, 3]) rect(g, px + q, py - 2, 1, 5, '#8c7f58'); }
    tiles.set(id, c);
    return c;
  }
  function chart(g, W, H, k, budget = 10) {
    if (k !== tileScale) { tiles.clear(); tileScale = k; }
    const x0 = Math.round(map.x * k - W / 2), y0 = Math.round(map.y * k - H / 2), size = Math.round(WORLD.size * k);
    const started = performance.now();
    g.save(); g.beginPath(); g.rect(-x0, -y0, size, size); g.clip();
    for (let ty = Math.max(0, Math.floor(y0 / TILE)); ty * TILE < Math.min(size, y0 + H); ty++) for (let tx = Math.max(0, Math.floor(x0 / TILE)); tx * TILE < Math.min(size, x0 + W); tx++) {
      // Neue Kacheln nur, solange im Bild Zeit ist, der Rest folgt im nächsten
      if (!tiles.has(tx + '/' + ty) && performance.now() - started > budget) { rect(g, tx * TILE - x0, ty * TILE - y0, TILE, TILE, C.paper); continue; }
      g.drawImage(tile(tx, ty, k), tx * TILE - x0, ty * TILE - y0);
    }
    g.restore();
    // Kartenrand mit Teilung
    for (const [a, b, wide, high] of [[-x0 - 4, -y0 - 4, size + 8, 1], [-x0 - 4, size - y0 + 3, size + 8, 1], [-x0 - 4, -y0 - 4, 1, size + 8], [size - x0 + 3, -y0 - 4, 1, size + 8], [-x0 - 1, -y0 - 1, size + 2, 1], [-x0 - 1, size - y0, size + 2, 1], [-x0 - 1, -y0 - 1, 1, size + 2], [size - x0, -y0 - 1, 1, size + 2]]) rect(g, a, b, wide, high, C.coast);
    for (let i = 0; i < 20; i += 2) for (const [a, b, wide, high] of [[1, 0, 1, 0], [0, 1, 0, 1]].flatMap(([h]) => (h ? [[i * size / 20 - x0, -y0 - 3, size / 20, 2], [i * size / 20 - x0, size - y0 + 1, size / 20, 2]] : [[-x0 - 3, i * size / 20 - y0, 2, size / 20], [size - x0 + 1, i * size / 20 - y0, 2, size / 20]]))) rect(g, a, b, wide, high, C.coast);
  }
  // Name jedes Sektors in seiner Ecke. Ganz nah füllt ein Sektor das Bild, dann steht er auch unten rechts
  function sectorNames(g, W, H) {
    const step = SIM.SECTOR;
    const write = (name, x, y) => { for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ART.text(g, name, x + i, y + j, C.paper, 2); ART.text(g, name, x, y, '#6a4a24', 2); }; // heller Rand, damit es auch auf Land lesbar ist
    const names = [...WORLD.islands.filter((i) => i.name).map((i) => [i.name === WORLD.harbour.name ? WORLD.harbour : i, i.name]), ...WORLD.places.map(([n, x, y]) => [{ x, y }, I18N.pickText(n)])].map(([at, n]) => ({ ...project(at, W, H), w: String(n).length * 4 + 10 }));
    for (let y = 0; y < WORLD.size; y += step) for (let x = 0; x < WORLD.size; x += step) {
      const name = SIM.sectorOf({ x, y }), p = project({ x, y }, W, H), q = project({ x: x + step, y: y + step }, W, H);
      if (q.x < 0 || q.y < 0 || p.x > W || p.y > H) continue;
      // Steht dort schon ein Ortsname, rückt die Bezeichnung in eine freie Ecke
      const spots = [[p.x + 12, p.y + 5], [q.x - 12, p.y + 5], [p.x + 12, q.y - 15]], open = spots.find(([sx, sy]) => names.every((n) => Math.abs(n.x - sx) > n.w || Math.abs(n.y - sy - 5) > 14)) || spots[0];
      write(name, ...open);
      if (map.zoom === 2) write(name, q.x - 12, q.y - 15);
    }
  }
  // Windrose auf freiem Wasser im Südosten
  function rose(g, x, y, r) {
    for (let a = 0; a < 360; a += 5) { const far = a % 45 ? (a % 15 ? 0.94 : 0.9) : 0.84; line(g, x + Math.sin(a * RAD) * r * far, y - Math.cos(a * RAD) * r * far, x + Math.sin(a * RAD) * r, y - Math.cos(a * RAD) * r, '#a8946a'); }
    for (let i = 0; i < 8; i++) {
      const a = i * 45 * RAD, long = r * (i % 2 ? 0.48 : 0.78), sx = Math.sin(a), sy = -Math.cos(a);
      for (let j = 0; j < long; j++) {
        const w = Math.max(0, (1 - j / long) * r * 0.13 * Math.min(1, j / (r * 0.12)));
        line(g, x + sx * j, y + sy * j, x + sx * j - sy * w, y + sy * j + sx * w, i ? '#a8946a' : '#b5543c'); line(g, x + sx * j, y + sy * j, x + sx * j + sy * w, y + sy * j - sx * w, C.paper2);
      }
    }
  }
  const track = { game: null, points: [], last: -99 };
  // desk: Die Karte liegt als Bogen auf dem Kartentisch, der Tisch bleibt ringsum sichtbar
  const map = { x: 5000, y: 5000, zoom: 1, follow: true, desk: false };
  const mapScale = (W, H) => ((Math.min(W, H) - (map.desk ? 36 : 0)) / WORLD.size) * [1, 2.2, 5][map.zoom];
  const project = (p, W, H) => { const k = mapScale(W, H); return { x: W / 2 + (p.x - map.x) * k, y: H / 2 + (p.y - map.y) * k }; };
  const unproject = (x, y, W, H) => { const k = mapScale(W, H); return { x: map.x + (x - W / 2) / k, y: map.y + (y - H / 2) / k }; };
  function centre(W, H) {
    const k = mapScale(W, H), over = map.desk && !(map.follow && !map.zoom) ? 90 / k : 0; // Ganz herausgezoomt liegt der Bogen mittig
    for (const [axis, side] of [['x', W], ['y', H]]) { const half = side / 2 / k - over, all = half * 2 >= WORLD.size; map[axis] = all ? WORLD.size / 2 : SIM.clamp(map[axis], half, WORLD.size - half); }
  }
  // Schiff von oben: spitzer Bug, breite Mitte, heller Aufbau
  function marker(g, x, y, heading, color, size, cabin) {
    const dx = Math.sin(heading * RAD), dy = -Math.cos(heading * RAD), half = Math.max(1, size * 0.28);
    g.fillStyle = color;
    for (let i = -size; i <= size; i += 0.5) {
      const w = i > size * 0.25 ? half * (1 - (i - size * 0.25) / (size * 0.8)) : i < -size * 0.7 ? half * 0.7 : half;
      for (let j = -w; j <= w; j += 0.5) g.fillRect(Math.round(x + dx * i - dy * j), Math.round(y + dy * i + dx * j), 1, 1);
    }
    if (cabin) for (let i = -size * 0.2; i <= size * 0.15; i++) rect(g, x + dx * i - 0.5, y + dy * i - 0.5, 2, 2, cabin);
  }
  function ring(g, x, y, r, color, step, size = 1) { for (let a = 0; a < 360; a += step) rect(g, x + Math.cos(a * RAD) * r, y + Math.sin(a * RAD) * r, size, size, color); }
  function cross(g, x, y, r, color) { line(g, x - r, y - r, x + r, y + r, color, 0, 2); line(g, x - r, y + r, x + r, y - r, color, 0, 2); }
  // Einsatzziele und Täuschkörper auf der Karte
  function orders(g, W, H, k, s, t, label) {
    for (const q of s.plan?.goals || []) if (q.type === 'visit' && !SIM.met(s, q)) {
      const p = project(q, W, H), r = Math.max(9, q.r * k);
      ring(g, p.x, p.y, r, C.red, 8, 2); cross(g, p.x, p.y, 4, C.red); label(p.x, p.y + r + 14, I18N.T('meeting'), 'paper mark');
    }
    if (s.decoy) { const p = project(s.decoy, W, H); for (const i of [0, 1, 2]) ring(g, p.x, p.y, 3 + ((t * 5 + i * 5) % 15), C.sea2, 30); }
  }
  // Karte ohne Schiffe: Land, Windrose, Inselnamen und Hafen. Auch für den Karteneditor.
  // onDesk: { t: Uhr für Bewegungen, time: Bordzeit } für die Dinge auf dem Tisch, null im Editor (dort füllt die Karte das Bild)
  function paper(g, W, H, label, budget, onDesk = null) {
    map.desk = onDesk !== null;
    landChanged();
    centre(W, H);
    const k = mapScale(W, H), compass = project({ x: 7600, y: 8600 }, W, H), rr = Math.min(60, 900 * k);
    if (map.desk) TABLE.desk(g, W, H, Math.round(W / 2 - map.x * k), Math.round(H / 2 - map.y * k), Math.round(WORLD.size * k), onDesk); else rect(g, 0, 0, W, H, C.paper2);
    chart(g, W, H, k, budget);
    if (map.desk) sectorNames(g, W, H);
    if (SIM.depthAt(7600, 8600) > 60 && compass.x > -rr && compass.x < W + rr && compass.y > -rr && compass.y < H + rr) {
      const size = Math.ceil(rr) * 2 + 3;
      g.drawImage(cached('rose', size, size, (c) => rose(c, size >> 1, size >> 1, rr)), Math.round(compass.x) - (size >> 1), Math.round(compass.y) - (size >> 1));
    }
    for (const i of WORLD.islands) if (i.name && i.name !== WORLD.harbour.name) { const p = project(i, W, H); label(p.x, p.y, i.name, 'paper isle'); }
    for (const [name, x, y] of WORLD.places) { const p = project({ x, y }, W, H); label(p.x, p.y, I18N.pickText(name), 'paper isle'); }
    const h = project(WORLD.harbour, W, H), hr = WORLD.harbour.r * k;
    ring(g, h.x, h.y, hr, C.red, 6, 2);
    // Anker als Hafenzeichen
    rect(g, h.x - 1, h.y - 6, 2, 13, C.red); rect(g, h.x - 3, h.y - 3, 6, 2, C.red); disc(g, h.x - 1, h.y - 7, 2, C.red); rect(g, h.x - 1, h.y - 7, 1, 1, C.paper);
    rect(g, h.x - 5, h.y + 5, 10, 2, C.red); rect(g, h.x - 7, h.y + 2, 2, 4, C.red); rect(g, h.x + 5, h.y + 2, 2, 4, C.red);
    label(h.x, h.y + Math.max(18, hr + 12), WORLD.harbour.name, 'paper');
  }
  // Kartentisch. Allein zeigt die Karte keine Schiffe: Peilungen stehen auf dem Meldezettel, Linien und Kurse misst der Spieler (table.js).
  // In der schnellen Arcade-Runde bleibt dafür keine Zeit, dort trägt die Besatzung alles ein. In der taktischen stehen
  // zusätzlich nur Sonar-Echos, die Richtung eines fremden Sonars und das eigene Flugzeug auf der Karte.
  // top: Höhe der Knöpfe oben, darunter liegt die Lupe
  function sea(g, W, H, s, t, label, top = 0) {
    map.desk = true;
    const fast = s.arcade?.style === 'fast';
    if (map.follow) { map.x = s.boat.x; map.y = s.boat.y; }
    const covered = fast ? [] : TABLE.covers(s, W, H, top), name = label;
    if (covered.length) label = (x, y, ...rest) => { if (covered.every((q) => Math.hypot(x - q.x, y - q.y) > q.r)) name(x, y, ...rest); }; // Unter Lupe und Winkelmesser stören Ortsnamen
    paper(g, W, H, label, undefined, { t, time: s.time });
    const k = mapScale(W, H);
    TABLE.weights(g, Math.round(W / 2 - map.x * k), Math.round(H / 2 - map.y * k), Math.round(WORLD.size * k));
    const buoys = (s.drill && SIM.drillOf(s).buoys) || [];
    buoys.forEach((q, i) => {
      const p = project(q, W, H), next = q.step === s.drill.step;
      if (next) ring(g, p.x, p.y, 14, C.red, 12, 2);
      disc(g, p.x, p.y, 6, C.coast); disc(g, p.x, p.y, 5, q.step < s.drill.step ? C.paper2 : C.red); rect(g, p.x - 2, p.y - 3, 4, 2, C.bone);
      label(p.x, p.y + 26, I18N.T('buoy', { n: i + 1 }), next ? 'paper mark' : 'paper');
    });
    if (s.zone) {
      const z = project(s.zone, W, H), r = s.zone.r * k;
      ring(g, z.x, z.y, r, C.red, 1.5, 2);
    }
    const b = project(s.boat, W, H);
    orders(g, W, H, k, s, t, label);
    if (fast && s.waypoint) {
      const w = project(s.waypoint, W, H);
      line(g, b.x, b.y, w.x, w.y, C.red, 5, 2);
      ring(g, w.x, w.y, 9, C.red, 10); cross(g, w.x, w.y, 5, C.red);
    }
    if (fast) for (const q of s.torpedoes) { const p = project(q, W, H); line(g, p.x, p.y, p.x - Math.sin(q.heading * RAD) * 14, p.y + Math.cos(q.heading * RAD) * 14, C.redLight, 2); marker(g, p.x, p.y, q.heading, C.red, 5); }
    for (const ship of s.ships) {
      const c = s.contacts[ship.id];
      if (ship.sunkAt !== undefined) {
        const p = project(ship, W, H);
        cross(g, p.x, p.y, 5, C.ink);
        continue;
      }
      if (!c || !s.arcade) continue;
      if (fast ? c.heard : c.ping) {
        const a = SIM.bearing(s.boat, ship) * RAD;
        line(g, b.x, b.y, b.x + Math.sin(a) * W * 2, b.y - Math.cos(a) * W * 2, SIM.isEscort(ship.id) ? C.red : C.sea1, 4, 2);
      }
      const age = s.time - c.time;
      if (c.echo) {
        // Sonar-Echo: nur ein Kreis, irgendwo darin war das Boot
        if (age > ARENA.RULES.sonar.fresh) continue;
        const p = project(c, W, H), r = Math.max(8, (c.r || ARENA.RULES.sonar.error) * k);
        g.globalAlpha = 1 - (age / ARENA.RULES.sonar.fresh) * 0.7;
        ring(g, p.x, p.y, r, C.red, 10, 3); ring(g, p.x, p.y, r * 0.7, C.red, 20, 1);
        rect(g, p.x - 2, p.y - 2, 4, 4, C.red); g.globalAlpha = 1;
        continue;
      }
      if (fast && age < 900 && (c.seen || Math.floor(t * 2) % 2 || age > 60)) {
        const p = project(c, W, H);
        g.globalAlpha = c.seen ? 1 : 0.5;
        marker(g, p.x, p.y, c.heading, SIM.isEscort(ship.id) ? C.red : C.sea2, map.zoom * 2 + 6, C.paper);
        g.globalAlpha = 1;
        if (map.zoom === 2) label(p.x, p.y - 20, I18N.pickText(SIM.defs[ship.id].short), 'paper' + (SIM.isEscort(ship.id) ? ' mark' : ''));
      }
    }
    const ping = s.arcade && s.arcade.ping, since = ping ? s.time - ping.t : 99;
    if (since < 8) {
      const o = project(ping, W, H), r = (since / 8) * ARENA.RULES.sonar.range * k;
      g.globalAlpha = 1 - since / 8;
      ring(g, o.x, o.y, r, C.sea2, 2, 2); ring(g, o.x, o.y, r * 0.86, C.sea2, 4);
      g.globalAlpha = 1;
    }
    // Eigene Fahrtspur, Wasserbomben, Granaten und Einschläge
    if (track.game !== s || s.time < track.last) { track.game = s; track.points = []; track.last = -99; }
    if (s.time - track.last > 12) { track.last = s.time; track.points.push([s.boat.x, s.boat.y]); if (track.points.length > 240) track.points.shift(); }
    for (const [x, y] of track.points) { const p = project({ x, y }, W, H); if (Math.hypot(p.x - b.x, p.y - b.y) > 9) rect(g, p.x, p.y, 1, 1, '#5b6a62'); }
    if (!fast) TABLE.marks(g, W, H, s, label);
    for (const q of (fast && s.charges) || []) { const p = project(q, W, H); disc(g, p.x, p.y, 3, C.ink); rect(g, p.x - 1, p.y - 1, 2, 2, Math.floor(t * 5) % 2 ? C.redLight : C.lamp); }
    for (const q of (fast && s.shells) || []) { const p = project(q, W, H); disc(g, p.x, p.y, 2, C.redDark); rect(g, p.x, p.y, 1, 1, C.lamp); }
    for (const q of (fast && s.blasts) || []) { const p = project(q, W, H), age = (s.time - q.t) / 9; if (age >= 0 && age < 1) { ring(g, p.x, p.y, 3 + age * 12, C.red, 24, 2); ring(g, p.x, p.y, 2 + age * 6, C.redLight, 40, 2); } }
    for (const q of s.planes || []) { const p = project(q, W, H); ART.planeTop(g, p.x, p.y, q.heading, q.own); }
    const a = s.boat.heading * RAD;
    line(g, b.x, b.y, b.x + Math.sin(a) * 34, b.y - Math.cos(a) * 34, C.ink, 2, 2);
    marker(g, b.x, b.y, s.boat.heading, C.paper, 12); marker(g, b.x, b.y, s.boat.heading, C.ink, 10, C.lamp);
    if (!fast) TABLE.tools(g, W, H);
    { const sway = SIM.isSurfaced(s) ? 1 : 0.4; root.RELIEF?.room(g, W, H, [{ x: W * 0.47 + Math.sin(t * 0.7) * 24 * sway, y: H * 0.42 + Math.sin(t * 0.53 + 1) * 16 * sway, z: 70, r: Math.max(W, H) * 0.7, color: C.lamp, power: 0.8 }], { strength: 0.55, ambient: 0.37, gain: 0.18, gloss: 0, calm: 0, marks: TABLE.flats(Math.round(W / 2 - map.x * k), Math.round(H / 2 - map.y * k), Math.round(WORLD.size * k)) }); } // die Karte selbst bekommt nur TABLE.light
    TABLE.light(g, W, H, t, SIM.isSurfaced(s) ? 1 : 0.4);
    if (!fast) { TABLE.zoom(g, W, H, top); TABLE.lens(g, W, top); }
  }

  // Eikhaven von See: Häuser am Hafen und ein Leuchtturm
  const TOWN = [[1080, 8560, 14, C.red], [1130, 8640, 18, '#d9cba6'], [1190, 8700, 12, C.sea1], [1040, 8480, 16, '#e59d3c'], [1240, 8790, 15, C.bone], [980, 8420, 13, C.redLight]]
    .map(([x, y, w, c], i) => ({ x, y, w, c, h: 6 + (i % 3) * 1.5, up: 4 + (i % 2) * 5 })).concat({ x: 1290, y: 8880, w: 7, h: 26, up: 8, tower: true });

  // Vier Pixel breiter gerasterter Verlauf nach unten, eine Spalte je Aufruf spart viele Einzelpunkte
  const strips = new Map();
  function fadeStrip(color, h) {
    const id = color + h;
    if (!strips.has(id)) {
      if (strips.size > 300) strips.clear();
      const c = layer(4, h), k = c.getContext('2d');
      for (let y = 0; y < h; y++) for (let x = 0; x < 4; x++) if (BAYER[(y & 3) * 4 + x] / 16 > y / h) rect(k, x, y, 1, 1, color);
      strips.set(id, c);
    }
    return strips.get(id);
  }

  // Land von See aus: bewaldeter Kamm, Hang im Abendlicht, Vorhügel und Strand. haze: 0 nah, 1 mittel, 2 fern
  // Mit der Entfernung geht die Farbe in die des Himmels über, nachts bleibt nur ein Umriss im Mondlicht.
  let landAt = -1, LAND = null;
  function landTones(day) {
    if (landAt === day.step) return;
    landAt = day.step;
    const air = mix(mix(day.sky[2], day.sky[4], 0.4), day.sea[1], 0.18), dark = day.stars * 0.72, warm = Math.max(0, 1 - Math.abs(day.sun) * 2.2) * 0.16;
    const tone = (c, far) => mix(mix(mix(c, day.sky[3], warm), '#141f3d', dark), air, far);
    LAND = [0, 0.42, 0.72].map((far, haze) => {
      const [color, edge, shore, rock] = ['#4c5a3c', '#8b9548', '#b79f6c', '#8a7f70'].map((c) => tone(c, far)), low = tone('#33402f', far);
      return { color, edge, shore, rock, low, front: tone('#5a6a42', far), frontEdge: haze ? edge : tone('#75803f', far), foam: mix(C.foam, '#4a6282', day.stars * 0.6) };
    });
  }
  const hazeAt = (away) => (away > 4500 ? 2 : away > 2200 ? 1 : 0);
  // Eine Bildspalte Land. p: h und h2 = Höhe von Kamm und Vorhügel, tree und bush = Bäume darauf, face = Felswand, crack = Zufall für deren Farbe,
  // roll = Lage des Schattens am Vorhügel, chips = helle Stellen im Fels (Versatz in Bildpunkten oder null), foam = Brandung, wet = Farbe des Spiegelbilds oder null
  function landColumn(g, x, horizon, haze, low3, p) {
    const { h, h2 } = p, L = LAND[haze], y = horizon - h + 1;
    // Spiegelbild, nach unten gerastert auslaufend, davor Brandung
    if (p.wet) { const mirror = Math.min(low3, Math.round(h * 0.45)); for (let j = 0; j < mirror; j++) if (BAYER[(j & 3) * 4 + (x & 3)] / 16 > 0.12 + j / mirror * 0.9) rect(g, x, horizon + 2 + j, 1, 1, p.wet); }
    if (haze < 2 && p.foam) rect(g, x, horizon + 1, 1, haze ? 1 : 2, L.foam);
    // Nadelbäume auf dem Kamm
    if (p.tree >= 1 && haze < 2) rect(g, x, y - p.tree, 1, p.tree + 1, L.low);
    if (ground) landForm(x, y, horizon, p);
    rect(g, x, y, 1, h + 1, L.color); rect(g, x, y, 1, Math.max(1, h * 0.05), L.edge);
    if (h < 6) return;
    const fade = Math.ceil(h * 0.3); g.drawImage(fadeStrip(L.edge, fade), x & 3, 0, 1, fade, x, y, 1, fade);
    if (h2 > 2) {
      const y2 = horizon - h2 + 1;
      if (p.bush >= 1 && !haze) rect(g, x, y2 - p.bush, 1, p.bush, L.low);
      rect(g, x, y2, 1, h2, L.front); rect(g, x, y2, 1, Math.max(1, h2 * 0.08), L.frontEdge); rect(g, x, y2 + h2 * p.roll, 1, h2 * 0.5, L.low);
    }
    // Felswände: helle Kanten, dunkle Risse
    const face = p.face;
    if (face > 2) { const c = L.rock; rect(g, x, horizon - face + 1, 1, face, p.crack > 0.75 ? shade(c, -0.3) : p.crack < 0.25 ? shade(c, 0.2) : c); rect(g, x, horizon - face + 1, 1, 1, shade(c, 0.4)); for (let j = 1; j < 4 && face > 10; j++) if (p.chips[j] !== null) rect(g, x, horizon - face * j / 4 + p.chips[j], 1, 1, shade(c, -0.25)); }
    rect(g, x, horizon - Math.max(1, h * 0.05) + 1, 1, Math.max(1, h * 0.05), L.shore);
  }
  // Normal Map für dieselbe Spalte. Steigt der Kamm nach rechts an, zeigt der Hang nach links. Von nahem wölben sich darauf Baumkronen, 9 m breit.
  // p.cell: Ort quer zum Blick in Kronenbreiten, p.crown: Kronenhöhe in Bildpunkten
  // p.lean: Neigung des Kamms, aus den Spalten links davon gemittelt
  let ground = null;
  function leaning(slopes, haze, i, h) {
    const q = slopes[haze] ||= { i: -9, h: 0, s: 0 };
    q.s = q.i === i - 1 ? q.s * 0.75 + SIM.clamp(h - q.h, -3, 3) * 0.25 : 0; q.i = i; q.h = h;
    return -q.s * 1.1;
  }
  function landForm(x, y, horizon, p) {
    const put = (top, high, nx, ny) => { if (high < 1) return; ground.fillStyle = RELIEF.tone(nx, ny); ground.fillRect(x, Math.round(top), 1, Math.round(high)); };
    const { lean } = p, y2 = horizon - p.h2 + 1;
    if (p.tree >= 1) put(y - p.tree, p.tree, lean, 0.25);
    put(y, p.h * 0.25 + 1, lean, 0.65); put(y + p.h * 0.25, p.h * 0.75 + 1, lean, 0.4);
    if (p.h2 > 2) { put(y2, p.h2 * 0.2 + 1, lean, 0.7); put(y2 + p.h2 * 0.2, p.h2 * 0.8 + 1, lean * 0.6, 0.3); }
    if (p.crown >= 4) for (let j = 0, high = p.crown * 0.7; j * high < p.h; j++) {
      const at = p.cell + (j % 2) / 2, u = at - Math.floor(at) - 0.5, r = hash(Math.floor(at) * 3 + j * 17), top = y + j * high + r * high * 0.4;
      if (r > 0.25) { put(top, high * 0.45, lean + u * 0.5, 0.6); put(top + high * 0.45, high * 0.45, lean + u * 0.45, 0.2); }
    }
    if (p.face > 2) put(horizon - p.face + 1, p.face, (p.crack - 0.5) * 1.2, 0);
  }
  const shores = {};
  // Beide Arten von Land liefern je Peilung (at, im Bogenmaß) eine Spalte { near, parts }. near: Abstand zum Ufer, Infinity ohne Land.
  // parts: Stücke von hinten nach vorn, jedes mit haze und den Angaben für landColumn
  function island(i, b, f, day) {
    const full = Math.hypot(i.x - b.x, i.y - b.y), away = full - i.r, brg = SIM.bearing(b, i), half = Math.asin(Math.min(0.98, i.r / full)) / RAD;
    const near = Math.max(60, away), tall = (i.r * 0.13 / near) * f, haze = hazeAt(away), none = { near: Infinity, parts: [] };
    const px = f / near, cells = Math.round(i.r / 9), wet = mix(LAND[haze].color, day.sea[1], 0.45);
    return (at) => {
      const u = SIM.angleDiff(at / RAD, brg) / half;
      if (Math.abs(u) >= 1) return none;
      const dome = tall * Math.pow(1 - u * u, 0.7), fine = 0.02 * Math.sin(u * 71 + i.seed) + 0.012 * Math.sin(u * 163);
      const h = Math.round(dome * (0.75 + 0.2 * Math.sin(u * 6 + i.seed) + 0.07 * Math.sin(u * 23 + i.seed * 3) + fine)), h2 = Math.round(dome * (0.42 + 0.14 * Math.sin(u * 9 + i.seed * 2) + 0.05 * Math.sin(u * 31 + i.seed) + fine));
      if (h < 1) return none;
      const cell = (u + 1) * cells, id = Math.floor(cell), v = hash(id + i.seed * 50), slim = 1 - Math.abs(cell - id - 0.5) * 1.8, rock = Math.sin(u * 11 + i.seed * 4) + 0.4 * Math.sin(u * 47 + i.seed);
      return { near, parts: [{ haze, h, h2, cell, crown: 9 * px, wet, foam: hash(Math.floor((u + 1) * cells * 0.7)) > 0.35,
        tree: v > 0.45 ? (5 + v * 8) * px * slim : 0, bush: hash(id + i.seed * 90) > 0.5 ? (3 + v * 5) * px * slim : 0,
        roll: 0.55 + 0.1 * Math.sin(u * 37 + i.seed) + 0.1 * hash(Math.floor(cell * 2)), face: Math.round(Math.min(h2, h) * SIM.clamp((rock - 0.35) * 0.9, 0, 0.62)), crack: hash(id * 3 + i.seed),
        chips: [0, 1, 2, 3].map((j) => (hash(id + j * 9) > 0.4 ? Math.sin(cell * 0.6 + j) * 2 : null)) }] };
    };
  }

  // Echte Küste: Für jede Spalte läuft ein Strahl übers Wasser, bis er auf Land trifft, und misst dort die Hügel.
  // Dahinter kann weiteres Land aufragen, deshalb bis zu drei Stücke je Spalte. Ufer und Kamm werden zwischen den Messpunkten eingegrenzt,
  // sonst zittert der Umriss, wenn sich das Boot bewegt.
  const hilly = (x, y) => 0.72 + 0.16 * Math.sin(x / 210 + y / 330) + 0.12 * Math.sin(y / 170 - x / 260) + 0.05 * Math.sin(x / 47 + y / 61) + 0.02 * Math.sin(x / 17 - y / 23);
  const heightAt = (x, y, inland) => 95 * (1 - Math.exp(-inland / 230)) * hilly(x, y);
  function coastline(b, f, day, far) {
    return (at) => {
      const spans = [], dx = Math.sin(at), dy = -Math.cos(at);
      for (let s = 20, last = 0, free = 0; s < far && spans.length < 3;) {
        const off = SIM.depthAt(b.x + dx * s, b.y + dy * s) * 6;
        if (b.x + dx * s < 0 || b.y + dy * s < 0 || b.x + dx * s > WORLD.size || b.y + dy * s > WORLD.size) break;
        if (off > 0) { last = s; free = off; s += Math.max(14, off * 0.95); continue; }
        if (free > 0) s = last + (s - last) * free / (free - off); // genau an der Uferlinie
        const X = b.x + dx * s, Y = b.y + dy * s, step = Math.max(18, s * 0.012);
        let q = s, inland = 0, before = 0, rose = 0, older = 0, top = 0, hill = 0, peak = s, left = 0, right = 0;
        for (; q < s + 1500; q += step) {
          const u = b.x + dx * q, v = b.y + dy * q; inland = -SIM.depthAt(u, v) * 6;
          if (q === s) inland = Math.max(0, inland);
          if (inland < 0 || u < 0 || v < 0 || u > WORLD.size || v > WORLD.size) break;
          const rise = heightAt(u, v, inland) / Math.max(60, q);
          if (rise > top) { top = rise; peak = q; left = rose; right = 0; } else if (peak === q - step) right = rise;
          if (inland < 130) hill = Math.max(hill, rise); else if (before < 130) hill = Math.max(hill, rose + (rise - rose) * (130 - before) / (inland - before));
          before = inland; rose = rise;
        }
        if (left && right) peak += step * SIM.clamp((left - right) / (2 * (left - 2 * top + right) || -1), -0.5, 0.5); // Scheitel zwischen den Messpunkten
        spans.push({ s, X, Y, top, hill, tx: b.x + dx * peak, ty: b.y + dy * peak });
        if (inland >= 0) break; // Hinter breitem Land ist nichts mehr zu sehen
        s = q; free = 0;
      }
      const parts = spans.map(({ s, X, Y, top, hill, tx, ty }, n) => {
        const haze = hazeAt(s), px = f / Math.max(60, s), h = Math.max(1, Math.round(top * f)), h2 = Math.min(h, Math.round(hill * f * 0.8));
        // Bäume und Felsen hängen am Ort, nicht am Blick. Gezählt wird quer zur Blickrichtung, sonst würden sie breitgezogen.
        const cell = (Math.abs(dy) > Math.abs(dx) ? tx : ty) / 9, id = Math.floor(cell), v = hash(id), slim = 1 - Math.abs(cell - id - 0.5) * 1.8, foot = Math.floor(X / 12) + Math.floor(Y / 12) * 7, rock = Math.sin(X / 90 + Y / 130) + 0.4 * Math.sin(X / 31 - Y / 27);
        return { haze, h, h2, cell, crown: 9 * px, wet: n ? null : mix(LAND[haze].color, day.sea[1], 0.45), foam: !n && hash(foot) > 0.35,
          tree: v > 0.45 ? (5 + v * 8) * px * slim : 0, bush: hash(id + 90) > 0.5 ? (3 + v * 5) * px * slim : 0,
          roll: 0.55 + 0.1 * Math.sin(X / 25 + Y / 31) + 0.1 * hash(foot), face: Math.round(h2 * SIM.clamp((rock - 0.35) * 0.9, 0, 0.62)), crack: hash(foot * 3),
          chips: [0, 1, 2, 3].map((j) => (hash(foot + j * 9) > 0.4 ? Math.sin(cell * 0.6 + j) * 2 : null)) };
      });
      return { near: spans.length ? spans[0].s : Infinity, parts: parts.reverse() };
    };
  }

  // Zeichnet Land auf ein Band rund um den Betrachter und von dort ins Bild. Jede Spalte des Bandes gehört fest zu einer Peilung:
  // Beim Schwenken verschiebt sich das Band um ganze Bildpunkte, Umriss und Bäume bleiben dabei gleich, und nur am Rand kommt Neues dazu.
  // Fährt das Boot, entsteht über bis zu SPREAD Bilder verteilt ein zweites Band und löst das erste im Ganzen ab. So dauert kein Bild lange.
  const SLOT = 32, SPREAD = 4;
  // Wie viele von total Feldern sind in diesem Bild dran, wenn sich das Land um speed Bildpunkte je Bild verschiebt?
  const share = (total, speed) => Math.ceil(total / SIM.clamp(Math.floor(1 / Math.max(0.01, speed)), 1, SPREAD));
  // Welche Spalte des Bandes, gezählt ab der Blickmitte, gehört zu welcher Bildspalte? Stücke { x, n, at } mit je n Spalten ohne Lücke
  function bandRuns(W, f) {
    const runs = [];
    for (let x = 0; x < W; x++) { const at = Math.round(Math.atan((x - W / 2) / f) * f), q = runs.at(-1); if (q && q.at + q.n === at) q.n++; else runs.push({ x, n: 1, at }); }
    return runs;
  }
  const benches = {}; // Flächen, auf denen neue Felder nebeneinander entstehen und in einem Rutsch beleuchtet werden
  // Zeichnet die Felder list auf das Band q. Ein Feld sind SLOT Spalten, das Band ist ein Ring aus shore.count Feldern
  function paintBand(shore, q, list, scan) {
    if (!list.length) return;
    if (Object.keys(benches).length > 6) for (const id of Object.keys(benches)) delete benches[id]; // alte Fenstergrößen
    const { high, top, low, count } = shore, room = list.length > SPREAD ? count : SPREAD, bench = benches[room + 'x' + high] ||= { c: layer(room * SLOT, high), form: layer(room * SLOT, high) };
    const k = bench.c.getContext('2d'), m = bench.form.getContext('2d'), to = q.c.getContext('2d'), column = scan(q);
    k.clearRect(0, 0, room * SLOT, high); m.clearRect(0, 0, room * SLOT, high); ground = q.lights.length ? m : null;
    list.forEach((c, j) => {
      const slopes = [], slot = q.slots[((c % count) + count) % count] = { c, hit: new Float32Array(SLOT), near: Infinity };
      for (let n = ground ? -6 : 0; n < SLOT; n++) { // ein paar Spalten Anlauf, damit die Neigung am Feldrand passt
        const i = c * SLOT + n, { near, parts } = column(i / shore.f);
        for (const p of parts) { p.lean = leaning(slopes, p.haze, i, p.h); if (n >= 0) landColumn(k, j * SLOT + n, top, p.haze, low, p); }
        if (n >= 0) { slot.hit[n] = near; slot.near = Math.min(slot.near, near); }
      }
    });
    ground = null;
    if (q.lights.length) RELIEF.bake(k, q.lights, { map: bench.form, ambient: 0.4, gain: 0.3 });
    list.forEach((c, j) => { const at = ((c % count) + count) % count * SLOT; to.clearRect(at, 0, SLOT, high); to.drawImage(bench.c, j * SLOT, 0, SLOT, high, at, 0, SLOT, high); });
  }
  // away: Abstand zum nächsten Land, far: Sichtweite, scan(ort): liefert für diesen Ort des Bootes die Spalten, siehe island und coastline
  function shoreImage(g, key, W, H, horizon, b, f, t, day, away, far, scan, mask) {
    const shore = shores[key] ||= {}, id = [W, H, f, far].join();
    if (shore.id !== id) {
      const runs = bandRuns(W, f), low = Math.round(H * 0.1), top = Math.round(H / 2) + 8, first = runs[0].at, last = runs.at(-1).at + runs.at(-1).n, count = Math.ceil((last - first) / SLOT) + 2, high = top + 2 + low;
      const band = () => ({ c: layer(count * SLOT, high), slots: [] });
      Object.assign(shore, { id, f, runs, low, top, first, last, count, high, turn: scope.bearing, now: null, next: null, spare: [band(), band()], x: b.x, y: b.y, hit: new Float32Array(W), c: layer(W, high) });
    }
    const { high, top, low, count } = shore, held = (q, c) => q.slots[((c % count) + count) % count]?.c === c;
    shore.turn += SIM.angleDiff(scope.bearing, shore.turn); // läuft über Nord hinweg weiter
    const base = Math.round(shore.turn * RAD * f), want = [];
    for (let c = Math.floor((base + shore.first) / SLOT); c * SLOT < base + shore.last; c++) want.push(c);
    const lights = root.RELIEF?.ready() ? RELIEF.toward(skylights(day, H, f / scope.zoom), scope.bearing) : [], lit = JSON.stringify(lights) + day.step;
    const start = () => Object.assign(shore.spare.pop(), { slots: [], x: b.x, y: b.y, lights, lit });
    // So viele Bildpunkte verschiebt sich das nächste sichtbare Land auf dieser Strecke
    const near = Math.max(60, away, Math.min(far, ...(shore.now?.slots || []).filter((q) => want.includes(q?.c)).map((q) => q.near)) / 2), shift = (p) => Math.hypot(b.x - p.x, b.y - p.y) * f / near;
    const speed = shift(shore); shore.x = b.x; shore.y = b.y;
    if (shore.now && shift(shore.now) > 8) { shore.spare.push(shore.now); shore.now = null; } // woanders, etwa nach einem Neustart
    if (!shore.now) { if (shore.next) shore.spare.push(shore.next); shore.next = null; shore.now = start(); shore.shown = null; }
    const gaps = want.filter((c) => !held(shore.now, c));
    if (gaps.length) { paintBand(shore, shore.now, gaps, scan); shore.shown = null; }
    if (!shore.next && (shift(shore.now) > 0.5 || shore.now.lit !== lit)) shore.next = start();
    if (shore.next) {
      paintBand(shore, shore.next, want.filter((c) => !held(shore.next, c)).slice(0, share(want.length, speed)), scan);
      if (want.every((c) => held(shore.next, c))) { shore.spare.push(shore.now); shore.now = shore.next; shore.next = null; shore.shown = null; }
    }
    if (shore.shown !== base) {
      shore.shown = base; const k = shore.c.getContext('2d'), size = count * SLOT; k.clearRect(0, 0, W, high);
      for (const { x, n, at } of shore.runs) {
        const from = (((base + at) % size) + size) % size, first = Math.min(n, size - from); // über das Ende des Rings hinweg in zwei Teilen
        k.drawImage(shore.now.c, from, 0, first, high, x, 0, first, high); if (first < n) k.drawImage(shore.now.c, 0, 0, n - first, high, x + first, 0, n - first, high);
        for (let j = 0; j < n; j++) { const i = (from + j) % size; shore.hit[x + j] = shore.now.slots[Math.floor(i / SLOT)].hit[i % SLOT]; }
      }
    }
    // Bildspalte für etwas, das fest an Land steht
    shore.toX = (brg) => Math.round(W / 2 + Math.tan(SIM.clamp((Math.round((shore.turn + SIM.angleDiff(brg, shore.turn)) * RAD * f) - base) / f, -1.4, 1.4)) * f);
    for (const q of [g, mask]) q?.drawImage(shore.c, 0, 0, W, top + 2, 0, horizon - top, W, top + 2);
    for (let j = 0; j < low; j += 3) g.drawImage(shore.c, 0, top + 2 + j, W, 3, Math.round(Math.sin(t * 1.6 + j * 0.7) * (1 + j * 0.06)), horizon + 2 + j, W, 3);
    return shore;
  }

  // Farbstich für alles auf dem Wasser. far: 0 nah bis 1 am Rand der Sichtweite. In der Arcade-Runde bleibt es heller, dort tragen Boote keine Lichter
  const veil = (day, far, bright) => [['#141f3d', day.stars * (bright ? 0.3 : 0.5)], [day.sky[4], 0.26 * far]];
  // Schiff mit gewelltem Spiegelbild. Beides kommt aus demselben Puffer.
  let deck = null;
  // In 3D reicht das nahe Ende eines Schiffs etwas unter die Wasserlinie seiner Mitte
  const keelRoom = (d, k, away) => (root.SOLID?.KINDS.has(d.kind) && SOLID.ready() ? SOLID.dip(d.length, k, away) : 0);
  function afloat(g, view, d, low, x, base, k, aspect, t, steps, away) {
    const length = low ? 7 : d.length, half = Math.ceil(length * k * 0.5 + 56 * k + 4), up = Math.ceil(66 * k + 4), all = up + (low ? 0 : keelRoom(d, k, away));
    // Stark vergrößert ragt das Schiff weit aus dem Bild, dann wird nur der sichtbare Teil gezeichnet
    const big = half * 2 > 1000, left = big ? Math.max(Math.round(x) - half, -40) : Math.round(x) - half, w = big ? Math.min(Math.round(x) + half, view + 40) - left : half * 2;
    if (w <= 0) return () => {};
    if (!deck || deck.width < w || deck.height < all) deck = layer(Math.max(w, deck?.width || 0), Math.max(all, deck?.height || 0));
    const q = deck.getContext('2d'); q.clearRect(0, 0, deck.width, deck.height);
    tinted(steps, () => ART.ship(q, low ? 'mast' : d.kind, length, big ? Math.round(x) - left : half, up, k, aspect, t + d.length, false, low ? 0 : away));
    if (!low && k > 0.3) for (let j = 0, deep = Math.min(up, 30 * k); j < deep * 0.6; j++) { // wird nach unten dünner und breiter gewellt
      if (j / (deep * 0.6) > BAYER[(j & 3) * 4 + 1] / 16 + 0.35) continue;
      g.globalAlpha = 0.5 * (1 - j / (deep * 0.7)); g.drawImage(deck, 0, up - 1 - Math.floor(j * 1.6), w, 1, left + Math.round(Math.sin(t * 2 + j * 0.8) * (0.6 + j * 0.08)), Math.round(base) + 1 + j, w, 1);
    }
    g.globalAlpha = 1;
    return (to = g) => to.drawImage(deck, 0, 0, w, all, left, Math.round(base) - up, w, all);
  }

  // Sinkendes Schiff: Das Heck sackt weg, der Bug hebt sich. Dafür wird das Bild spaltenweise versetzt.
  let tilt = null;
  function sinkingShip(g, W, H, d, x, base, k, aspect, t, age, steps, away) {
    if (!tilt || tilt.width !== W || tilt.height !== H) tilt = layer(W, H);
    const q = tilt.getContext('2d'), dir = Math.sin(aspect * RAD), half = Math.max(Math.abs(dir), 0.15) * d.length * k / 2, slope = Math.min(1, age * 2) * 0.34 * dir;
    q.clearRect(0, 0, W, H); tinted(steps, () => ART.ship(q, d.kind, d.length, x, base, k, aspect, t + d.length, false, away));
    const drop = age * 34 * k, from = Math.max(0, Math.floor(x - half - 40 * k)), to = Math.min(W, Math.ceil(x + half + 40 * k));
    const wide = Math.min(8, Math.max(1, Math.floor(1 / Math.max(0.01, Math.abs(slope))))), top = Math.max(0, Math.floor(base - 75 * k)), high = Math.min(H, Math.ceil(base) + 2) - top;
    for (let i = from; i < to; i += wide) g.drawImage(tilt, i, top, wide, high, i, top + Math.round(drop - (i - x) * slope), wide, high);
  }
  // Gemeinsame Teile für Vor- und Achterschiff von der Brücke aus. half(v): halbe Deckbreite, v läuft vom Ende des Schiffs (0) zum Betrachter (1)
  function deckLook(b, H, brg, lamps) {
    const ship = ART.planOf(b.type).surface, c = ship ? '#a08a5b' : '#7d958b';
    const lights = root.RELIEF?.ready() ? RELIEF.toward(lamps, brg, { floor: true, step: 15 }) : null;
    return { lights, sign: lights ? lights.map((q) => q.x.toFixed(2) + q.y.toFixed(2) + q.power).join() : '', ship, c, high: Math.min(110, Math.round(H * 0.22)), wide: ship ? 100 : 72, light: shade(c, 0.25), dark: shade(c, -0.22), deep: shade(c, -0.45), flank: ship ? '#5d6f72' : C.hullDark };
  }
  function deckHull(g, key, d, x, top, half, variant) {
    const { ship, high, wide, c, light, dark, deep, flank } = d, span = wide + 14, hull = cached(key, span * 2, high + 6, (g) => {
      const x = span, top = 0;
      for (let y = 0; y < high + 6; y++) {
        const v = y / high, w = half(v), wall = Math.round(9 * v), at = top + y, near = 1 / Math.max(0.05, v);
        rect(g, x - w - wall, at, wall + 1, 1, shade(flank, 0.12)); rect(g, x + w, at, wall + 1, 1, shade(flank, -0.25)); // Bordwand
        rect(g, x - w, at, w * 2, 1, c);
        const slat = Math.floor(9 * Math.log(v + 0.12) * 4) !== Math.floor(9 * Math.log(v + 0.12 + 1 / high) * 4), walk = Math.round(w * (ship ? 0.9 : 0.42)); // Querfugen rücken zum Bug hin zusammen
        if (slat && w > 5) rect(g, x - walk, at, walk * 2, 1, dark);
        if (!ship) { rect(g, x - walk, at, 1, 1, deep); rect(g, x + walk, at, 1, 1, deep); if (Math.floor(near * 4) % 2 && w > 14) for (const q of [-0.72, 0.68]) rect(g, x + q * w, at, Math.max(2, w * 0.07), 1, deep); } // Laufsteg und Flutschlitze
        else for (let i = -6; i <= 6; i++) if (Math.abs(i) * 14 * v < w - 3) rect(g, x + i * 14 * v, at, 1, 1, dark);
        for (let i = Math.round(w * 0.3); i < w; i++) if (BAYER[(at & 3) * 4 + ((x + i) & 3)] / 16 < (i / w - 0.4) * 0.8) rect(g, x + i, at, 1, 1, dark); // Schatten rechts
        rect(g, x - w, at, 2, 1, light); rect(g, x + w - 2, at, 2, 1, deep);
      }
      if (d.lights) RELIEF.bake(g, d.lights, { ambient: 0.4, gain: 0.3, strength: 0.45, gloss: 0.08 });
    }, variant + d.sign);
    g.drawImage(hull, x - span, top);
  }
  // Relingstützen mit Draht, zum Betrachter hin höher
  function deckRails(g, d, x, top, half, steps) {
    let last = null;
    for (const v of steps) {
      const w = half(v) - 1, y = top + v * d.high, tall = 5 + 15 * v;
      for (const side of [-1, 1]) { rect(g, x + side * w, y - tall, v > 0.4 ? 2 : 1, tall, C.boneDark); if (last) line(g, x + side * last[0], last[1], x + side * w, y - tall, side < 0 ? C.bone : C.boneDark); }
      last = [w, y - tall];
    }
  }
  function deckGun(g, x, y, deep) {
    disc(g, x, y + 7, 17, deep); disc(g, x, y + 5, 16, C.hullDark); disc(g, x, y + 4, 13, C.hull);
    for (let i = 0; i < 34; i++) { const w = 1 + Math.round(i / 12); rect(g, x - w, y - 34 + i, w * 2 + 1, 1, C.ink); rect(g, x - w + 1, y - 34 + i, 1, 1, C.hullLight); } rect(g, x - 3, y - 36, 7, 4, C.ink); rect(g, x - 2, y - 35, 2, 1, C.hullLight);
    rect(g, x - 13, y - 8, 27, 15, C.ink); rect(g, x - 12, y - 7, 25, 13, C.hullDark); rect(g, x - 12, y - 7, 25, 2, C.hullLight); rect(g, x + 8, y - 5, 5, 11, shade(C.hullDark, -0.3)); rect(g, x - 4, y - 5, 9, 9, C.ink); rect(g, x - 3, y - 4, 7, 7, '#8a6226'); rect(g, x - 3, y - 4, 7, 1, C.lamp);
    for (const side of [-1, 1]) { disc(g, x + side * 17, y + 1, 4, C.ink); disc(g, x + side * 17, y + 1, 3, C.red); rect(g, x + side * 17, y + 1, 1, 1, C.lamp); }
  }
  // Blick über das eigene Vorschiff, sobald man Richtung Bug schaut
  // tone: Kennung der Einfärbung, bei jeder Änderung wird das feste Bild neu gezeichnet
  function foredeck(g, W, H, toX, inFront, b, t, tone, lamps) {
    if (!inFront(b.heading)) return;
    const d = deckLook(b, H, b.heading, lamps), { high, wide, deep } = d, x = Math.round(toX(b.heading)), top = H - high + Math.round(Math.sin(t * 0.9) * 3), speed = SIM.clamp(Math.abs(b.speed) / 8, 0, 1);
    const half = (v) => Math.round(wide * Math.pow(Math.max(0, v), 0.62));
    // Bugwelle: Schaum läuft beiderseits nach hinten auseinander
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1, q = (t * (0.35 + speed * 0.5) + hash(i)) % 1, out = 6 + q * (10 + 30 * speed) * hash(i + 7);
      rect(g, x + side * (half(q) + out), top + 4 + q * high, 3 + 9 * q, 1, i % 3 ? C.foam : C.bone);
    }
    if (speed > 0.15) for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, q = (t * 1.1 + i / 16) % 1; puff(g, x + side * (4 + half(q * 0.6)), top + 6 + q * high * 0.55 - Math.sin(q * 3.1) * 16 * speed, 3 + 7 * q * speed, 0.15 + q * 0.85, ART.SPRAY, i); }
    deckHull(g, 'foredeck', d, x, top, half, b.type + tone);
    deckRails(g, d, x, top, half, [0.06, 0.16, 0.3, 0.48, 0.7, 0.95]);
    // Bugflagge, Poller und Luke
    rect(g, x - 1, top - 15, 1, 18, C.bone); rect(g, x, top - 15, 1, 18, C.boneDark); for (let i = 0; i < 10; i++) rect(g, x + 1 + i, top - 15 + Math.sin(i * 0.7 - t * 5) * (i * 0.12), 1, 6, i % 6 < 4 ? b.color || C.red : shade(b.color || C.red, 0.2));
    for (const side of [-1, 1]) { const y = top + high * 0.24, q = x + side * half(0.24) * 0.66; rect(g, q - 2, y - 4, 4, 5, C.ink); rect(g, q - 2, y - 4, 4, 1, C.hullLight); }
    disc(g, x, top + high * 0.3, 5, deep); disc(g, x, top + high * 0.3 - 1, 5, C.hullDark); disc(g, x, top + high * 0.3 - 1, 3, C.hull); rect(g, x - 2, top + high * 0.3 - 2, 3, 1, C.hullLight);
    if (b.type !== 'small' && b.type !== 'speedboat') { // Deckgeschütz von hinten
      deckGun(g, x, Math.round(top + high * 0.62), deep);
    }
    if (b.type === 'speedboat') for (const side of [-1, 1]) { const q = x + side * 40, y = top + high * 0.45; rect(g, q - 7, y, 14, high * 0.6, '#3d5550'); rect(g, q - 6, y, 11, high * 0.6, '#4d6863'); rect(g, q - 6, y, 3, high * 0.6, C.hullLight); for (const o of [0.2, 0.42]) rect(g, q - 7, y + high * o, 14, 2, C.ink); disc(g, q, y, 6, C.ink); disc(g, q, y, 5, C.redDark); disc(g, q - 1, y - 1, 3, C.red); rect(g, q - 2, y - 3, 2, 1, C.redLight); }
  }
  // Blick zurück über das eigene Achterschiff. U-Boote laufen hinten spitz zu, Schiffe enden mit einem breiten Heckspiegel
  function afterdeck(g, W, H, toX, inFront, b, t, tone, aircraft, lamps) {
    const back = (b.heading + 180) % 360;
    if (!inFront(back)) return;
    const d = deckLook(b, H, back, lamps), { ship, high, wide, deep } = d, x = Math.round(toX(back)), top = H - high + Math.round(Math.sin(t * 0.9 + 2) * 3), speed = SIM.clamp(Math.abs(b.speed) / 8, 0, 1);
    const blunt = { speedboat: 0.62, corvette: 0.5, trawler: 0.56 }[b.type], half = (v) => Math.round(wide * (blunt ? blunt + (1 - blunt) * Math.pow(Math.max(0, v), 0.8) : 0.05 + 0.95 * Math.pow(Math.max(0, v), 0.72)));
    const at = (v) => Math.round(top + high * v), box = (cx, y, w, h, c) => { rect(g, cx - w / 2, y - h, w, h, c); rect(g, cx - w / 2, y - h, w, 1, shade(c, 0.35)); rect(g, cx + w / 2 - 2, y - h + 1, 2, h - 1, shade(c, -0.3)); };
    const barrel = (cx, y, c) => { rect(g, cx - 5, y - 13, 10, 13, C.ink); rect(g, cx - 4, y - 12, 8, 11, c); rect(g, cx - 4, y - 12, 2, 11, shade(c, 0.35)); rect(g, cx + 2, y - 12, 2, 11, shade(c, -0.3)); rect(g, cx - 4, y - 9, 8, 1, C.ink); rect(g, cx - 4, y - 4, 8, 1, C.ink); };
    // Schraubenwasser quillt hinter dem Heck hoch, an den Seiten läuft Schaum mit
    if (speed > 0.05) for (let i = 0; i < 22; i++) { const q = (t * 0.9 + i / 22) % 1, w = half(0) + 8; puff(g, x + (hash(i) - 0.5) * 2 * w, top + 1 - q * 7 * speed, (2 + 5 * hash(i + 9)) * (0.4 + speed * 0.6), 0.2 + q * 0.8, ART.SPRAY, i); }
    for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1, q = 1 - (t * (0.35 + speed * 0.5) + hash(i)) % 1; rect(g, x + side * (half(q) + 11 * q + 3 + 12 * speed * hash(i + 7)), top + 4 + q * high, 3 + 9 * q, 1, i % 3 ? C.foam : C.bone); }
    deckHull(g, 'afterdeck', d, x, top, half, b.type + tone);
    if (ship) { const w = half(0); rect(g, x - w, top - 2, w * 2, 3, shade(d.flank, 0.3)); rect(g, x - w, top - 2, w * 2, 1, C.bone); } // Schanzkleid am Heckspiegel
    deckRails(g, d, x, top, half, ship ? [0, 0.14, 0.3, 0.48, 0.7, 0.95] : [0.1, 0.2, 0.34, 0.5, 0.7, 0.95]);
    if (ship) { const w = half(0) - 1; rect(g, x - w, top - 5, w * 2, 1, C.bone); for (const q of [-0.5, 0.5]) rect(g, x + q * w, top - 5, 1, 5, C.boneDark); }
    // Heckflagge weht nach achtern, also vom Betrachter weg, und wird dabei vom Seitenwind ausgestellt
    rect(g, x - 1, top - 24, 1, 25, C.bone); rect(g, x, top - 24, 1, 25, C.boneDark);
    for (let i = 0; i < 15; i++) rect(g, x + 1 + i, top - 24 + Math.sin(i * 0.6 - t * 5) * i * 0.12, 1, 9, i % 6 < 4 ? b.color || C.red : shade(b.color || C.red, 0.2));
    for (const side of [-1, 1]) { const y = at(0.2), q = x + side * half(0.2) * (ship ? 0.8 : 0.6); rect(g, q - 2, y - 4, 4, 5, C.ink); rect(g, q - 2, y - 4, 4, 1, C.hullLight); } // Poller
    if (!ship) {
      rect(g, x - 2, at(0.07) - 7, 5, 8, C.hullDark); rect(g, x - 2, at(0.07) - 7, 1, 8, C.hullLight); // Oberkante des Seitenruders
      const hatch = (v, r) => { disc(g, x, at(v), r, deep); disc(g, x, at(v) - 1, r, C.hullDark); disc(g, x, at(v) - 1, r - 2, C.hull); rect(g, x - 2, at(v) - 2, 3, 1, C.hullLight); };
      hatch(0.32, 5);
      if (b.type === 'cruiser') deckGun(g, x, at(0.66), deep); // Der Kreuzer trägt auch achtern ein Geschütz
      else { box(x, at(0.5), 26, 9, C.hullDark); for (let i = -9; i <= 9; i += 3) rect(g, x + i, at(0.5) - 6, 1, 4, C.ink); } // Lüftergehäuse des Diesels
    } else if (b.type === 'corvette') {
      for (const side of [-1, 1]) { // Ablaufbahnen mit Wasserbomben
        for (const o of [-5, 5]) line(g, x + side * half(0) * 0.62 + o * 0.7, top, x + side * wide * 0.62 + o * 1.5, top + high, C.ink, 0, 2);
        for (const v of [0.1, 0.27, 0.44, 0.61]) barrel(x + side * half(v) * 0.63, at(v) + 3, '#6f8180');
      }
      if (!aircraft) { box(x, at(0.36), 24, 8, '#8a9b98'); rect(g, x - 8, at(0.36) - 5, 16, 1, C.ink); }
      else { const y = at(0.66); rect(g, x - 16, y - 4, 32, 3, '#39484b'); for (const q of [-13, 11]) rect(g, x + q, y - 2, 2, 10, '#39484b'); ART.plane(g, x, y - 16, 5, 0, t, true, false); }
    } else if (b.type === 'speedboat') {
      for (const side of [-1, 1]) { // Torpedorohre achtern und Nebelfässer
        const q = x + side * 44, y = at(0.42); rect(g, q - 7, y, 14, high * 0.6, '#3d5550'); rect(g, q - 6, y, 11, high * 0.6, '#4d6863'); rect(g, q - 6, y, 3, high * 0.6, C.hullLight); for (const o of [0.12, 0.3]) rect(g, q - 7, y + high * o, 14, 2, C.ink); disc(g, q, y, 6, C.ink); disc(g, q, y, 5, C.hullDark); disc(g, q, y, 2, C.lamp);
        barrel(x + side * half(0.1) * 0.75, at(0.12) + 2, '#6f8180');
      }
      box(x, at(0.34), 30, 6, '#b6c4ba'); for (let i = -11; i <= 9; i += 5) rect(g, x + i, at(0.34) - 4, 3, 2, C.ink); // Maschinenluke
      const y = at(0.6); disc(g, x, y + 2, 11, deep); disc(g, x, y, 10, C.hull); for (const q of [-4, 2]) { rect(g, x + q, y - 22, 3, 18, C.ink); rect(g, x + q, y - 22, 1, 18, C.hullLight); } rect(g, x - 8, y - 6, 17, 9, C.ink); rect(g, x - 7, y - 5, 15, 7, C.hullDark); rect(g, x - 7, y - 5, 15, 1, C.hullLight);
    } else {
      // Kutter: Galgen am Heck, Netztrommel, Fischkisten und Bojen
      const w = half(0.12) * 0.72, y = at(0.12); for (const side of [-1, 1]) { rect(g, x + side * w - 2, y - 30, 4, 31, '#6b5236'); rect(g, x + side * w - 2, y - 30, 1, 31, '#a08a5b'); } rect(g, x - w - 4, y - 33, w * 2 + 8, 4, '#6b5236'); rect(g, x - w - 4, y - 33, w * 2 + 8, 1, '#a08a5b');
      for (const side of [-1, 1]) { rect(g, x + side * w * 0.5, y - 29, 1, 9, '#4b4b4f'); disc(g, x + side * w * 0.5, y - 19, 2, C.ink); }
      const n = at(0.46); rect(g, x - 28, n - 13, 56, 15, C.ink); rect(g, x - 24, n - 12, 48, 13, '#c08a3e'); for (let i = 0; i < 48; i++) for (let j = 0; j < 13; j++) if ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0) rect(g, x - 24 + i, n - 12 + j, 1, 1, '#7a5230'); for (const q of [-28, 24]) { rect(g, x + q, n - 16, 4, 20, '#8a9b98'); rect(g, x + q, n - 16, 1, 20, C.bone); }
      for (let i = 0; i < 3; i++) disc(g, x - 14 + i * 13, n - 12, 3, i % 2 ? C.lamp : C.redLight);
      for (const [q, v, c] of [[-0.68, 0.5, '#a08a5b'], [-0.64, 0.66, '#8fb0a8'], [0.68, 0.6, '#a08a5b']]) { box(x + q * half(v), at(v), 22, 10, c); rect(g, x + q * half(v) - 9, at(v) - 5, 18, 1, '#6b5236'); }
    }
  }

  // --- Periskop und Brücke ---------------------------------------------------
  const scope = { bearing: 0, zoom: 1, sway: SWELL.STILL }; // sway: Schwanken im Seegang, setzt main.js in jedem Bild
  // Auf welche Peilung zeigt die Bildspalte x, in der Mitte also das Fadenkreuz?
  const bearingAt = (x, W) => SIM.norm(scope.bearing + Math.atan(Math.tan(scope.sway.yaw * RAD) + (x - W / 2) / focal(W)) / RAD);
  let canvas = null; // Bild der Außenwelt, größer als der Bildschirm
  const focal = (W) => (W / 2 / Math.tan(21 * RAD)) * scope.zoom;
  // Ist zwischen sx - half und sx + half etwas zu sehen, das d entfernt ist, und nicht nur Küste davor?
  function clear(hit, d, sx, half) { for (let x = Math.max(0, Math.floor(sx - half)); x <= Math.min(hit.length - 1, sx + half); x++) if (hit[x] > d) return true; return false; }
  // Alle Bildspalten, in denen kein Land näher ist als d
  function open(g, hit, d, height, top) { for (let x = 0, from = -1; x <= hit.length; x++) { const free = x < hit.length && hit[x] > d; if (free && from < 0) from = x; if (!free && from >= 0) { g.rect(from, top, x - from, height - top); from = -1; } } }
  // Halbachsen des runden Bildes im Sehrohr
  function scopeSize(W, H) { const r = (Math.min(W, H) / 2 - 6) * 1.25; return { rx: Math.min(W / 2 - 6, r), ry: Math.min(H / 2 - 6, r) }; }
  function look(g, W, H, s, t, label) {
    landChanged();
    const b = s.boat, surfaced = SIM.isSurfaced(s);
    landTones(sky(s.time));
    if (!SIM.canLook(s)) {
      gradientDeep(g, W, H);
      for (let i = 0; i < 90; i++) rect(g, (i * 47 + t * 6) % W, (i * 31 + t * (4 + (i % 3) * 2)) % H, 1 + (i % 7 === 0), 1, i % 5 ? '#3f7674' : '#7fae9f');
      if (BEAMS.open('look', W, H)) BEAMS.deep(g, W, H, 0, t, { x: W * 0.7, high: H * 0.8, fade: H * 0.3, color: '#a8e0c8', power: 0.4 * (1 - 0.7 * sky(s.time).stars) });
      label(W / 2, H * 0.68, I18N.T('tooDeep'), '');
      return;
    }
    const day = sky(s.time), glass = surfaced && scope.zoom > 1, f = focal(W), horizon = Math.round(H / 2);
    // Die Außenwelt entsteht ruhig und mit Rand (over) auf einem eigenen Bild. Erst beim Übertragen wird sie verschoben und geneigt,
    // Boot, Fernglas und Fadenkreuz bleiben stehen. Bis dahin meinen g und W dieses größere Bild.
    const front = g, wide = W, over = SWELL.margin(SIM.swell(s), W, f / scope.zoom, scope.zoom > 1), high = H + over.y * 2;
    W += over.x * 2;
    if (!canvas || canvas.width !== W || canvas.height !== high) canvas = layer(W, high);
    g = canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, over.y);
    // Sichtbare Zeilen: Den Rest verdecken Gehäuse, Fernglas oder Turm. Das Schwanken kommt auf beiden Seiten dazu
    const lean = Math.abs(scope.sway.heave) + Math.abs(Math.tan(scope.sway.roll * RAD)) * wide / 2 + 2, round = glass ? BRIDGE.lens(wide, H).r : surfaced ? null : scopeSize(wide, H).ry;
    const seen = [(round === null ? 0 : H / 2 - round) - lean, (round === null ? BRIDGE.lowest(H, Math.atan(wide / 2 / f) / RAD) : H / 2 + round) + lean];
    const mask = BEAMS.open('look', W, high, over.y); // was Sonne und Mond verdeckt
    // Für die Normal Maps zählt die Höhe ohne Vergrößerung, sonst änderte sich das Licht auf Schiffen beim Zoomen
    const daylight = skylights(day, H, f / scope.zoom), litAt = (brg, draw) => (root.RELIEF ? RELIEF.lit(RELIEF.toward(daylight, brg), draw) : draw());
    const cover = (brg, ...q) => { litAt(brg, () => cloud(g, ...q)); if (mask) { mask.globalAlpha = 0.85; cloud(mask, ...q); mask.globalAlpha = 1; } };
    const middle = W / 2, toX = (brg) => middle + Math.tan(SIM.clamp(SIM.angleDiff(brg, scope.bearing), -80, 80) * RAD) * f;
    const inFront = (brg, margin = 0) => Math.abs(SIM.angleDiff(brg, scope.bearing)) < 40 + margin;
    rect(g, 0, -over.y, W, over.y, day.sky[0]);
    g.drawImage(cached('sky', W, H, (k) => { rect(k, 0, 0, W, H, day.sky[0]); gradient(k, 0, Math.round(H / 2) + 8, day.sky); }, day.step), 0, horizon - Math.round(H / 2));
    stars(g, W, H / 2, day, t, -scope.bearing * RAD * f);
    if (day.moon && inFront(110)) moon(g, toX(110), horizon - day.moon * H * 0.3, 13 * Math.sqrt(scope.zoom));
    if (day.sun > -0.9 && inFront(70)) {
      const x = toX(70), r = 16 * Math.min(4, scope.zoom), y = horizon - 5 - day.sun * H * 0.34;
      g.save(); g.beginPath(); g.rect(0, -over.y, W, horizon + over.y); g.clip();
      halo(g, x, y, r, r * 3.4, mix(day.sky[4], C.sun, 0.55)); disc(g, x, y, r * 1.1, mix(day.sky[4], C.sun, 0.5)); disc(g, x, y, r, C.sun); disc(g, x - r * 0.06, y - r * 0.1, r * 0.74, '#fffbea');
      g.restore();
    }
    const far = day.clouds.map((c, i) => mix(c, day.sky[4], 0.45 + i * 0.06)); // Wolkenbank am Horizont, im Dunst blasser
    for (let i = 0; i < 30; i++) {
      const brg = i * 12 + hash(i + 40) * 9 + s.time * 0.002; if (!inFront(brg)) continue;
      const wide = (26 + hash(i + 50) * 46) * Math.sqrt(scope.zoom); cover(i * 12, toX(brg), horizon - wide * 0.17 - H * 0.03 * hash(i + 60), wide, 30 + i % 7, far);
    }
    for (let i = 0; i < 18; i++) {
      const brg = i * 20 + Math.sin(i * 9) * 8 + s.time * 0.004;
      if (!inFront(brg)) continue;
      cover(i * 20, toX(brg), horizon - H * (0.14 + 0.2 * Math.abs(Math.sin(i * 4))), (44 + (i % 4) * 22) * Math.sqrt(scope.zoom), i, day.clouds);
    }
    for (let i = 0; i < 9; i++) { // Schleierwolken dicht über dem Horizont
      const brg = i * 40 + 13 + hash(i) * 20; if (inFront(brg, 10)) streak(g, toX(brg), horizon - H * (0.045 + 0.05 * hash(i + 4)), (70 + hash(i + 8) * 90) * Math.sqrt(scope.zoom), i, day.clouds[i % 2 + 1]);
    }
    if (day.rain > 0.5 && Math.sin(t * 0.7) > 0.995) { // Blitz
      const x = W * hash(Math.floor(t / 9)); g.globalAlpha = 0.25; rect(g, 0, -over.y, W, horizon + over.y, '#dfe6f0'); g.globalAlpha = 1;
      for (let y = 0, at = x; y < horizon; y += 6) { const next = at + (hash(y + Math.floor(t / 9)) - 0.5) * 16; line(g, at, y, next, y + 6, '#fffbea', 0, 2); at = next; }
    }
    if (day.stars < 0.5) for (let i = 0; i < 5; i++) { // Möwen
      const brg = i * 71 + t * (1.5 + i * 0.3), x = toX(brg), y = horizon - H * (0.07 + 0.03 * i) + Math.sin(t + i) * 5, z = scope.zoom > 1 ? 2 : 1, up = Math.floor(t * 4 + i) % 3;
      if (inFront(brg)) { rect(g, x - 5 * z, y - up * z, 3 * z, z, C.bone); rect(g, x - 2 * z, y + (up ? 0 : z), 4 * z, z, C.bone); rect(g, x + 2 * z, y - up * z, 3 * z, z, C.bone); }
    }
    const lamps = skylights(day, H, f);
    const shining = WATER.sea(g, 'look', W, H - horizon + over.y, horizon, t, day.sea, day.step, scope.zoom, -scope.bearing * RAD * f, SIM.swell(s), { f, bearing: scope.bearing, x: b.x, y: b.y,
      rows: seen[1] - horizon, lights: lamps });
    if (!shining && day.sun > -0.3 && inFront(70)) glitter(g, toX(70), horizon + 2, horizon + H * 0.24, t, C.sun, 46);
    if (!shining && day.moon && inFront(110)) glitter(g, toX(110), horizon + 2, horizon + H * 0.24, t, '#dfe6f0', 34);
    if (surfaced) root.WAKE?.draw(g, s, { W, bottom: H + over.y, horizon, middle, f, bearing: scope.bearing });
    // Delfine springen ab und zu vorbei
    { const n = Math.floor(t / 26), u = (t % 26) / 7, home = hash(n) * 360;
      if (u < 1 && inFront(home)) for (let i = 0; i < 3; i++) {
        const v = u * 3 - i * 0.35, leap = v % 1; if (v < 0 || v > 2.6) continue;
        const z = Math.sqrt(scope.zoom), x = toX(home) + (v * 30 - 40) * z, y = horizon + H * 0.09, dy = (q) => -Math.sin(q * Math.PI) * 15 * z;
        for (let j = -7; j <= 7; j++) { const q = leap + j * 0.028; if (q > 0 && q < 1) { const h = Math.max(1, (4 - Math.abs(j) * 0.45) * z); rect(g, x + j * z, y + dy(q) - h / 2, z + 0.5, h, '#3f5f74'); rect(g, x + j * z, y + dy(q) + h * 0.2, z + 0.5, Math.max(1, h * 0.3), '#a9bcc4'); if (!j) rect(g, x - z, y + dy(q) - h, 2 * z, h * 0.6, '#3f5f74'); } }
        if (leap < 0.15 || leap > 0.85) for (let j = -3; j <= 3; j++) rect(g, x + j * 2 * z, y - Math.abs(3 - Math.abs(j)) * z, z, 2 * z, C.foam);
      } }

    const range = SIM.sight(s), haze = 1 - (s.plan?.sight || 1), lights = [];
    // Auf Karten mit echter Küste zeichnet der Strahl alles Land auf einmal, auch zusätzliche Inseln
    const view = 8000 * (1 - haze), hit = !WORLD.coast ? null : shoreImage(g, 'coast', W, H, horizon, b, f, t, day, Math.max(0, SIM.depthAt(b.x, b.y) * 6), view, (at) => coastline(at, f, day, view), mask).hit;
    const things = (hit ? [] : WORLD.islands).map((i) => ({ isle: i, d: Math.hypot(i.x - b.x, i.y - b.y) - i.r }))
      .concat(s.ships.filter((x) => !x.veiled).map((x) => ({ ship: x, d: SIM.dist(x, b) })))
      .concat(((s.drill && SIM.drillOf(s).buoys) || []).map((x) => ({ buoy: x, d: SIM.dist(x, b) }))).sort((p, q) => q.d - p.d);
    const searchlight = (x, y, up, bearing, reach, spread, strong) => {
      const q = BEAMS.project({ x: b.x, y: b.y, bearing: scope.bearing, f }, middle, horizon, { x, y, up, bearing, reach, spread }); if (!q) return;
      BEAMS.cone(g, W, high, over.y, t, { ...q, color: '#fff0cf', power: strong * (0.62 - 0.3 * q.glare) });
      if (q.glare > 0) halo(g, q.x0, q.y0, 2, 8 + 30 * q.glare, '#fff0bf', 0.75); disc(g, q.x0, q.y0, SIM.clamp(q.r0 * 0.8, 1, 5) * (1 + q.glare), '#fffbea');
    };
    for (const th of things) {
      if (th.isle) {
        const i = th.isle, full = Math.hypot(i.x - b.x, i.y - b.y), brg = SIM.bearing(b, i);
        const half = Math.asin(Math.min(0.98, i.r / full)) / RAD;
        if (!inFront(brg, half) || th.d > view) continue;
        const shore = shoreImage(g, i.seed, W, H, horizon, b, f, t, day, th.d, view, (at) => island(i, at, f, day), mask);
        if (!WORLD.chart && i.name === WORLD.harbour.name && th.d < 6000) for (const q of TOWN) {
          const d = Math.hypot(q.x - b.x, q.y - b.y), k = f / Math.max(60, d), qb = SIM.bearing(b, q);
          if (!inFront(qb)) continue;
          const x = shore.toX(qb), y = Math.round(horizon - q.up * k), w = q.w * k, h = q.h * k;
          if (q.tower) {
            for (let j = 0; j < 4; j++) rect(g, x - w / 2, y - h + (j * h) / 4, w, h / 4 + 1, j % 2 ? C.red : C.bone);
            rect(g, x + w * 0.2, y - h, w * 0.3, h, '#00000033'); rect(g, x - w * 0.8, y - h - k, w * 1.6, k, C.ink); rect(g, x - w * 0.4, y - h - 5 * k, w * 0.8, 4 * k, Math.sin(t * 2) > 0.6 ? '#fff8e2' : C.lamp); rect(g, x - w * 0.6, y - h - 6.5 * k, w * 1.2, 1.5 * k, C.redDark);
            if (day.stars > 0.3) searchlight(q.x, q.y, q.up + q.h + 3, t * 24, 1400, 2.4, day.stars * 0.8);
          } else {
            rect(g, x - w / 2, y - h, w, h, q.c); const roof = Math.max(1, Math.round(4 * k)); for (let j = 0; j < roof; j++) rect(g, x - w / 2 + (j / roof) * w * 0.3 - 1, y - h - j, w * (1 - (0.6 * j) / roof) + 2, 1, '#3a3440');
            for (let j = 0; j < 3; j++) rect(g, x - w / 2 + w * (0.14 + j * 0.3), y - h * 0.7, 1.6 * k, 2 * k, C.lamp);
          }
        }
      } else if (th.buoy) {
        const brg = SIM.bearing(b, th.buoy), k = f / Math.max(40, th.d), x = toX(brg), y = horizon + 1 + (5 / Math.max(40, th.d)) * f;
        if (!inFront(brg)) continue;
        rect(g, x - 2 * k, y - 3 * k, 4 * k, 3 * k, C.red); rect(g, x - 2 * k, y - 3 * k, k, 3 * k, C.redLight); rect(g, x + k, y - 3 * k, k, 3 * k, C.redDark);
        rect(g, x - 1.2 * k, y - 7 * k, 2.4 * k, 4 * k, C.bone); rect(g, x + 0.5 * k, y - 7 * k, 0.7 * k, 4 * k, C.boneDark); rect(g, x - 1.2 * k, y - 5.4 * k, 2.4 * k, 0.9 * k, C.red);
        rect(g, x - 0.8 * k, y - 9 * k, 1.6 * k, 2 * k, Math.sin(t * 3) > 0 ? '#fff0bf' : C.lamp); rect(g, x - 2.4 * k, y - 0.5 * k, 4.8 * k, 0.5 * k, C.foam);
      } else if (th.d < range) {
        const x = th.ship, d = SIM.defs[x.id], brg = SIM.bearing(b, x);
        if (!inFront(brg, 10)) continue;
        const k = f / Math.max(60, th.d), base = horizon + 1 + (5 / th.d) * f, age = x.sunkAt === undefined ? 0 : s.time - x.sunkAt;
        if (age > SIM.SINK_SECONDS) continue;
        const aspect = SIM.angleDiff(x.heading, brg), sx = toX(brg);
        if (hit && !clear(hit, th.d, sx, d.length * k * 0.6)) continue;
        const steps = veil(day, SIM.clamp(th.d / 4500, 0, 1), !!s.arcade), show = age ? null : litAt(brg, () => afloat(g, W, d, x.low, sx, base, k, aspect, t, steps, th.d));
        g.save(); g.beginPath();
        const floor = Math.round(base) + (age || x.low ? 0 : keelRoom(d, k, th.d));
        if (hit) open(g, hit, th.d, floor, -over.y); else g.rect(0, -over.y, W, floor + over.y);
        g.clip();
        if (age) litAt(brg, () => sinkingShip(g, W, H, d, sx, base, k, aspect, t, age / SIM.SINK_SECONDS, steps, th.d)); else { show(); if (mask && !hit) show(mask); }
        // Sucht ein Begleitboot im Dunkeln nach dir, leuchtet sein Scheinwerfer dorthin, wo es dich vermutet
        if (!age && !x.low && !s.arcade && day.stars > 0.3 && SIM.isEscort(x.id) && s.suspicion > 0.4 && s.lastKnown) searchlight(x.x, x.y, 17, SIM.bearing(x, s.lastKnown) + 13 * Math.sin(t * 0.55 + d.length + x.id.length * 2), Math.min(900, SIM.dist(x, s.lastKnown) + 120), 3.2, day.stars);
        g.restore();
        if (!age && !x.low && x.hurt > 0.15) ART.smoke(g, sx - Math.sin(aspect * RAD) * d.length * 0.15 * k, base - 9 * k, k, t * 2 + d.length, Math.min(1, x.hurt + 0.3));
        if (!age && !x.low && !s.arcade && day.dim > 0.08) lights.push([sx + Math.sin(aspect * RAD) * d.length * 0.08 * k, base - 24 * k, k, C.lamp], [sx - Math.sin(aspect * RAD) * d.length * 0.46 * k, base - 11 * k, k, '#ff7a5c'], [sx + Math.sin(aspect * RAD) * d.length * 0.44 * k, base - 12 * k, k, '#8fe0a4']);
        if (age) tinted(steps, () => ART.sinking(g, toX(brg), base, k, age));
      }
    }

    for (const q of s.torpedoes) {
      if (q.kind === 'quiet') { // Leise Torpedos ziehen keine Spur, nur ein Schimmer verrät sie
        const d = Math.max(12, SIM.dist(q, b)), brg = SIM.bearing(b, q); if (inFront(brg)) rect(g, toX(brg) - 1, horizon + 1 + (5 / d) * f, SIM.clamp(260 / d, 2, 9), 1, Math.floor(t * 5) % 2 ? '#7fb0a4' : C.foam);
        continue;
      }
      // Blasenspur vom Torpedo zurück zum Boot
      for (let i = 0; i < 70; i++) {
        const back = i * 5 + (t * 14) % 5;
        if (back > q.run - 12) break;
        const p = { x: q.x - Math.sin(q.heading * RAD) * back, y: q.y + Math.cos(q.heading * RAD) * back }, d = Math.max(12, SIM.dist(p, b)), brg = SIM.bearing(b, p);
        if (inFront(brg)) { const w = SIM.clamp(220 / d, 1, 8), x = toX(brg) + Math.sin(i * 4) * (200 / d), y = horizon + 1 + (5 / d) * f; rect(g, x, y, w, 1, i < 5 ? C.bone : C.foam); if (w > 3) rect(g, x + 1, y + 1, w - 2, 1, '#7fb0a4'); }
      }
    }
    for (const q of s.charges || []) {
      const d = Math.max(60, SIM.dist(q, b)), brg = SIM.bearing(b, q), k = Math.min(f / d, (H * 0.1) / 7), y = horizon + 1 + (5 / d) * f, age = s.time - q.t;
      if (!inFront(brg) || d > range) continue;
      if (age < 3) ART.splash(g, toX(brg), y, k, age / 3, 7);
      else for (let i = 0; i < 10; i++) rect(g, toX(brg) + Math.sin(i * 7 + t * 3) * 6 * k, y + hash(i) * 2 * k, 2 * k, 1, C.foam);
    }
    for (const q of s.blasts || []) {
      const away = SIM.dist(q, b), d = Math.max(90, away), brg = SIM.bearing(b, q), k = Math.min(f / d, (H * 0.4) / 34), y = horizon + 1 + (5 / d) * f, age = (s.time - q.t) / (q.kind === 'shell' ? 7 : 11);
      if (away < 25 || !inFront(brg) || d > range || age < 0 || age > 1) continue;
      if (q.kind === 'shell') { ART.splash(g, toX(brg), y, k, age, 12); ART.burst(g, toX(brg), y - 6 * k, k * 0.7, age); } else ART.splash(g, toX(brg), y, k, age, 34);
    }
    for (const q of s.shells || []) {
      const d = Math.max(15, SIM.dist(q, b)), brg = SIM.bearing(b, q), k = f / d, up = Math.sin(SIM.clamp(q.run / (q.range || 1800), 0, 1) * Math.PI) * 26 + 6;
      if (!inFront(brg)) continue;
      const x = toX(brg), y = horizon - up * k * 0.5, r = SIM.clamp(k, 1, 4);
      disc(g, x, y, r + 1, '#ff9a5c'); disc(g, x, y, r, '#fff0bf');
      if (q.run < 60 && d < 90) { disc(g, x, y, 12 - q.run * 0.15, C.lamp); disc(g, x, y, 7 - q.run * 0.1, '#fffbea'); }
    }
    for (const q of s.planes || []) { // Suchflugzeug, zur besseren Sicht größer als maßstäblich
      const d = Math.max(150, SIM.dist(q, b)), brg = SIM.bearing(b, q), aspect = SIM.angleDiff(q.heading, brg);
      if (!inFront(brg) || d > 7000) continue;
      const k = SIM.clamp((f / d) * 1.7, 1.1 * Math.sqrt(scope.zoom), 9), x = toX(brg), y = Math.max(24, horizon - (60 / d) * f - 6 * k) + Math.sin(t * 1.4 + d / 90) * 1.5;
      ART.plane(g, x, y, k, aspect, t, q.own);
      if (day.stars > 0.3) lights.push([x, y + k, 2, Math.floor(t * 2) % 2 ? '#ff7a5c' : C.bone]);
    }
    if (haze > 0) { g.globalAlpha = haze * 0.75; rect(g, 0, -over.y, W, high, mix(day.sky[3], '#aebcbd', 0.6)); g.globalAlpha = 1; }
    if (day.dim > 0.02) { g.globalAlpha = day.dim; rect(g, 0, -over.y, W, high, '#0b1430'); g.globalAlpha = 1; }
    if (mask) for (const [i, at, y, most] of [[0, 70, horizon - 5 - day.sun * H * 0.34, 0.75 - 0.22 * Math.max(0, day.sun)], [1, 110, horizon - day.moon * H * 0.3, 0.45]]) { // Strahlen von Sonne und Mond im Dunst
      const q = lamps[i], side = Math.abs(SIM.angleDiff(at, scope.bearing)); if (side > 65 || !q.power) continue;
      BEAMS.sun(g, W, high, over.y, t, { x: toX(at), y: Math.min(y, horizon), horizon, reach: H * (0.46 + 0.3 * haze) * Math.sqrt(scope.zoom), color: i ? '#9db4e0' : mix(C.sun, day.sky[4], 0.35), power: q.power * most * Math.min(1, (65 - side) / 25), seen });
    }
    for (const [x, y, k, c] of lights) { const r = SIM.clamp(k * 0.7, 1, 4); g.globalAlpha = 0.3; disc(g, x, y, r * 2.4 + 1, c); g.globalAlpha = 1; disc(g, x, y, r - 0.5, c); }
    // Vorhaltemarke für erfasste Schiffe. Außer im schnellen Stil und am Geschütz muss dafür auch die Entfernung gemessen sein
    const gun = globalThis.CRAFT && CRAFT.of(b.type).weapon === 'gun';
    if (SIM.canShoot(s)) for (const x of s.ships) {
      if (!gun && s.arcade?.style !== 'fast' && !SIM.rangeTo(s, x.id)) continue;
      if (gun && x.low) continue; // Granaten treffen keine getauchten Boote
      if (x.sunkAt !== undefined || !(s.recorded[x.id] >= 1) || SIM.dist(x, b) > range) continue;
      const lead = SIM.aimBearing ? SIM.aimBearing(s, x) : SIM.leadBearing(b, x);
      if (lead === null || !inFront(lead)) continue;
      const mx = Math.round(toX(lead));
      rect(g, mx - 14, horizon - 57, 29, 1, C.ink);
      for (let i = 0; i < 12; i++) { rect(g, mx - i - 1, horizon - 44 - i, i * 2 + 3, 1, C.ink); rect(g, mx - i, horizon - 44 - i, i * 2 + 1, 1, i > 9 ? '#fff0bf' : C.lamp); }
      rect(g, mx - 1, horizon - 42, 3, 38, C.ink); rect(g, mx, horizon - 42, 1, 37, C.lamp);
    }

    OPTICS.lines(g, s, bearingAt(wide / 2, wide), f, horizon, toX, t);
    courseMark(g, H, horizon, toX, inFront, s, t);
    // Übertragen: Spalten mit gleichem Versatz am Stück. So neigt sich der Horizont, ohne dass die Bildpunkte verwischen.
    g = front; W = wide;
    const swing = Math.tan(scope.sway.yaw * RAD) * f, tilt = Math.tan(scope.sway.roll * RAD), drop = (x) => Math.round(scope.sway.heave + (x - W / 2) * tilt);
    for (let x = 0, from = 0; x < W; x++) if (x + 1 === W || drop(x + 1) !== drop(from)) { g.drawImage(canvas, over.x + Math.round(swing) + from, over.y - drop(from), x + 1 - from, H, from, 0, x + 1 - from, H); from = x + 1; }
    const aboard = (brg) => toX(brg) - over.x, onScale = (brg) => aboard(brg) - swing; // Das eigene Deck schwankt mit dem Blick, die Peilskala zeigt die Außenwelt
    rain(g, W, H, t, day.rain);
    if (glass) g.drawImage(cached('glasses', W, H, (k, w, h) => { binoculars(k, w, h); root.RELIEF?.bake(k, RELIEF.DAYLIGHT, { ambient: 0.34, gloss: 0.12 }); }), 0, 0);
    else if (surfaced) {
      tinted(veil(day, 0, !!s.arcade), () => {
        const deck = BRIDGE.deckAt(H); // Den Rest verdeckt der Turm
        foredeck(g, W, deck, aboard, inFront, b, t, day.step + (s.arcade ? 'a' : ''), daylight);
        afterdeck(g, W, deck, aboard, inFront, b, t, day.step + (s.arcade ? 'a' : ''), s.planeReady, daylight);
        const lamp = day.sun > -0.3 || !day.moon ? 70 : 110;
        BRIDGE.tower(g, W, H, { bearing: scope.bearing, heading: b.heading, f, toX: aboard, sun: lamp, ship: ART.planOf(b.type).surface });
        if (BRIDGE.ready(s)) BRIDGE.glasses(g, BRIDGE.takeAt(W, H, s, scope.bearing));
      });
    } else {
      g.drawImage(cached('mask', W, H, (k) => {
        const { rx, ry } = scopeSize(W, H);
        housing(k, W, H, (x, y) => { const v = Math.hypot((x - W / 2) / rx, (y - H / 2) / ry); return [(v - 1) * rx, v >= 1 ? 9 : (v - 0.955) / 0.06, x - W / 2, y - H / 2]; }, [C.red, C.redDark, C.redLight]);
        root.RELIEF?.bake(k, RELIEF.DAYLIGHT, { ambient: 0.34, gloss: 0.12 });
      }), 0, 0);
    }
    const mx = Math.round(W / 2), my = Math.round(H / 2), aim = s.aim, ok = aim && aim.close;
    const ink = ok ? C.lamp : day.stars > 0.3 ? C.bone : C.ink;
    if (surfaced && !glass) { // Mit bloßem Auge nur vier kleine Striche in der Blickmitte
      for (const d of [-13, 6]) { rect(g, mx + d, my - 1, 8, 2, ink); rect(g, mx - 1, my + d, 2, 8, ink); }
    } else {
      // Fadenkreuz mit Strichteilung
      rect(g, mx - 90, my - 1, 54, 2, ink); rect(g, mx + 36, my - 1, 54, 2, ink); rect(g, mx - 1, my - 62, 2, 44, ink); rect(g, mx - 1, my + 18, 2, 44, ink);
      for (let i = 1; i < 10; i++) { const d = 36 + i * 6 - 2, h = i % 2 ? 3 : 6; for (const x of [mx - d, mx + d - 1]) rect(g, x, my - h, 1, h * 2, ink); }
      for (let i = 1; i < 7; i++) { const h = i % 2 ? 2 : 4; for (const y of [my - 18 - i * 6, my + 17 + i * 6]) rect(g, mx - h, y, h * 2, 1, ink); }
      rect(g, mx - 1, my - 1, 2, 2, ink);
    }
    if (aim) {
      const have = s.recorded[aim.id] || 0;
      rect(g, mx - 42, my + 68, 84, 10, C.ink); rect(g, mx - 40, my + 70, 80, 6, '#23393a'); if (have) { rect(g, mx - 40, my + 70, 80 * have, 6, C.lamp); rect(g, mx - 40, my + 70, 80 * have, 1, '#fff0bf'); }
    }
    // Peilskala: Dreieck zeigt den eigenen Bug
    const fine = f * RAD > 20; // Stark vergrößert ist Platz für jedes Grad
    for (let a = 0; a < 360; a++) if (inFront(a)) { const x = onScale(a), h = a % 45 ? (a % 5 ? 4 : 10) : 18; rect(g, x - (a % 5 ? 0 : 1), H - h, a % 5 ? 1 : 2, h, C.bone); if (fine ? a % 45 : a % 10 === 0 && a % 45) text(g, fine ? String(a).padStart(3, '0') : String(a / 10).padStart(2, '0'), x, H - (a % 5 ? 11 : 17), C.bone); }
    if (inFront(b.heading)) { const x = onScale(b.heading); for (let i = 0; i < 10; i++) rect(g, x - i, H - 30 + i, i * 2 + 1, 1, i < 2 ? '#e88a6c' : C.redLight); }
    OPTICS.drum(g, W, H, s);
    if (glass) BRIDGE.wheel(g, W, H, scope.zoom, t);
  }
  // Gehäuse um das Bild von Sehrohr und Fernglas: gerasterter Schatten am Rand, lackierter Ring mit Schrauben, Riffelung, dahinter genarbtes Metall.
  // shape(x, y): [Abstand vom Bildrand in Bildpunkten, Schattenanteil im Bild ab 0, Richtung zur Mitte als dx, dy]
  function housing(k, W, H, shape, [ring, low, high]) {
    const img = k.createImageData(W, H), black = ART.rgb('#0b181b'), tones = [ring, low, high, '#1c3a3f', C.ink, '#0f2024', '#17302f', '#c08a3e', '#2c4a4c'].map(ART.rgb);
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
      const [out, soft, dx, dy] = shape(x + 0.5, y + 0.5), b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
      if (out < 0 && b >= soft) continue;
      const a = out >= 5.5 && out < 13 ? Math.atan2(dy, dx) : 0, lit = -(dy * 0.8 + dx * 0.35) / (Math.hypot(dx, dy) || 1);
      let c = black;
      if (out >= 1.5 && out < 4.5) c = lit > 0.55 + b * 0.3 ? tones[2] : lit > -0.2 + b * 0.4 ? tones[0] : tones[1];
      else if (out >= 5.5 && out < 13) { // Kragen mit Riffelung und Schrauben
        const n = a / Math.PI * 36, screw = Math.abs((a / Math.PI * 6) % 1);
        c = Math.min(screw, 1 - screw) < 0.022 && out > 7 && out < 11 ? tones[7] : (Math.floor(n * 2) & 1) ? tones[3] : tones[5];
        if (lit > 0.6 + b * 0.5 && c === tones[3]) c = tones[8];
      } else if (out >= 14) c = b < 0.1 + 0.1 * lit ? tones[3] : ((x * 3 + y * 5) % 11 === 0) ? tones[5] : out > 60 + b * 80 ? tones[5] : tones[4];
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    k.putImageData(img, 0, 0);
  }
  // Fernglas: zwei überlappende Kreise, unten das Gelenk mit der Rändelschraube
  function binoculars(k, W, H) {
    const { r, off } = BRIDGE.lens(W, H), mid = Math.round(W / 2), y0 = Math.round(H / 2 + Math.sqrt(Math.max(0, r * r - off * off)) + 16);
    housing(k, W, H, (x, y) => { const dx = Math.abs(x - W / 2) - off, out = Math.hypot(dx, y - H / 2) - r; return [out, (out + 9) / 10, x < W / 2 ? -dx : dx, y - H / 2]; }, ['#2c4a4c', '#1c3a3f', '#5e7a74']);
    if (y0 + 40 > H) return;
    for (let y = 0; y < Math.min(64, H - y0 - 34); y++) { const w = 13 - Math.round(3 * Math.sin(y / 64 * Math.PI)); rect(k, mid - w - 1, y0 + y, w * 2 + 2, 1, '#0b181b'); rect(k, mid - w, y0 + y, w * 2, 1, '#1c3a3f'); rect(k, mid - w, y0 + y, 3, 1, '#2c4a4c'); rect(k, mid + w - 4, y0 + y, 4, 1, '#0f2024'); }
    for (let y = 0; y < 22 && y0 + 18 + y < H - 34; y++) for (let i = -17; i < 17; i++) rect(k, mid + i, y0 + 18 + y, 1, 1, y === 0 || y === 21 ? '#0b181b' : i % 3 === 0 ? '#0f2024' : i < -8 ? '#5e7a74' : i < 6 ? '#2c4a4c' : '#1c3a3f');
    disc(k, mid, y0 + 6, 4, '#0b181b'); disc(k, mid, y0 + 6, 3, '#c08a3e'); rect(k, mid - 2, y0 + 6, 5, 1, '#6f4a1e');
  }
  // Roter Wimpel am Horizont: Dorthin soll das Boot fahren
  function courseMark(g, H, horizon, toX, inFront, s, t) {
    const to = s.boat.targetHeading;
    if (!inFront(to) || (!s.waypoint && Math.abs(SIM.angleDiff(to, s.boat.heading)) < 1.5)) return;
    const x = Math.round(toX(to));
    rect(g, x - 1, horizon - 27, 3, 29, C.ink); rect(g, x, horizon - 26, 1, 27, C.bone);
    for (let i = 0; i < 13; i++) { const h = 9 - Math.round(i * 0.6), y = horizon - 26 + Math.round(i * 0.3 + Math.sin(t * 5 - i * 0.6) * i * 0.09); rect(g, x + 1 + i, y - 1, 1, h + 2, C.ink); rect(g, x + 1 + i, y, 1, h, i % 5 < 3 ? C.red : C.redLight); }
    for (let y = horizon + 5, n = 0; y < H - 44; y += 6 + n++) rect(g, x - 1, y, 3, 2, C.redLight);
  }
  function gradientDeep(g, W, H) { g.drawImage(cached('deep', W, H, (k) => gradient(k, 0, H, [C.sea2, C.sea3, C.sea4, C.sea4])), 0, 0); }

  function dial(g, s) {
    const c = 62, b = s.boat, x = (a, r) => c + Math.sin(a) * r, y = (a, r) => c - Math.cos(a) * r;
    g.clearRect(0, 0, 124, 124);
    g.drawImage(cached('dial' + I18N.lang, 124, 124, (k) => {
      disc(k, c, c, 61, '#5f1f19'); disc(k, c, c, 60, C.redDark); disc(k, c - 1, c - 1, 57, C.redLight); disc(k, c, c, 56, '#5f1f19'); disc(k, c, c, 54, C.boneDark); disc(k, c + 1, c + 1, 53, C.bone);
      for (let a = 0; a < 360; a += 5) { const r = a % 45 ? (a % 15 ? 48 : 46) : 43; line(k, x(a * RAD, r), y(a * RAD, r), x(a * RAD, 51), y(a * RAD, 51), a % 15 ? C.boneDark : C.ink, 0, a % 45 ? 1 : 2); }
      ring(k, c, c, 25, C.paper2, 6);
      text(k, 'N', c, 23, C.red, 2); text(k, 'S', c, 92, C.ink, 2); text(k, 'W', 26, 57, C.ink, 2); text(k, I18N.lang === 'de' ? 'O' : 'E', 99, 57, C.ink, 2);
      root.RELIEF?.flat(k, c, c, 54); // nur der Rand ist gewölbt
      root.RELIEF?.bake(k, [{ x: 30, y: 20, z: 50, r: 110, color: C.lamp, power: 0.8 }], { gain: 0.32, gloss: 0.15, strength: 1.3 });
    }), 0, 0);
    const o = b.targetHeading * RAD;
    line(g, c, c, x(o, 46), y(o, 46), C.redLight, 3, 2);
    disc(g, x(o, 46), y(o, 46), 5, C.redDark); disc(g, x(o, 46), y(o, 46), 4, C.red); rect(g, x(o, 46) - 2, y(o, 46) - 2, 2, 2, '#e88a6c');
    marker(g, c, c, b.heading, C.ink, 27); marker(g, c, c, b.heading, C.sea2, 23); disc(g, c, c, 4, C.ink); disc(g, c, c, 3, C.lamp); rect(g, c - 1, c - 2, 2, 1, '#fff0bf');
  }
  root.VIEWS = { sky, menu, control, berth, planOf, doors, travel, paper, landChanged, project, marker, ring, sea, look, dial, map, scope, bearingAt, bandRuns, share, unproject, mapScale, focal };
})(globalThis);
