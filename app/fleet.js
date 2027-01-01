// Spielbare Fahrzeuge: Schnittbilder für die Zentrale und Modelle von außen. Alles wird im Code gezeichnet.
// Neue Typen brauchen einen Eintrag in PLANS (Schnittbild) und in MODELS (von außen).
(function (root) {
  const { C, BAYER, SHIPS, submarine, part, layer, rect, shade, line, disc, text, hash, ship, puff } = ART, { KIT } = root;
  const STEEL = '#a9a08a', WOOD = '#8a5a3c', SKIN = '#e8b48c', BOATS = '#e8dcc0';

  // --- Räume ----------------------------------------------------------------
  // x: linke Innenkante, y: Mitte des Raums, w: Breite innen. Der Boden liegt bei y + 11.
  const gauge = (g, x, y, color) => { rect(g, x, y, 4, 4, C.ink); rect(g, x + 1, y, 2, 4, C.bone); rect(g, x, y + 1, 4, 2, C.bone); rect(g, x + 1, y + 1, 1, 1, color); };
  const torpedo = (g, x, y, w) => { rect(g, x, y, w, 3, STEEL); rect(g, x, y, w, 1, C.bone); rect(g, x + w - 2, y, 3, 3, C.red); rect(g, x - 2, y - 1, 2, 5, C.hullDark); rect(g, x + 6, y, 1, 3, '#7a725f'); };
  const barrel = (g, x, y, c) => { rect(g, x, y, 5, 6, c); rect(g, x, y, 1, 6, shade(c, 0.35)); rect(g, x + 4, y, 1, 6, shade(c, -0.35)); rect(g, x, y + 1, 5, 1, C.ink); rect(g, x, y + 4, 5, 1, C.ink); };
  const ROOMS = {
    engine: {
      color: '#6b3a2c', crew: [[0.7, 10, '#2f6a6c', '#3a2a20']],
      draw(g, x, y, w) {
        for (let i = 0; i < 3; i++) {
          const e = x + 1 + i * 11;
          if (e + 9 > x + w) break;
          rect(g, e, y + 1, 9, 10, STEEL); rect(g, e, y + 1, 9, 1, C.bone); rect(g, e + 7, y + 2, 2, 9, '#7a725f'); rect(g, e + 1, y + 4, 5, 3, '#4d473b'); rect(g, e + 2, y + 5, 1, 1, C.lamp); rect(g, e + 1, y + 9, 6, 1, '#7a725f');
        }
        gauge(g, x + 2, y - 5, C.red); gauge(g, x + 8, y - 5, C.red); rect(g, x + w - 4, y - 5, 3, 16, '#7a725f'); rect(g, x + w - 4, y - 5, 1, 16, STEEL);
      },
      live(g, x, y, w, t, on) {
        for (let i = 0; i < 3 && 11 + i * 11 <= w; i++) for (let j = 0; j < 2; j++) {
          const up = on ? Math.round(1.5 + 1.5 * Math.sin(t * 14 + i * 2 + j * 3)) : 0;
          rect(g, x + 2 + i * 11 + j * 4, y - 3 + up, 3, 4 - up, C.redLight); rect(g, x + 2 + i * 11 + j * 4, y - 3 + up, 3, 1, '#e88a6c');
        }
        if (on) for (let i = 0; i < 2; i++) { const k = (t * 0.8 + i / 2) % 1; g.globalAlpha = 0.4 * (1 - k); disc(g, x + w - 7 - k * 3, y - 2 - k * 6, 1 + k * 1.5, C.bone); g.globalAlpha = 1; }
      },
    },
    mess: {
      color: '#7a5230', crew: [[0.52, 9, '#c9553f', '#e0b060']],
      draw(g, x, y, w) {
        rect(g, x + 1, y + 2, 14, 9, '#3b3226'); rect(g, x + 1, y + 2, 14, 1, STEEL); rect(g, x + 3, y, 2, 2, C.red); rect(g, x + 10, y, 2, 2, C.sea1); gauge(g, x + 2, y - 6, C.red);
        rect(g, x + w - 7, y + 3, 6, 8, '#2f3b3c'); rect(g, x + w - 7, y + 3, 6, 1, STEEL); rect(g, x + w - 6, y, 4, 3, '#8d9a94'); rect(g, x + w - 7, y + 1, 1, 1, '#8d9a94');
        for (let i = 0; i < 3; i++) { rect(g, x + 15 + i * 5, y - 6, 1, 2, C.ink); rect(g, x + 14 + i * 5, y - 4, 3, 2, i % 2 ? C.redLight : STEEL); }
      },
      live(g, x, y, w, t, on, battery) {
        rect(g, x + 3, y + 5, 10, 3, C.ink); rect(g, x + 3, y + 5, Math.max(1, 10 * battery), 3, battery < 0.2 ? '#ff7a5c' : C.lamp);
        rect(g, x + w - 5, y + 6, 2, 2, Math.floor(t * 5) % 3 ? '#ff9a5c' : '#ffd27a');
        for (let i = 0; i < 2; i++) { const k = (t * 0.5 + i / 2) % 1; g.globalAlpha = 0.5 * (1 - k); rect(g, x + w - 5 + Math.sin(k * 6 + i), y - 1 - k * 7, 1, 2, C.bone); g.globalAlpha = 1; }
      },
    },
    control: {
      color: '#3d5a52', crew: [[0.42, 5, '#f3e8cf', '#f3e8cf'], [0.7, 1, '#2f6a6c', '#8c4a2a']],
      draw(g, x, y, w) {
        rect(g, x + 6, y - 10, 4, 14, C.hullLight); rect(g, x + 6, y - 10, 1, 14, C.bone); rect(g, x + 9, y - 10, 1, 14, C.hullDark); rect(g, x + 3, y + 2, 10, 2, C.ink); rect(g, x + 3, y + 1, 2, 1, C.lamp); rect(g, x + 11, y + 1, 2, 1, C.lamp);
        rect(g, x + 22, y - 10, 1, 21, C.boneDark); rect(g, x + 26, y - 10, 1, 21, C.boneDark); for (let j = -8; j < 11; j += 3) rect(g, x + 22, y + j, 5, 1, C.boneDark);
        if (w > 38) { rect(g, x + w - 9, y + 2, 9, 2, WOOD); rect(g, x + w - 8, y + 1, 7, 1, C.paper); rect(g, x + w - 8, y + 4, 1, 7, '#5b3a26'); rect(g, x + w - 2, y + 4, 1, 7, '#5b3a26'); }
        gauge(g, x + w - 9, y - 6, C.red); gauge(g, x + w - 4, y - 6, C.sea1);
        rect(g, x + 1, y - 5, 1, 4, C.red); rect(g, x, y - 4, 3, 1, C.red); rect(g, x, y + 5, 4, 6, '#23393a');
      },
      live(g, x, y, w, t) { for (let i = 0; i < 2; i++) rect(g, x + 1 + i * 2, y + 7, 1, 1, Math.floor(t * 1.5 + i) % 3 ? '#8fd0c4' : C.red); },
    },
    bunks: {
      color: '#6d5a33', crew: [[0.78, 3, '#e59d3c', '#2b2320']],
      draw(g, x, y, w) {
        for (const j of [-3, 5]) { rect(g, x + 1, y + j + 3, 20, 1, '#3b2a1c'); rect(g, x + 1, y + j + 1, 20, 2, j < 0 ? C.redLight : C.sea1); rect(g, x + 1, y + j, 4, 2, C.bone); }
        rect(g, x + 4, y - 5, 3, 3, SKIN); rect(g, x + 4, y - 5, 3, 1, '#8c4a2a'); rect(g, x + 7, y - 4, 11, 2, shade(C.redLight, 0.2));
        rect(g, x + 1, y - 4, 1, 15, '#3b2a1c'); rect(g, x + 20, y - 4, 1, 15, '#3b2a1c');
        if (w > 28) { rect(g, x + w - 6, y - 6, 5, 4, C.ink); rect(g, x + w - 5, y - 5, 3, 2, '#e59d86'); }
      },
      live(g, x, y, w, t) { const k = (t * 0.35) % 1; g.globalAlpha = 1 - k; const n = k < 0.5 ? 2 : 3; rect(g, x + 7 + k * 3, y - 6 - k * 3, n, 1, C.bone); rect(g, x + 7 + k * 3 + n - 2, y - 5 - k * 3, 1, 1, C.bone); rect(g, x + 7 + k * 3, y - 4 - k * 3, n, 1, C.bone); g.globalAlpha = 1; },
    },
    torpedo: {
      color: '#57443a', crew: [],
      draw(g, x, y, w) { for (const j of [-4, 2, 7]) torpedo(g, x + 3, y + j, Math.min(17, w - 6)); rect(g, x + w / 2, y - 10, 1, 5, C.boneDark); rect(g, x + w / 2 - 1, y - 6, 3, 1, C.boneDark); },
    },
    radio: {
      color: '#4a4f5e', crew: [[0.55, 1, '#5d6f92', '#2b2320']],
      draw(g, x, y, w) {
        rect(g, x + 1, y - 5, 11, 8, '#2b3238'); rect(g, x + 1, y - 5, 11, 1, STEEL); gauge(g, x + 2, y - 3, C.red); rect(g, x + 1, y + 3, 14, 2, WOOD); rect(g, x + 2, y + 5, 1, 6, '#5b3a26'); rect(g, x + 13, y + 5, 1, 6, '#5b3a26');
        if (w > 26) { rect(g, x + w - 9, y - 6, 8, 6, C.paper); rect(g, x + w - 7, y - 4, 2, 2, C.land); rect(g, x + w - 4, y - 3, 1, 1, C.red); rect(g, x + w - 8, y + 4, 7, 7, '#6b5236'); rect(g, x + w - 8, y + 7, 7, 1, '#3b2a1c'); }
      },
      live(g, x, y, w, t) { disc(g, x + 9, y - 1, 2, '#0e2930'); const a = t * 2.5; line(g, x + 9, y - 1, x + 9 + Math.cos(a) * 2, y - 1 + Math.sin(a) * 2, '#7fe0a4'); for (let i = 0; i < 3; i++) rect(g, x + 3 + i * 2, y + 1, 1, 1, Math.sin(t * 4 + i * 2) > 0 ? C.lamp : C.redDark); },
    },
    ammo: {
      color: '#54504a', crew: [[0.5, 5, '#c3b795', '#5e7a74']],
      draw(g, x, y, w) {
        for (let i = 0; i < Math.floor((w - 4) / 4); i++) for (const j of [-5, 6]) { rect(g, x + 2 + i * 4, y + j + 1, 3, 4, '#c08a3e'); rect(g, x + 2 + i * 4, y + j, 3, 1, STEEL); rect(g, x + 2 + i * 4, y + j + 1, 1, 4, C.lamp); }
        rect(g, x + 1, y, w - 2, 1, '#2b2320');
      },
    },
    charges: {
      color: '#4d5648', crew: [[0.75, 3, '#2f6a6c', '#f3e8cf']],
      draw(g, x, y, w) { for (let i = 0; i < Math.floor((w * 0.62) / 6); i++) { barrel(g, x + 1 + i * 6, y + 5, '#6f8180'); if (i % 3 < 2) barrel(g, x + 3 + i * 6, y - 2, '#5d6f72'); } },
    },
    hold: {
      color: '#5a4634', crew: [[0.72, 6, '#e8b23c', '#e8b23c']],
      draw(g, x, y, w) {
        for (let i = 0; i < Math.floor((w * 0.6) / 9); i++) for (let j = 0; j < 2; j++) {
          const bx = x + 1 + i * 9 + j * 2, by = y + 6 - j * 6;
          rect(g, bx, by, 8, 5, '#a08a5b'); rect(g, bx, by, 8, 1, '#c3b795'); rect(g, bx + 1, by + 2, 6, 1, '#6b5236'); for (let k = 0; k < 3; k++) rect(g, bx + 1 + k * 2, by - 1, 2, 1, k % 2 ? '#8fc0aa' : '#c3d8d0');
        }
      },
    },
  };

  // Ein Matrose, 6 × 14 Pixel
  function sailor(g, x, y, shirt, hat, left, step) {
    x = Math.round(x); y = Math.round(y);
    const leg = step ? 1 : 0;
    rect(g, x + 1, y, 4, 2, hat); rect(g, left ? x : x + 1, y + 1, 5, 1, shade(hat, -0.3));
    rect(g, x + 1, y + 2, 4, 3, SKIN); rect(g, left ? x + 1 : x + 4, y + 3, 1, 1, C.ink); rect(g, left ? x + 4 : x + 1, y + 2, 1, 3, shade(SKIN, -0.25));
    rect(g, x, y + 5, 6, 5, shirt); rect(g, x, y + 5, 6, 1, shade(shirt, 0.3)); rect(g, left ? x + 5 : x, y + 6, 1, 4, shade(shirt, -0.3)); rect(g, left ? x : x + 5, y + 9, 1, 1, SKIN);
    rect(g, x + 1 - leg, y + 10, 2, 4, '#22303a'); rect(g, x + 3 + leg, y + 10, 2, 4, C.ink);
  }

  function room(g, [kind, x, w, dy = 0], cx, cy) {
    const r = ROOMS[kind], l = cx + x + 2, y = cy + dy, iw = w - 4, warm = shade(r.color, 0.22), deep = shade(r.color, -0.3);
    rect(g, cx + x, y - 12, w, 26, C.ink); rect(g, l, y - 10, iw, 22, r.color); rect(g, cx + x + 1, y - 12, w - 2, 1, C.hullDark);
    for (let j = 0; j < 20; j++) for (let i = 0; i < iw; i++) {
      const lit = 1.15 - Math.hypot((i - iw / 2) / (iw * 0.55), j / 17), b = BAYER[(j % 4) * 4 + (i % 4)] / 16;
      if (lit > 0.25 + b * 0.7) rect(g, l + i, y - 10 + j, 1, 1, warm); else if (lit < -b * 0.7) rect(g, l + i, y - 10 + j, 1, 1, deep);
    }
    rect(g, l, y - 9, iw, 1, '#8d8468'); rect(g, l, y - 7, iw, 1, deep); for (let i = 4; i < iw; i += 9) rect(g, l + i, y - 10, 1, 4, C.ink);
    rect(g, l + iw / 2 - 2, y - 10, 4, 1, C.ink); rect(g, l + iw / 2 - 2, y - 9, 4, 2, C.lamp); rect(g, l + iw / 2 - 1, y - 9, 2, 1, '#fff0bf');
    rect(g, l, y + 11, iw, 1, '#5b4c3e'); for (let i = 0; i < iw; i += 3) rect(g, l + i, y + 12, 1, 1, '#2b2320');
    r.draw(g, l, y, iw);
  }

  // --- Baupläne -------------------------------------------------------------
  // cx, cy: Rumpfmitte im Bild. water: Wasserlinie aufgetaucht. draft: tiefster Punkt unter der Wasserlinie.
  // U-Boote: r Rumpfhöhe halb, stern/nose Länge zu Heck und Bug. tower [x, Breite, Höhe] kommt aus dem Modell
  // spots: weitere Stellen, die man betreten kann (stations.js), als [x, y, Breite, Höhe] zur Rumpfmitte. Beim U-Boot folgt der Turm unten
  // Schiffe: deck und keel als Höhe zur Mitte, stern/nose wie oben
  const PLANS = {
    small: { w: 206, h: 84, cx: 106, cy: 56, water: 48, r: 22, stern: 88, nose: 92, label: 'K3', rooms: [['engine', -66, 40], ['control', -24, 42], ['radio', 20, 28], ['torpedo', 50, 22]] },
    standard: { w: 264, h: 92, cx: 136, cy: 62, water: 54, r: 24, stern: 116, nose: 120, label: 'U7', rooms: [['engine', -92, 40], ['mess', -50, 38], ['control', -10, 48], ['radio', 40, 34], ['torpedo', 76, 26]] },
    cruiser: { w: 268, h: 120, cx: 138, cy: 76, water: 56, r: 36, stern: 120, nose: 124, label: 'U20', rooms: [
      ['mess', -84, 38, -13], ['radio', -44, 34, -13], ['control', -8, 48, -13], ['bunks', 42, 36, -13], ['engine', -92, 44, 13], ['charges', -46, 36, 13], ['ammo', -8, 34, 13], ['bunks', 28, 30, 13], ['torpedo', 60, 30, 13]] },
    speedboat: { surface: true, w: 220, h: 78, cx: 108, cy: 48, water: 54, deck: -16, keel: 20, stern: 98, nose: 108, label: 'S5', spots: { tower: [-20, -38, 32, 13] }, rooms: [['engine', -84, 40, 0], ['engine', -42, 30, 0], ['radio', -10, 32, 0], ['bunks', 24, 34, 0]] },
    corvette: { surface: true, w: 266, h: 112, cx: 134, cy: 80, water: 84, deck: -18, keel: 22, stern: 122, nose: 130, label: 'W12', spots: { tower: [2, -54, 34, 23] }, rooms: [['charges', -106, 38, 0], ['engine', -66, 44, 0], ['mess', -20, 38, 0], ['radio', 20, 34, 0], ['ammo', 56, 28, 0]] },
    trawler: { surface: true, w: 206, h: 112, cx: 102, cy: 78, water: 82, deck: -18, keel: 24, stern: 88, nose: 98, label: 'F31', spots: { tower: [-55, -49, 37, 18], chart: [-62, -31, 44, 13] }, rooms: [['engine', -72, 40, 0], ['radio', -30, 34, 0], ['hold', 6, 50, 0]] },
  };
  for (const p of Object.values(PLANS)) p.draft = p.surface ? p.cy + p.keel - p.water : p.cy + p.r - 2 - p.water;
  const PROP_DROP = 4, SCOPE_OUT = 22; // Schraube unter der Rumpfmitte, Hub des Sehrohrs
  const planOf = (type) => PLANS[type] || PLANS.standard;

  // Über Wasser zeichnen die U-Boote dieselben Bauteile wie in der Bootsauswahl (MODELS), damit beide Bilder gleich aussehen.
  // k: Pixel pro Meter, mid: Bootsmitte, high: Höhe des Decks über der Wasserlinie
  function modelFit(p, model, length) {
    const w = p.stern + p.nose, k = w / length;
    return { w, k, mid: p.cx + Math.round((p.nose - p.stern) / 2), high: Math.round(model.deck * k) };
  }
  function modelPart(g, fit, water, [x, w, up, h, c, style]) {
    const pw = Math.max(1, Math.round(w * fit.w)), ph = Math.max(1, Math.round(h * fit.k));
    part(g, fit.mid + Math.round(x * fit.w - pw / 2), water - Math.round(up * fit.k) - ph, pw, ph, c, style, fit.k, 1);
  }
  function submarineHull(g, p, type, color) {
    const m = craft(type, color || C.red), fit = modelFit(p, m, modelOf(type).length), { w, k, mid, high } = fit;
    const { cx: CX, cy: CY, water } = p, keel = CY + p.r - 2, light = shade(m.side, 0.18), dark = shade(m.side, -0.25);
    for (const [a, ha, b, hb] of m.rig) line(g, mid + a * w, water - ha * k, mid + b * w, water - hb * k, C.hullDark);
    for (const q of m.parts) if (q[6] !== 'scope') modelPart(g, fit, water, q);
    // Ruder und Schraubenwelle liegen unter der Wasserlinie
    const sx = CX - p.stern - 8, sy = CY + PROP_DROP;
    rect(g, sx, sy + 6, 30, 8, C.redDark); rect(g, sx, sy + 6, 30, 1, C.red); rect(g, sx, sy + 13, 30, 1, shade(C.redDark, -0.3)); rect(g, sx + 7, sy + 6, 1, 8, shade(C.redDark, -0.3));
    rect(g, sx + 2, sy - 2, 14, 4, C.boneDark); rect(g, sx + 2, sy - 2, 14, 1, C.bone);
    // Rumpf: über Wasser wie im Modell, darunter läuft er zum Kiel hin rund zu
    const red = Math.round(water + (keel - water) * 0.62);
    const row = (y) => {
      const up = (water - y - 0.5) / high, d = Math.min(1, (y - water) / (keel - water)), round = 1 - Math.sqrt(1 - d * d);
      const [bow, stern] = up > 0 ? [0.09 * up * up, 0.12 * up * up] : [0.18 * round, 0.2 * round];
      return [CX - p.stern + Math.round(stern * w), CX + p.nose - Math.round(bow * w)];
    };
    for (let y = water - high; y <= keel; y++) {
      const [left, right] = row(y), up = (water - y - 0.5) / high;
      rect(g, left, y, right - left, 1, y === water - high ? m.trim : up > 0.72 ? light : y < red ? m.side : y === red ? C.bone : y < keel - 5 ? C.red : C.redDark);
      for (let x = left; x < right; x++) {
        const b = BAYER[(y % 4) * 4 + (x % 4)] / 16;
        if (y > water - high && y < red && b > (x - left) / (w * 0.16)) rect(g, x, y, 1, 1, dark); // Schatten zum Heck hin
        else if (y >= red - 8 && y < red && b < (y - red + 8) / 10) rect(g, x, y, 1, 1, dark);
        else if (y >= keel - 9 && y < keel - 4 && b < (y - keel + 10) / 6) rect(g, x, y, 1, 1, C.redDark);
      }
    }
    for (let x = -Math.round(p.stern * 0.67); x <= p.nose * 0.65; x += 7) rect(g, CX + x, water - high + 4, 3, 1, dark); // Flutschlitze
    for (let x = -Math.round(p.stern * 0.75); x <= p.nose * 0.75; x += 6) rect(g, CX + x, keel - 6, 1, 1, C.redLight); // Nieten
    for (const y of [4, 10]) rect(g, CX + p.nose - 13, water + y, 8, 2, dark); // Torpedorohre
    for (let x = -Math.round(p.stern * 0.86), i = 0; x < p.nose * 0.84; x += 19, i++) for (let y = water - high + 7; y < keel - 3; y++) { const [left, right] = row(y); if (CX + x > left + 2 && CX + x < right - 3) { rect(g, CX + x, y, 1, 1, y < red ? dark : shade(C.redDark, -0.2)); if (y % 4 === 0 && y < red) rect(g, CX + x + 1, y, 1, 1, light); } }
    for (let i = 0; i < 16; i++) { const x = Math.round((hash(i + 3) - 0.5) * w * 0.86), y = water - high + 5 + Math.round(hash(i + 20) * 3), long = 3 + hash(i + 31) * 7, [left, right] = row(y); if (CX + x > left + 3 && CX + x < right - 3) for (let j = 0; j < long; j++) if (hash(i * 9 + j) > 0.3) rect(g, CX + x, y + j, 1, 1, '#8a5f4a'); }
    for (let i = 0; i < 4; i++) { rect(g, CX + p.nose - 30, water + 2 + i * 4, 3 - (i % 2), 1, C.bone); rect(g, CX - p.stern + 26, water + 2 + i * 4, 3 - (i % 2), 1, C.bone); } // Tiefgangsmarken
  }
  function deckGun(g, x, deck, dir) {
    rect(g, x - 3, deck - 3, 7, 3, C.hullDark); rect(g, x - 4, deck - 8, 9, 6, C.hull); rect(g, x - 4, deck - 8, 9, 1, C.hullLight); rect(g, x + (dir > 0 ? 3 : -4), deck - 8, 2, 6, shade(C.hull, -0.25));
    rect(g, dir > 0 ? x + 5 : x - 18, deck - 7, 14, 2, C.hullDark); rect(g, dir > 0 ? x + 5 : x - 18, deck - 7, 14, 1, C.hullLight);
  }

  // Rumpf eines Schiffs: Deck steigt zum Bug an, scharfer Steven, Kiel hinten mit Ruder und Schraube
  function shipHull(g, p, type, color) {
    const { cx: CX, cy: CY } = p, side = { speedboat: '#7f918f', corvette: '#8a9b98', trawler: '#2f6a6c' }[type], light = shade(side, 0.3), dark = shade(side, -0.25), high = p.keel - p.deck, band = color || C.red;
    const sheer = (x) => (x > 0 ? Math.round(Math.pow(x / p.nose, 2) * (type === 'speedboat' ? 5 : 9)) : x < -p.stern * 0.6 ? 2 : 0);
    for (let x = -p.stern; x <= p.nose; x++) {
      const bow = Math.max(0, (x - p.nose * 0.55) / (p.nose * 0.45)), aft = Math.max(0, (-x - p.stern * 0.8) / (p.stern * 0.2));
      const top = p.deck - sheer(x), bottom = Math.round(p.keel - high * 0.95 * Math.pow(bow, type === 'speedboat' ? 1.5 : 2.6) - high * 0.42 * Math.pow(aft, 1.5));
      for (let y = top; y < Math.max(bottom, top + 2); y++) {
        const wl = p.water - CY, b = BAYER[((y + 64) % 4) * 4 + ((x + 400) % 4)] / 16;
        const c = y === top ? '#d9cba6' : y < top + 3 ? light : y >= wl + 3 ? (y > p.keel - 5 && b < 0.6 ? shade(C.redDark, -0.2) : C.redDark) : y >= wl ? C.bone : y > wl - 7 && b < 0.45 ? dark : b > 0.9 && y < top + 8 ? light : side;
        rect(g, CX + x, CY + y, 1, 1, c);
      }
      if (x % 22 === 0 && Math.abs(x) < p.stern - 8) rect(g, CX + x, CY + top + 3, 1, Math.max(1, p.water - CY - top - 4), dark);
    }
    for (let x = -Math.round(p.stern * 0.9); x < p.nose * 0.5; x += 5) rect(g, CX + x, CY + p.water - CY + 6, 1, 1, C.redLight);
    text(g, p.label, CX + p.nose - 26, CY + p.deck + 3, C.bone); rect(g, CX + p.nose - 14, CY + p.deck + 3, 2, 5, C.ink); rect(g, CX + p.nose - 16, CY + p.deck + 6, 6, 1, C.ink);
    const sy = CY + p.keel - 9, sx = CX - p.stern; // Ruder
    rect(g, sx + 1, sy - 5, 5, 13, '#5f1f19'); rect(g, sx + 1, sy - 5, 1, 13, C.red); rect(g, sx + 12, sy, 8, 2, C.boneDark);
    const d = CY + p.deck, posts = (from, to) => { rect(g, CX + from, d - 8, to - from, 1, C.bone); rect(g, CX + from, d - 4, to - from, 1, C.boneDark); for (let x = from; x <= to; x += 8) rect(g, CX + x, d - 8, 1, 8, C.boneDark); };
    const house = (x, y, w, h, c) => { rect(g, CX + x, d - y - h, w, h, c); rect(g, CX + x, d - y - h, w, 1, shade(c, 0.4)); rect(g, CX + x + w - 4, d - y - h + 1, 4, h - 1, shade(c, -0.22)); rect(g, CX + x, d - y - 1, w, 1, shade(c, -0.3)); rect(g, CX + x, d - y - h, 1, h, shade(c, 0.3)); };
    const pane = (x, y, w, h) => { rect(g, CX + x, d - y, w, h, C.ink); rect(g, CX + x + 1, d - y + 1, w - 2, h - 2, C.lamp); rect(g, CX + x + 1, d - y + 1, 1, h - 2, '#fff0bf'); };
    if (type === 'corvette') {
      posts(-118, -60); posts(74, 106);
      for (let i = 0; i < 5; i++) barrel(g, CX - 114 + i * 7, d - 7, '#6f8180'); rect(g, CX - 116, d - 1, 38, 1, C.ink); // Ablaufbahn
      house(-50, 0, 88, 13, '#b6c4ba'); house(2, 13, 34, 12, '#c9d3c8'); house(8, 25, 22, 9, C.bone); rect(g, CX + 5, d - 35, 29, 2, '#39484b');
      for (let i = 0; i < 6; i++) pane(-46 + i * 9, 10, 5, 6); for (let i = 0; i < 3; i++) pane(7 + i * 9, 22, 6, 5); for (let i = 0; i < 3; i++) pane(10 + i * 7, 32, 5, 4);
      for (let y = 0; y < 22; y++) { rect(g, CX - 26, d - 35 + y, 14, 1, y < 4 ? C.ink : y < 9 ? band : '#8a9b98'); rect(g, CX - 26, d - 35 + y, 3, 1, y < 4 ? '#39484b' : y < 9 ? shade(band, 0.35) : '#b6c4ba'); rect(g, CX - 16, d - 35 + y, 4, 1, y < 4 ? C.ink : y < 9 ? shade(band, -0.3) : '#6f8180'); }
      rect(g, CX + 18, d - 60, 2, 25, '#39484b'); rect(g, CX + 10, d - 52, 18, 1, '#39484b'); line(g, CX + 19, d - 58, CX + 104, d - 12, '#5e7a74'); line(g, CX + 18, d - 58, CX - 96, d - 9, '#5e7a74');
      deckGun(g, CX + 58, d - 3, 1); rect(g, CX + 50, d - 3, 18, 3, '#6f8180'); rect(g, CX - 50, d - 18, 16, 4, BOATS); rect(g, CX - 49, d - 16, 14, 1, C.redLight); rect(g, CX - 48, d - 20, 1, 6, '#39484b'); rect(g, CX - 37, d - 20, 1, 6, '#39484b');
    } else if (type === 'speedboat') {
      posts(-92, -52); house(-30, 0, 52, 9, '#b6c4ba'); house(-20, 9, 32, 11, band); house(-16, 20, 20, 2, '#39484b');
      for (let i = 0; i < 4; i++) pane(-17 + i * 7, 18, 5, 5); for (let i = 0; i < 4; i++) { rect(g, CX - 26 + i * 12, d - 6, 3, 3, C.ink); rect(g, CX - 25 + i * 12, d - 5, 1, 1, C.lamp); }
      for (const x of [-50, 30]) { rect(g, CX + x, d - 6, 34, 5, '#5e7a74'); rect(g, CX + x, d - 6, 34, 1, C.hullLight); rect(g, CX + x + 32, d - 6, 3, 5, C.red); for (const o of [6, 22]) rect(g, CX + x + o, d - 6, 1, 6, C.ink); }
      rect(g, CX - 10, d - 40, 1, 19, '#39484b'); rect(g, CX - 14, d - 34, 9, 1, '#39484b'); rect(g, CX - 11, d - 42, 3, 2, C.lamp);
      rect(g, CX - 74, d - 6, 8, 6, C.hull); rect(g, CX - 88, d - 7, 16, 1, C.ink); rect(g, CX - 88, d - 5, 16, 1, C.ink);
    } else {
      posts(-84, -66); posts(20, 82); house(-62, 0, 44, 13, '#d9cba6'); house(-52, 13, 30, 15, C.bone); rect(g, CX - 55, d - 31, 37, 3, band);
      for (let i = 0; i < 3; i++) pane(-49 + i * 9, 25, 7, 7); for (let i = 0; i < 4; i++) pane(-58 + i * 9, 10, 5, 5);
      for (let y = 0; y < 18; y++) { rect(g, CX - 72, d - 24 + y, 9, 1, y < 4 ? C.ink : y < 8 ? C.bone : band); rect(g, CX - 72, d - 24 + y, 2, 1, y < 4 ? '#39484b' : shade(band, 0.35)); } rect(g, CX - 74, d - 6, 13, 6, '#8a9b98');
      rect(g, CX + 30, d - 58, 3, 58, '#6b5236'); rect(g, CX + 30, d - 58, 1, 58, '#a08a5b'); line(g, CX + 32, d - 14, CX - 2, d - 44, '#6b5236', 0, 2); line(g, CX + 31, d - 56, CX - 2, d - 44, '#4b4b4f'); line(g, CX + 32, d - 57, CX + 88, d - 12, '#4b4b4f');
      for (let i = 0; i < 26; i++) for (let j = 0; j < 14 - Math.abs(i - 13) * 0.5; j++) if ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0) rect(g, CX - 12 + i, d - 1 - j, 1, 1, '#c08a3e'); // Netz
      for (let i = 0; i < 4; i++) disc(g, CX - 9 + i * 7, d - 2, 2, i % 2 ? C.redLight : C.lamp);
      rect(g, CX + 44, d - 6, 16, 6, '#a08a5b'); rect(g, CX + 44, d - 6, 16, 1, '#c3b795'); deckGun(g, CX + 70, d - 4, 1);
    }
  }

  const layers = new Map();
  function drawn(type, color) {
    const p = planOf(type), id = p.label + (color || '');
    if (!layers.has(id)) {
      const c = layer(p.w, p.h), g = c.getContext('2d');
      p.surface ? shipHull(g, p, type, color) : submarineHull(g, p, type, color);
      for (const r of p.rooms) room(g, r, p.cx, p.cy);
      layers.set(id, c);
    }
    return layers.get(id);
  }

  // Fester Teil des Schnittbilds doppelt so groß, für das Licht darauf
  const doubled = new Map();
  function drawnTwice(type, color) {
    const c = drawn(type, color);
    if (!doubled.has(c)) { const q = layer(c.width * 2, c.height * 2); q.getContext('2d').drawImage(FINE.twice('hull', c.width, c.height, (k) => k.drawImage(c, 0, 0)), 0, 0); doubled.set(c, q); }
    return doubled.get(c);
  }

  // Schnorchel hinten am Turm: reicht bis knapp über die Wasserlinie bei y = surface, oben bläst der Diesel ab
  function snorkel(g, ox, oy, type, surface, time) {
    const p = planOf(type), x = Math.round(ox) + p.cx + p.tower[0] + 4, foot = Math.round(oy) + p.cy - p.r + 9 - p.tower[2], top = Math.min(surface - 9, foot - 6);
    for (let i = 11; i >= 0; i--) { const age = time * 4.2, k = (i + age % 1) / 12, n = Math.floor(age) - i; puff(g, x - 3 - k * 34, top - k * 15 + Math.sin(n + k * 5) * 1.5, 2 + k * 5, k, ART.SMOKE, n); }
    rect(g, x, top, 5, foot - top + 4, C.hullDark); rect(g, x, top, 1, foot - top + 4, C.hullLight);
    for (let y = top + 12; y < foot; y += 9) rect(g, x, y, 5, 1, C.boneDark);
    rect(g, x - 2, top - 3, 9, 5, C.hull); rect(g, x - 2, top - 3, 9, 1, C.hullLight); rect(g, x + 5, top - 1, 2, 2, C.ink); rect(g, x - 4, top, 3, 2, C.redDark);
  }

  // Schnittbild des eigenen Fahrzeugs. mast: wie weit das Periskop ausgefahren ist. alarm: 0 bis 1
  function boat(g, ox, oy, time, spinning, mast, battery, type, color, alarm = 0, damage = 0, aircraft = false) {
    ox = Math.round(ox); oy = Math.round(oy);
    const p = planOf(type), cx = ox + p.cx, cy = oy + p.cy;
    if (!p.surface && mast) { // Sehrohr aus dem Modell, fährt aus dem Turm aus
      const m = craft(type, color || C.red), fit = modelFit({ ...p, cx }, m, modelOf(type).length);
      for (const q of m.parts) if (q[6] === 'scope') modelPart(g, fit, oy + p.water + SCOPE_OUT - mast, q);
      if (mast > SCOPE_OUT) { const [x, w, up, , c] = m.parts.find((q) => q[6] === 'scope'), foot = oy + p.water - Math.round(up * fit.k), pw = Math.max(1, Math.round(w * fit.w)); rect(g, fit.mid + Math.round(x * fit.w - pw / 2), foot + SCOPE_OUT - mast, pw, mast - SCOPE_OUT, c); }
    }
    if (p.surface && type !== 'speedboat') { // Schornsteinrauch
      const [fx, fy] = type === 'corvette' ? [-19, 36] : [-68, 25];
      for (let i = 13; i >= 0; i--) { const age = time * (spinning ? 4.2 : 2.1), k = (i + age % 1) / 14, n = Math.floor(age) - i; puff(g, cx + fx - k * 52, cy + p.deck - fy - 2 - k * 30 + Math.sin(n + k * 5) * 2, 3 + k * 7, k, ART.SMOKE, n); }
    }
    g.drawImage(drawn(type, color), ox, oy);
    root.RELIEF?.stamp(g, 'hull' + type + color, drawn(type, color), ox, oy, undefined, { ambient: 0.43, gain: 0.3, strength: 0.8, gloss: 0.08 });
    p.rooms.forEach(([kind, x, w, dy = 0], n) => {
      const r = ROOMS[kind], l = cx + x + 2, y = cy + dy, iw = w - 4;
      if (r.live) r.live(g, l, y, iw, time + n * 1.7, spinning, battery);
      r.crew.forEach(([at, walk, shirt, hat], i) => {
        const a = time * 0.5 + n * 2 + i * 3, going = walk > 3 && Math.abs(Math.cos(a)) > 0.3, reach = Math.min(walk, iw * 0.3) / 2;
        sailor(g, Math.max(l, Math.min(l + iw - 6, l + at * iw - 3 + Math.sin(a) * reach)), y - 3, shirt, hat, Math.cos(a) < 0, going && Math.floor(time * 4) % 2);
      });
      if (alarm >= 0.4) { // Alarmlicht
        const on = Math.floor(time * 3) % 2; rect(g, l + iw / 2 - 2, y - 9, 4, 2, on ? '#ff7a5c' : C.redDark);
        if (on) { g.globalAlpha = 0.16; rect(g, l, y - 10, iw, 22, '#ff5a3c'); g.globalAlpha = 1; }
      }
    });
    // Schäden: Wasser dringt ein, Funken sprühen, bei schweren Treffern brennt es
    for (let n = 0; n < Math.ceil(damage * p.rooms.length); n++) {
      const [, x, w, dy = 0] = p.rooms[(n * 2 + 1) % p.rooms.length], l = cx + x + 2, y = cy + dy, iw = w - 4, level = Math.round(2 + damage * 6 + Math.sin(time * 2 + n));
      g.globalAlpha = 0.6; rect(g, l, y + 11 - level, iw, level, C.sea1); g.globalAlpha = 1; rect(g, l, y + 11 - level, iw, 1, C.foam);
      for (let i = 0; i < 7; i++) { const k = (time * 1.6 + i / 7) % 1; rect(g, l + 2 + k * 9, y - 6 + k * k * (16 - level), 1, 2, i % 2 ? C.foam : '#8fc0b2'); }
      if (damage > 0.4 && Math.sin(time * 5 + n * 3) > 0.4) for (let i = 0; i < 5; i++) rect(g, l + iw - 5 - hash(i + Math.floor(time * 9)) * 7, y - 7 + hash(i * 3 + Math.floor(time * 9)) * 8, 1, 1, i % 2 ? '#fff0bf' : C.lamp);
      if (damage > 0.6 && n === 0) for (let i = 0; i < 6; i++) { const h = 3 + 5 * hash(i + Math.floor(time * 8)); rect(g, l + iw * 0.4 + i * 2, y + 11 - level - h, 2, h, i % 2 ? '#ff9a5c' : C.lamp); }
    }
    if (p.surface && aircraft) { // Flugzeug auf der Startschiene
      const at = type === 'corvette' ? -82 : 14, d = cy + p.deck;
      rect(g, cx + at - 21, d - 12, 42, 2, '#39484b'); rect(g, cx + at - 21, d - 12, 42, 1, C.boneDark); for (const q of [-17, 0, 16]) rect(g, cx + at + q, d - 10, 2, 10, '#39484b');
      plane(g, cx + at, d - 22, 3.4, 90, time, true, false);
    }
    if (p.surface) { // Wache an Deck
      const at = type === 'corvette' ? (aircraft ? -55 : -70) : type === 'speedboat' ? -62 : 8, a = time * 0.4;
      sailor(g, cx + at + Math.sin(a) * 4, cy + p.deck - 14, '#e8b23c', '#f3e8cf', Math.cos(a) < 0, Math.floor(time * 4) % 2);
      const fx = cx - p.stern + 3, fy = cy + p.deck - 15; rect(g, fx, fy, 1, 15, '#6b5236'); for (let i = 0; i < 9; i++) rect(g, fx - 1 - i, fy + Math.sin(i * 0.8 - time * 5), 1, 5, i > 2 && i < 6 ? C.bone : color || C.redLight);
    }
    const phase = spinning ? [1, 0.57, 0.14, 0.57][Math.floor(time * 12) % 4] : 1, size = Math.round((p.surface ? 8 : p.r * 0.5) * phase), px = p.surface ? cx - p.stern + 8 : cx - p.stern - 10, py = p.surface ? cy + p.keel - 8 : cy + PROP_DROP;
    rect(g, px, py - size, 4, size * 2, C.lamp); rect(g, px, py - size, 1, size * 2, '#fff0bf'); rect(g, px + 3, py - size, 1, size * 2, '#c08a3e'); rect(g, px - 1, py - 3, 6, 6, C.boneDark); rect(g, px - 1, py - 3, 6, 1, C.bone);
  }

  // --- Suchflugzeug „Hummel“: erfundener Hochdecker mit Schwimmern und doppeltem Leitwerk ---
  const PLANE = { true: ['#e8b23c', '#2f6a6c'], false: ['#c3cfc6', '#a5382b'] };
  // Von der Seite bis von vorn. x, y: Rumpfmitte, scale: Pixel pro Meter, aspect: Kurs relativ zur Blickrichtung
  function plane(g, x, y, scale, aspect, time, own, flying = true) {
    const k = scale, sin = Math.sin(aspect * Math.PI / 180), dir = sin >= 0 ? 1 : -1, side = Math.abs(sin), front = Math.sqrt(1 - side * side), [body, band] = PLANE[!!own], dark = shade(body, -0.3), light = shade(body, 0.4);
    x = Math.round(x); y = Math.round(y);
    const long = Math.max(2.2, 10 * side), box = (at, w, up, h, c) => rect(g, x + dir * at * k - (w * k) / 2, y - (up + h) * k, w * k, h * k, c);
    for (const at of front > 0.5 ? [-2.4 * front, 2.4 * front] : [0]) { // Schwimmer und Streben
      const w = Math.max(1, 7.5 * side); box(at + 0.5 * side, w, -2.9, 0.9, dark); box(at + 0.5 * side, w, -2.2, 0.3, light);
      for (const q of side > 0.4 ? [-1.6 * side, 1.8 * side] : [0]) box(at + q, 0.3, -2, 1.6, '#39484b');
    }
    for (let i = 0; i < Math.ceil(long * k); i++) { // Rumpf läuft zum Heck spitz zu
      const u = i / (long * k), h = side > 0.35 ? (u < 0.55 ? 0.5 + 1.5 * (u / 0.55) : 2 - Math.max(0, u - 0.88) * 7) : 2, left = x + dir * (u - 0.5) * long * k;
      rect(g, left, y - (h * 0.5 + 0.1) * k, 1, h * k, side > 0.35 && u > 0.26 && u < 0.36 ? band : body); rect(g, left, y - (h * 0.5 + 0.1) * k, 1, Math.max(1, 0.35 * k), light); rect(g, left, y + (h * 0.5 - 0.5) * k, 1, Math.max(1, 0.4 * k), dark);
    }
    if (side > 0.35) box(2.1 * side, 1.7 * side, 0.4, 0.8, '#33505a'); else box(0, 1.4, 0.3, 0.7, '#33505a');
    const wing = 2.8 * side + 13 * front; box(0.8 * side, wing, 1.2, 0.5, body); rect(g, x + dir * 0.8 * side * k - (wing * k) / 2, y - 1.7 * k, wing * k, 1, light);
    for (const q of [-1, 1]) { if (front > 0.4) { box(q * wing * 0.42, 1.4 * front, 1.2, 0.5, band); box(q * 1.7 * front, 0.5, 0.2, 1.8, band); } } // Flügelspitzen, Doppelleitwerk
    if (side > 0.35) { box(-4.4 * side, 1.5 * side, 0.2, 1.9, band); box(-4.4 * side, 2.2 * side, 0.5, 0.35, body); box(5 * side, 0.7, -0.3, 0.8, C.ink); }
    if (flying) { const blade = [1.9, 1.2, 0.5, 1.2][Math.floor(time * 20) % 4]; g.globalAlpha = 0.6; if (side > 0.35) box(5.4 * side, 0.25, -blade, blade * 2, C.bone); else disc(g, x, y, 1.9 * k, '#b9c6bd'); g.globalAlpha = 1; }
    else box(5.4 * side, 0.25, -1.7, 3.6, WOOD);
  }
  // Von oben für die Karte
  function planeTop(g, x, y, heading, own) {
    const a = heading * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), at = (f, s) => [x + dx * f - dy * s, y + dy * f + dx * s];
    const strokes = [[[-7, 0], [7, 0]], [[2, -9], [2, 9]], [[-6, -3], [-6, 3]]];
    for (const [color, size] of [[C.paper, 5], [own ? C.sea2 : C.red, 2]]) for (const [p, q] of strokes) line(g, ...at(...p), ...at(...q), color, 0, size);
    disc(g, ...at(4, 0), 1, own ? C.lamp : C.bone);
  }

  // --- Von außen ------------------------------------------------------------
  const MODELS = {
    standard: { length: 80, model: submarine },
    small: { length: 55, model: (c) => ({ side: '#5e7a74', trim: '#b6c8b6', deck: 3.4, funnel: [], sub: true, rig: [[0.06, 9, 0.46, 3.5]], parts: [
      [0.02, 0.22, 3.4, 1.4, '#8ea79b'], [0.02, 0.18, 3.4, 5.6, c, 't'], [0.02, 0.18, 5.4, 1.2, '#f3e8cf', 't'], [0.01, 0.12, 9, 1.4, '#c3cfc6', 'r'], [0.05, 0.022, 9, 5, '#39484b', '', 'scope'], [0.06, 0.036, 13.4, 0.8, '#39484b', '', 'scope'], [-0.42, 0.05, 3.4, 1.8, '#39484b']] }) },
    cruiser: { length: 105, model: (c) => ({ side: '#56706c', trim: '#b6c8b6', deck: 5, funnel: [], sub: true, rig: [[0.07, 14, 0.47, 5], [-0.05, 14, -0.47, 5]], parts: [
      [0.01, 0.3, 5, 2, '#8ea79b'], [0.01, 0.22, 5, 6, c, 't'], [0.03, 0.14, 11, 3.4, shade(c, 0.12), 't'], [0.01, 0.22, 7.2, 1.6, '#f3e8cf', 't'], [-0.05, 0.1, 11, 1.5, '#c3cfc6', 'r'], [0.03, 0.12, 14.4, 1.4, '#c3cfc6', 'r'],
      [0.05, 0.014, 14, 6, '#39484b', '', 'scope'], [0.055, 0.024, 19.4, 0.9, '#39484b', '', 'scope'], [0.02, 0.012, 14, 4, '#5e7a74'], [0.23, 0.05, 5, 3, '#6f8180', 'g'], [-0.24, 0.05, 5, 3, '#6f8180', 'g'], [-0.43, 0.04, 5, 2.2, '#39484b']] }) },
    speedboat: { length: 45, model: (c) => ({ side: '#6f8180', trim: '#dfe6da', deck: 2.8, funnel: [], fast: true, rig: [[0, 11, 0.42, 4]], parts: [
      [0.0, 0.36, 2.8, 1.6, '#b6c4ba', 'h'], [0.02, 0.24, 4.4, 2.6, c, 'h'], [0.02, 0.28, 7, 0.5, '#39484b'], [0, 0.02, 7.5, 5, '#39484b'], [0, 0.08, 10.4, 0.4, '#39484b'], [0, 0.03, 12.4, 0.8, C.lamp],
      [0.27, 0.22, 2.8, 1, '#4d6863'], [-0.2, 0.22, 2.8, 1, '#4d6863'], [0.385, 0.03, 2.8, 1, C.red], [-0.38, 0.08, 2.8, 1.6, '#8a9b98', 'g'], [-0.38, 0.16, 2.8, 1.4, '#c3cfc6', 'r']] }) },
    corvette: { length: 85, model: (c) => KIT.build('escort', { length: 85, paint: { roof: c }, parts: KIT.FLEET.escort.parts.map((q) => (q[0] === 'stout' ? [...q.slice(0, 5), c] : q)) }) },
    trawler: { length: 60, model: (c) => ({ side: '#2f6a6c', trim: c, deck: 4, funnel: [-0.32], rust: true, rig: [[0.18, 17, 0.47, 6], [0.18, 17, -0.02, 13], [0.18, 6, -0.02, 13], [0.18, 17, -0.2, 11]], parts: [
      [-0.2, 0.26, 4, 3.2, '#d9cba6', 'h'], [-0.17, 0.18, 7.2, 3.4, '#f3e8cf', 'h'], [-0.17, 0.22, 10.6, 0.8, c], [-0.32, 0.06, 4, 6.5, c, 'f'], [-0.32, 0.06, 9.4, 1.4, '#2a2f30', 'f'], [0.18, 0.022, 4, 13.5, '#6b5236'],
      [0.05, 0.16, 4, 1.8, '#c08a3e', 'k'], [0.27, 0.1, 4, 1.4, '#a08a5b', 'k'], [0.37, 0.07, 5, 2, '#8a9b98', 'g'], [-0.42, 0.12, 4, 1.4, '#c3cfc6', 'r'], [-0.17, 0.012, 11.4, 4, '#4b4b4f']] }) },
  };
  const modelOf = (type) => MODELS[type] || MODELS.standard;
  const craft = (type, color) => modelOf(type).model(color);
  for (const [type, p] of Object.entries(PLANS)) if (!p.surface) {
    const m = craft(type, C.red), { w, k, mid } = modelFit(p, m, modelOf(type).length), [x, wide, up, h] = m.parts.find((q) => q[5] === 't');
    p.scope = Math.round(Math.max(...m.parts.map((q) => q[2] + q[3])) * k); // Oberkante des Sehrohrs über der Wasserlinie
    p.tower = [Math.round(mid - p.cx + (x - wide / 2) * w), Math.round(wide * w), Math.round((up + h) * k) + p.cy - p.r + 7 - p.water];
    p.spots = { tower: [p.tower[0], 7 - p.r - p.tower[2], p.tower[1], Math.round(h * k)] };
  }
  // Seitenansicht für Auswahllisten. x: Mitte, y: Wasserlinie, w: Breite in Pixeln
  function icon(g, type, color, x, y, w, time = 0) {
    const id = `icon/${type}/${color}`, length = modelOf(type).length;
    SHIPS[id] ||= craft(type, color);
    ship(g, id, length, x, y, w / length, 90, time);
  }
  Object.assign(ART, { PLANS, drawnTwice, SCOPE_OUT, BOAT: PLANS.standard, planOf, boat, snorkel, craft, icon, plane, planeTop, sailor, modelLength: (type) => modelOf(type).length });
})(globalThis);
