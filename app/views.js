// Die drei Stationen: Zentrale, Karte, Periskop. Jede zeichnet auf eine niedrig aufgelöste Fläche.
(function (root) {
  const { C, layer, rect, gradient, line } = ART;
  const RAD = Math.PI / 180;
  const cache = {};
  function cached(key, w, h, draw) {
    const id = `${w}x${h}`;
    if (!cache[key] || cache[key].id !== id) { const c = layer(w, h); draw(c.getContext('2d'), w, h); cache[key] = { id, c }; }
    return cache[key].c;
  }

  // --- Zentrale -------------------------------------------------------------
  function control(g, W, H, s, t) {
    const water = Math.round(H * 0.36), b = s.boat;
    g.drawImage(cached('control', W, H, (k) => {
      gradient(k, 0, water, C.sky);
      const sx = Math.round(W * 0.78);
      for (let y = -9; y <= 9; y++) { const h = Math.round(Math.sqrt(90 - y * y)); rect(k, sx - h, water - 10 + y, h * 2, 1, C.sun); }
      for (let x = 0; x < W; x++) {
        const h = 6 + 5 * Math.sin(x / 23) + 3 * Math.sin(x / 9 + 1);
        if (h > 5) rect(k, x, water - h + 3, 1, h, '#8c6480');
      }
      gradient(k, water, H - water, [C.sea1, C.sea2, C.sea3, C.sea4, C.sea4]);
      for (let i = 0; i < 4; i++) for (let y = 0; y < H * 0.35; y++) if ((y + i) % 2) rect(k, W * (0.15 + i * 0.25) - y * 0.5, water + y, 5 - y / 20, 1, i % 2 ? '#2a6064' : '#32696b');
    }), 0, 0);
    const drift = s.time * Math.abs(b.speed) * 0.7;
    const bed = SIM.clamp(SIM.depthAt(b.x, b.y), 4, 90);
    const deepest = H - water - 22, toY = (d) => water + (Math.min(d, 60) / 60) * deepest;
    const floorY = bed < 60 ? toY(bed) + 24 : H + 10;
    for (let x = 0; x < W; x++) {
      const h = 5 * Math.sin((x + drift) / 17) + 3 * Math.sin((x + drift) / 7);
      if (floorY + h < H) { rect(g, x, floorY + h, 1, H, '#0a1d22'); rect(g, x, floorY + h, 1, 1, '#3a5a4e'); }
    }
    for (let i = 0; i < 26; i++) {
      const x = ((i * 53 - drift * (1 + (i % 3) * 0.4)) % W + W) % W, y = water + 10 + ((i * 37) % Math.max(1, H - water - 12));
      rect(g, x, y, 1, 1, i % 4 ? '#3f7674' : '#7fae9f');
    }
    const top = b.depth < 4, bob = Math.sin(t * 1.3) * (top ? 1.5 : 0.6);
    const x0 = Math.round((W - ART.BOAT.w) / 2), y0 = Math.round(toY(b.depth) - ART.BOAT.water + bob);
    const moving = Math.abs(b.speed) > 0.2;
    ART.boat(g, x0, y0, t, moving, b.depth <= 13 ? 11 : 0, b.battery);
    if (!top && moving) for (let i = 0; i < 8; i++) {
      const k = (t * 0.6 + i / 8) % 1;
      g.globalAlpha = 1 - k; rect(g, x0 + 4 - k * 26, y0 + 31 - k * 9 + Math.sin(i * 5) * 4, 1 + (i % 2), 1 + (i % 2), C.foam);
    }
    g.globalAlpha = 1;
    for (let x = 0; x < W; x++) {
      const y = water + Math.round(Math.sin((x + drift + t * 6) / 11) * 1.4 + Math.sin(x / 5 - t) * 0.6);
      rect(g, x, y, 1, 1, C.foam); rect(g, x, y + 1, 1, 1, C.sea0);
      if (top && moving && x > x0 && x < x0 + 130 && (x + Math.floor(t * 9)) % 7 < 3) rect(g, x, y - 1, 1, 1, C.foam);
    }
  }

  // --- Hauptmenü: Abend vor dem Leuchtturm ----------------------------------
  function menu(g, W, H, t) {
    const water = Math.round(H * 0.42), towerX = Math.round(W * 0.8), isle = Math.min(W * 0.36, 90);
    const land = (x) => { const u = (x - towerX) / isle; return Math.abs(u) < 1 ? 20 * Math.pow(1 - u * u, 0.6) + 2 * Math.sin(x / 5) : 0; };
    g.drawImage(cached('menu', W, H, (k) => {
      gradient(k, 0, water, ['#1d2b45', '#33406a', '#5d5f86', '#a07692', '#e59d86']);
      for (let i = 0; i < 46; i++) rect(k, (i * 71) % W, (i * i * 13) % (water * 0.55), 1, 1, i % 3 ? '#a9b0c4' : C.sun);
      for (let x = 0; x < W; x++) { const h = 5 + 4 * Math.sin(x / 19 + 2) + 2 * Math.sin(x / 7); if (h > 4) rect(k, x, water - h + 3, 1, h, '#6a5a7e'); }
      gradient(k, water, H - water, [C.sea1, C.sea2, C.sea3, C.sea4, C.sea4]);
    }), 0, 0);
    const lampY = water - 66, sweep = Math.sin(t * 0.45);
    g.globalAlpha = 0.16;
    const reach = Math.round(W * Math.abs(sweep));
    for (let i = 5; i < reach; i++) {
      const far = i / Math.max(0.2, Math.abs(sweep)), w = 2 + far * 0.16;
      rect(g, towerX - Math.sign(sweep) * i, lampY - w / 2 + far * 0.12, 1, w, C.sun);
    }
    g.globalAlpha = 1;
    for (let x = Math.max(0, Math.round(towerX - isle)); x < W; x++) { const h = land(x); if (h > 0) { rect(g, x, water - h, 1, h + 1, '#2c3a34'); rect(g, x, water - h, 1, 2, '#56663f'); } }
    for (let y = 0; y < 44; y++) { const w = 7 + Math.floor(y / 11); rect(g, towerX - w / 2, water - 62 + y, w, 1, y % 22 < 11 ? C.bone : C.red); }
    rect(g, towerX - 6, water - 63, 12, 2, C.ink); rect(g, towerX - 3, lampY - 3, 6, 6, C.lamp); rect(g, towerX - 4, lampY - 5, 8, 2, C.redDark); rect(g, towerX - 1, lampY - 7, 2, 2, C.redDark);
    for (const [dx, c] of [[-26, C.red], [-42, C.boneDark]]) {
      const x = towerX + dx, y = water - land(x) + 2;
      rect(g, x, y - 8, 12, 8, c); for (let i = 0; i < 5; i++) rect(g, x - 1 + i, y - 9 - i, 14 - i * 2, 1, C.ink);
      rect(g, x + 2, y - 5, 2, 3, C.lamp); rect(g, x + 8, y - 5, 2, 3, C.lamp);
    }
    const x0 = Math.round((W - ART.BOAT.w) / 2 - W * 0.06), y0 = Math.round(water + 14 - ART.BOAT.water + Math.sin(t * 1.2) * 1.5);
    ART.boat(g, x0, y0, t, true, 8, 1);
    for (let x = 0; x < W; x++) {
      const y = water + 14 + Math.round(Math.sin((x + t * 7) / 11) * 1.4 + Math.sin(x / 5 - t) * 0.6);
      if (x > x0 && x < x0 + ART.BOAT.w) { rect(g, x, y, 1, 1, C.foam); if ((x + Math.floor(t * 8)) % 7 < 3) rect(g, x, y - 1, 1, 1, C.foam); }
      else if ((x + Math.floor(t * 4)) % 13 < 5) rect(g, x, y, 1, 1, C.sea0);
    }
    for (let i = 0; i < 14; i++) rect(g, ((i * 37 + t * (2 + (i % 3))) % (W + 10)) - 5, water + 3 + (i * 23) % Math.max(8, H - water - 6), 3 + (i % 4), 1, i % 3 ? '#2f6a6c' : '#a9876f');
  }

  // --- Seekarte -------------------------------------------------------------
  const CELL = 40, N = WORLD.size / CELL;
  const chart = () => cached('chart', N, N, (k) => {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = SIM.depthAt((i + 0.5) * CELL, (j + 0.5) * CELL);
      let c = d > 45 ? C.paper : d > 16 ? ((i + j) % 2 ? C.paper : C.paper1) : d > 0 ? C.paper1 : d > -7 ? C.coast : (i + j * 3) % 7 === 0 && d < -30 ? C.land1 : C.land;
      if (d > 0 && (i % 50 === 0 || j % 50 === 0)) c = C.paper2;
      rect(k, i, j, 1, 1, c);
    }
  });
  const map = { x: 5000, y: 5000, zoom: 1, follow: true };
  const mapScale = (W, H) => (Math.min(W, H) / WORLD.size) * [1, 2.2, 5][map.zoom];
  const project = (p, W, H) => { const k = mapScale(W, H); return { x: W / 2 + (p.x - map.x) * k, y: H / 2 + (p.y - map.y) * k }; };
  const unproject = (x, y, W, H) => { const k = mapScale(W, H); return { x: map.x + (x - W / 2) / k, y: map.y + (y - H / 2) / k }; };
  function centre(W, H) {
    const k = mapScale(W, H);
    for (const [axis, half] of [['x', W / 2 / k], ['y', H / 2 / k]]) map[axis] = half * 2 >= WORLD.size ? WORLD.size / 2 : SIM.clamp(map[axis], half, WORLD.size - half);
  }
  function marker(g, x, y, heading, color, size) {
    const dx = Math.sin(heading * RAD), dy = -Math.cos(heading * RAD);
    for (let i = -size; i <= size; i++) { const w = i > size / 2 ? 1 : 3; rect(g, x + dx * i - w / 2, y + dy * i - w / 2, w, w, color); }
  }
  function sea(g, W, H, s, t, label) {
    if (map.follow) { map.x = s.boat.x; map.y = s.boat.y; }
    centre(W, H);
    const k = mapScale(W, H), o = project({ x: 0, y: 0 }, W, H);
    rect(g, 0, 0, W, H, C.paper2);
    g.imageSmoothingEnabled = false;
    g.drawImage(chart(), Math.round(o.x), Math.round(o.y), Math.round(WORLD.size * k), Math.round(WORLD.size * k));
    for (const i of WORLD.islands) if (i.name !== WORLD.harbour.name) { const p = project(i, W, H); label(p.x, p.y, i.name, 'paper isle'); }
    const h = project(WORLD.harbour, W, H), hr = WORLD.harbour.r * k;
    for (let a = 0; a < 360; a += 12) rect(g, h.x + Math.cos(a * RAD) * hr, h.y + Math.sin(a * RAD) * hr, 1, 1, C.red);
    rect(g, h.x - 1, h.y - 3, 2, 7, C.red); rect(g, h.x - 3, h.y - 2, 6, 1, C.red); rect(g, h.x - 3, h.y + 2, 6, 1, C.red);
    label(h.x, h.y + Math.max(9, hr + 6), WORLD.harbour.name, 'paper');
    const buoys = (s.drill && SIM.drillOf(s).buoys) || [];
    buoys.forEach((q, i) => {
      const p = project(q, W, H), next = q.step === s.drill.step;
      if (next) for (let a = 0; a < 360; a += 20) rect(g, p.x + Math.cos(a * RAD) * 7, p.y + Math.sin(a * RAD) * 7, 1, 1, C.red);
      rect(g, p.x - 2, p.y - 2, 5, 5, q.step < s.drill.step ? C.paper2 : C.red); rect(g, p.x - 1, p.y - 1, 3, 1, C.bone);
      label(p.x, p.y + 13, I18N.T('buoy', { n: i + 1 }), next ? 'paper mark' : 'paper');
    });
    if (s.zone) {
      const z = project(s.zone, W, H), r = s.zone.r * k;
      for (let a = 0; a < 360; a += 2) rect(g, z.x + Math.cos(a * RAD) * r, z.y + Math.sin(a * RAD) * r, 1, 1, C.red);
    }
    const b = project(s.boat, W, H);
    if (s.waypoint) {
      const w = project(s.waypoint, W, H);
      line(g, b.x, b.y, w.x, w.y, C.red, 3);
      for (let i = -3; i <= 3; i++) { rect(g, w.x + i, w.y + i, 1, 1, C.red); rect(g, w.x + i, w.y - i, 1, 1, C.red); }
    }
    for (const q of s.torpedoes) { const p = project(q, W, H); marker(g, p.x, p.y, q.heading, C.redLight, 2); }
    for (const ship of s.ships) {
      const c = s.contacts[ship.id];
      if (ship.sunkAt !== undefined) {
        const p = project(ship, W, H);
        for (let i = -2; i <= 2; i++) { rect(g, p.x + i, p.y + i, 1, 1, C.ink); rect(g, p.x + i, p.y - i, 1, 1, C.ink); }
        continue;
      }
      if (!c) continue;
      if (c.heard) {
        const a = SIM.bearing(s.boat, ship) * RAD;
        line(g, b.x, b.y, b.x + Math.sin(a) * W * 2, b.y - Math.cos(a) * W * 2, ship.id === WORLD.escort.id ? C.red : C.sea1, 2);
      }
      const age = s.time - c.time;
      if (c.echo) {
        // Sonar-Echo: nur ein Kreis, irgendwo darin war das Boot
        if (age > ARENA.RULES.sonar.fresh) continue;
        const p = project(c, W, H), r = Math.max(4, ARENA.RULES.sonar.error * k);
        g.globalAlpha = 1 - (age / ARENA.RULES.sonar.fresh) * 0.7;
        for (let a = 0; a < 360; a += 15) rect(g, p.x + Math.cos(a * RAD) * r, p.y + Math.sin(a * RAD) * r, 2, 2, C.red);
        rect(g, p.x - 1, p.y - 1, 2, 2, C.red); g.globalAlpha = 1;
        continue;
      }
      if (age < 900 && (c.seen || Math.floor(t * 2) % 2 || age > 60)) {
        const p = project(c, W, H);
        g.globalAlpha = c.seen ? 1 : 0.5;
        marker(g, p.x, p.y, c.heading, ship.id === WORLD.escort.id ? C.red : C.sea2, map.zoom + 2);
        g.globalAlpha = 1;
        if (map.zoom === 2) label(p.x, p.y - 9, I18N.pickText(SIM.defs[ship.id].short), 'paper' + (ship.id === WORLD.escort.id ? ' mark' : ''));
      }
    }
    const ping = s.arcade && s.arcade.ping, since = ping ? s.time - ping.t : 99;
    if (since < 8) {
      const o = project(ping, W, H), r = (since / 8) * ARENA.RULES.sonar.range * k;
      g.globalAlpha = 1 - since / 8;
      for (let a = 0; a < 360; a += 3) rect(g, o.x + Math.cos(a * RAD) * r, o.y + Math.sin(a * RAD) * r, 1, 1, C.sea2);
      g.globalAlpha = 1;
    }
    const a = s.boat.heading * RAD;
    line(g, b.x, b.y, b.x + Math.sin(a) * 16, b.y - Math.cos(a) * 16, C.ink, 1);
    marker(g, b.x, b.y, s.boat.heading, C.ink, 4); rect(g, b.x - 1, b.y - 1, 2, 2, C.lamp);
  }

  // --- Periskop und Brücke ---------------------------------------------------
  const scope = { bearing: 0, zoom: 1 };
  const focal = (W) => (W / 2 / Math.tan(21 * RAD)) * scope.zoom;
  function look(g, W, H, s, t, label) {
    const b = s.boat, surfaced = SIM.isSurfaced(s);
    if (!SIM.canLook(s)) {
      gradientDeep(g, W, H);
      for (let i = 0; i < 30; i++) rect(g, (i * 47 + t * 3) % W, (i * 31 + t * (2 + (i % 3))) % H, 1, 1, '#3f7674');
      label(W / 2, H / 2, I18N.T('tooDeep'), '');
      return;
    }
    const f = focal(W), horizon = Math.round(H / 2 + Math.sin(t * 0.9) * (surfaced ? 2.5 : 1));
    const toX = (brg) => W / 2 + Math.tan(SIM.clamp(SIM.angleDiff(brg, scope.bearing), -80, 80) * RAD) * f;
    const inFront = (brg, margin = 0) => Math.abs(SIM.angleDiff(brg, scope.bearing)) < 40 + margin;
    g.drawImage(cached('sky', W, H, (k) => { rect(k, 0, 0, W, H, C.sky[0]); gradient(k, 0, Math.round(H / 2) + 4, C.sky); }), 0, horizon - Math.round(H / 2));
    if (inFront(70)) {
      const x = toX(70), r = 8 * scope.zoom;
      for (let y = -r; y <= 0; y++) { const h = Math.sqrt(r * r - y * y); rect(g, x - h, horizon + y - 2, h * 2, 1, C.sun); }
      rect(g, x - r, horizon - 2, r * 2, 2, C.sun);
    }
    for (let i = 0; i < 18; i++) {
      const brg = i * 20 + Math.sin(i * 9) * 8;
      if (!inFront(brg)) continue;
      const x = toX(brg), y = horizon - H * (0.14 + 0.2 * Math.abs(Math.sin(i * 4))), w = (14 + (i % 4) * 6) * Math.sqrt(scope.zoom);
      rect(g, x - w / 2, y, w, 2, '#d8a29a'); rect(g, x - w * 0.3, y - 2, w * 0.5, 2, '#efbfa3'); rect(g, x - w * 0.2, y + 2, w * 0.6, 1, '#a87c90');
    }
    g.drawImage(cached('sea', W, H, (k) => gradient(k, 0, Math.ceil(H / 2) + 4, ['#c98f82', C.sea0, C.sea1, C.sea2, C.sea3])), 0, horizon);
    for (let row = 1; row < 16; row++) {
      const y = horizon + Math.round((row * row * H) / 520) + 1;
      if (y >= H) break;
      const gap = 9 + row * 5, shift = -scope.bearing * RAD * f + Math.sin(t * 0.7 + row) * row * 0.7 + row * 31;
      for (let x = ((shift % gap) + gap) % gap - gap; x < W; x += gap) rect(g, x, y, 1 + row * 0.7, 1, row % 3 ? '#5d9790' : '#9cc2ae');
    }

    const things = WORLD.islands.map((i) => ({ isle: i, d: Math.hypot(i.x - b.x, i.y - b.y) - i.r }))
      .concat(s.ships.map((x) => ({ ship: x, d: SIM.dist(x, b) })))
      .concat(((s.drill && SIM.drillOf(s).buoys) || []).map((x) => ({ buoy: x, d: SIM.dist(x, b) }))).sort((p, q) => q.d - p.d);
    const range = surfaced ? SIM.RANGE.bridge : SIM.RANGE.scope;
    for (const th of things) {
      if (th.isle) {
        const i = th.isle, full = Math.hypot(i.x - b.x, i.y - b.y), brg = SIM.bearing(b, i);
        const half = Math.asin(Math.min(0.98, i.r / full)) / RAD;
        if (!inFront(brg, half) || th.d > 8000) continue;
        const near = Math.max(60, th.d), tall = (i.r * 0.13 / near) * f;
        const color = th.d > 4500 ? '#a57a86' : th.d > 2200 ? '#6b6a70' : '#4c5a3c', edge = th.d > 4500 ? '#b98291' : th.d > 2200 ? '#83797a' : '#75803f';
        for (let x = Math.max(0, Math.floor(toX(brg - half))); x < Math.min(W, toX(brg + half)); x++) {
          const at = scope.bearing + Math.atan((x - W / 2) / f) / RAD, u = SIM.angleDiff(at, brg) / half;
          if (Math.abs(u) >= 1) continue;
          const h = tall * Math.pow(1 - u * u, 0.7) * (0.75 + 0.2 * Math.sin(u * 6 + i.seed) + 0.07 * Math.sin(u * 23 + i.seed * 3));
          rect(g, x, horizon - h + 1, 1, h + 1, color); rect(g, x, horizon - h + 1, 1, Math.max(1, h * 0.18), edge);
        }
      } else if (th.buoy) {
        const brg = SIM.bearing(b, th.buoy), k = f / Math.max(40, th.d), x = toX(brg), y = horizon + 1 + (5 / Math.max(40, th.d)) * f;
        if (!inFront(brg)) continue;
        rect(g, x - 2 * k, y - 3 * k, 4 * k, 3 * k, C.red); rect(g, x - 1.2 * k, y - 7 * k, 2.4 * k, 4 * k, C.bone); rect(g, x - 0.8 * k, y - 9 * k, 1.6 * k, 2 * k, C.lamp);
      } else if (th.d < range) {
        const x = th.ship, d = SIM.defs[x.id], brg = SIM.bearing(b, x);
        if (!inFront(brg, 10)) continue;
        const k = f / Math.max(60, th.d), base = horizon + 1 + (5 / th.d) * f, age = x.sunkAt === undefined ? 0 : s.time - x.sunkAt;
        if (age > SIM.SINK_SECONDS) continue;
        g.save(); g.beginPath(); g.rect(0, 0, W, Math.round(base)); g.clip();
        ART.ship(g, x.low && x.sunkAt === undefined ? 'mast' : d.kind, x.low && x.sunkAt === undefined ? 7 : d.length, toX(brg), base + (age / SIM.SINK_SECONDS) * 42 * k, k, SIM.angleDiff(x.heading, brg), t + d.length);
        g.restore();
        if (age) ART.sinking(g, toX(brg), base, k, age);
      }
    }

    for (const q of s.torpedoes) {
      // Blasenspur vom Torpedo zurück zum Boot
      for (let i = 0; i < 40; i++) {
        const back = i * 9 + (t * 14) % 9;
        if (back > q.run - 12) break;
        const p = { x: q.x - Math.sin(q.heading * RAD) * back, y: q.y + Math.cos(q.heading * RAD) * back }, d = Math.max(12, SIM.dist(p, b)), brg = SIM.bearing(b, p);
        if (inFront(brg)) rect(g, toX(brg) + Math.sin(i * 4) * (60 / d), horizon + 1 + (5 / d) * f, SIM.clamp(110 / d, 1, 4), 1, i < 3 ? C.bone : C.foam);
      }
    }
    // Vorhaltemarke für erfasste Schiffe
    if (SIM.canShoot(s)) for (const x of s.ships) {
      if (x.sunkAt !== undefined || !(s.recorded[x.id] >= 1) || SIM.dist(x, b) > range) continue;
      const lead = SIM.leadBearing(b, x);
      if (lead === null || !inFront(lead)) continue;
      const mx = Math.round(toX(lead));
      for (let i = 0; i < 6; i++) rect(g, mx - i, horizon - 22 - i, i * 2 + 1, 1, C.lamp);
      rect(g, mx, horizon - 20, 1, 18, C.lamp);
    }

    if (surfaced) {
      const y = H - 20 + Math.round(Math.sin(t * 0.9) * 2);
      rect(g, 0, y, W, 2, C.bone); rect(g, 0, y + 9, W, 1, C.boneDark);
      for (let x = 8; x < W; x += 26) rect(g, x, y, 2, 20, C.boneDark);
      rect(g, 0, y + 14, W, 10, C.hullDark); rect(g, 0, y + 14, W, 1, C.hullLight);
    } else {
      g.drawImage(cached('mask', W, H, (k) => {
        const r = Math.min(W, H) / 2 - 3, ry = Math.min(H / 2 - 3, r * 1.25), rx = Math.min(W / 2 - 3, r * 1.25);
        rect(k, 0, 0, W, H, C.ink);
        for (let y = 0; y < H; y++) { const v = (y - H / 2) / ry; if (Math.abs(v) < 1) { const h = Math.sqrt(1 - v * v) * rx; k.fillStyle = C.redDark; k.fillRect(Math.round(W / 2 - h - 2), y, Math.round(h * 2 + 4), 1); k.clearRect(Math.round(W / 2 - h), y, Math.round(h * 2), 1); } }
      }), 0, 0);
    }
    const mx = Math.round(W / 2), my = Math.round(H / 2), aim = s.aim, ok = aim && aim.close;
    const ink = ok ? C.lamp : C.ink;
    rect(g, mx - 44, my, 26, 1, ink); rect(g, mx + 19, my, 26, 1, ink); rect(g, mx, my - 30, 1, 22, ink); rect(g, mx, my + 9, 1, 22, ink);
    for (let i = 1; i < 5; i++) { rect(g, mx - 18 - i * 6, my - 2, 1, 5, ink); rect(g, mx + 18 + i * 6, my - 2, 1, 5, ink); }
    if (aim) {
      const have = s.recorded[aim.id] || 0;
      rect(g, mx - 21, my + 34, 42, 5, C.ink); rect(g, mx - 20, my + 35, 40 * have || 0.1, 3, C.lamp);
    }
    // Peilskala: Dreieck zeigt den eigenen Bug
    for (let a = 0; a < 360; a += 5) if (inFront(a)) { const x = toX(a); rect(g, x, H - (a % 45 ? 5 : 9), 1, a % 45 ? 5 : 9, C.bone); }
    if (inFront(b.heading)) { const x = toX(b.heading); for (let i = 0; i < 5; i++) rect(g, x - i, H - 14 + i - 1, i * 2 + 1, 1, C.redLight); }
  }
  function gradientDeep(g, W, H) { g.drawImage(cached('deep', W, H, (k) => gradient(k, 0, H, [C.sea2, C.sea3, C.sea4, C.sea4])), 0, 0); }

  function dial(g, s) {
    const c = 31, b = s.boat;
    g.clearRect(0, 0, 62, 62);
    for (let y = -30; y <= 30; y++) { const h = Math.sqrt(930 - y * y); rect(g, c - h, c + y, h * 2, 1, C.redDark); }
    for (let y = -27; y <= 27; y++) { const h = Math.sqrt(750 - y * y); rect(g, c - h, c + y, h * 2, 1, C.bone); }
    for (let a = 0; a < 360; a += 15) { const r = a % 90 ? 24 : 22; line(g, c + Math.sin(a * RAD) * r, c - Math.cos(a * RAD) * r, c + Math.sin(a * RAD) * 25, c - Math.cos(a * RAD) * 25, a % 45 ? C.boneDark : C.ink); }
    line(g, c - 2, 17, c - 2, 12, C.ink); line(g, c + 2, 17, c + 2, 12, C.ink); line(g, c - 2, 12, c + 2, 17, C.ink);
    const o = b.targetHeading * RAD;
    line(g, c, c, c + Math.sin(o) * 23, c - Math.cos(o) * 23, C.redLight, 2);
    rect(g, c + Math.sin(o) * 23 - 2, c - Math.cos(o) * 23 - 2, 5, 5, C.red);
    marker(g, c, c, b.heading, C.ink, 13); rect(g, c - 2, c - 2, 4, 4, C.lamp);
  }
  root.VIEWS = { menu, control, sea, look, dial, map, scope, unproject, mapScale, focal };
})(globalThis);
