// Maschinenraum: oben vier Anzeigen, in der Mitte Diesel, Kupplung und E-Maschine, unten die Bedienung.
// Ohne Eingriff fährt die Besatzung wie immer. Wer selbst Hand anlegt, holt mehr Fahrt, Ladung oder Stille heraus und muss auf die Hitze achten.
// Die Fahrt gibt man außerhalb der schnellen Arcade-Runde nur hier, am Maschinentelegrafen.
// Alle Regeln stehen in sim.js unter „Maschinenraum“, hier sind nur Bild und Finger. Alles mit Endung px in Bildpunkten.
(function (root) {
  const RAD = Math.PI / 180;
  const { C, BAYER, rect, disc, line, text, shade, hash } = ART;
  const { clamp } = SIM, { lamplight, plate, kept, cageLamp, notice, extinguisher, wrenches } = RADIO.kit;
  const WALL = '#5a4640', STEEL = '#8d9a94', IRON = '#3f4d4b', GREEN = '#4c6354', BRASS = '#c08a3e', COPPER = '#a85f38', DARK = '#1b2426';
  const [TRIM0, TRIM1] = SIM.MACHINE.trim;
  // Wechselt nur das Bild: laufende Phasen, träge Zeiger, Reihenfolge der Lecks und Sicherungen
  const fresh = () => ({ t: 0, diesel: 0, shaft: 0, spin: 0, turn: 0, needles: [0, 0, 0, 0], order: { engine: [1, 3, 0, 2], battery: [2, 0, 3, 1] } });
  let look = fresh(), owner = null, grab = null, sounds = [];
  function follow(s) { if (owner !== s) { owner = s; grab = null; look = fresh(); sounds = []; } }

  // --- Was die Anzeigen sagen ---
  const noise = (s) => (SIM.isSurfaced(s) ? (SIM.onDiesel(s) ? 0.45 : 0.15) + Math.abs(s.boat.speed) * 0.04 : SIM.noticeRange(s, 'escort') / 800);
  const amps = (s) => { const c = SIM.current(s) / (s.power || 1); return c > 0 ? (s.boat.battery >= 1 ? 0 : c / 0.00375) : Math.max(-1, -Math.sqrt(-c / 0.0009)); };
  // Vier Zeiger, 0 bis 1: Drehzahl, Wärme, Strom (0,5 = nichts), Lärm
  const gauges = (s) => [SIM.revs(s) / 1.25, s.machine.heat / SIM.MACHINE.max, 0.5 + amps(s) / 2, noise(s)].map((v) => clamp(v, 0, 1));
  const broken = (s, k) => Math.min(4, Math.ceil((s.damage?.[k] || 0) * 4 - 1e-6));
  const trouble = (s) => !!s.machine && (s.machine.heat >= SIM.MACHINE.hot || broken(s, 'engine') + broken(s, 'battery') > 0);
  // Meldung des Maschinisten, das Dringendste zuerst
  function report(s) {
    const { T } = I18N, b = s.boat, c = SIM.current(s), minutes = (v) => Math.max(1, Math.round(v / 60));
    if (s.machine.heat >= SIM.MACHINE.hot) return T('engHot');
    if (broken(s, 'engine')) return T('engLeak');
    if (broken(s, 'battery')) return T('engFuse');
    if (c > 0) return b.battery >= 1 ? T('engFull') : T(SIM.isSurfaced(s) ? 'engCharge' : 'engSnorkel', { n: minutes((1 - b.battery) / c) });
    if (SIM.onDiesel(s)) return T('engDrive');
    return b.battery <= 0 ? T('engEmpty') : T('engElectric', { n: minutes(b.battery / -c) });
  }

  // --- Aufteilung ---
  // Hochkant alles übereinander, quer steht die Bedienung rechts unter dem Menüknopf
  const unit = () => root.SCREEN?.unit || 1; // am Desktop sind die Bildpunkte feiner
  function layout(W, H) {
    const wide = W > H * 1.4, top = H > 400 ? 66 : 36;
    const left = wide ? Math.round(W * 0.5) : W, desk = wide ? { x: left, y: 54, w: W - left, h: H - 54 } : { x: 0, h: clamp(Math.round(H * 0.38), 112, 180), w: W };
    if (!wide) desk.y = H - desk.h;
    const low = wide ? H : desk.y, dials = { x: 0, y: top, w: wide || H > 400 ? left : W - 66, /* neben dem Menüknopf */ h: clamp(Math.round(H * 0.2), 50, 88 * unit()) };
    const hall = { x: 0, y: dials.y + dials.h, w: left, h: low - dials.y - dials.h };
    // Bedienung: links der Telegraf, daneben zwei Räder und darunter zwei Hebel
    const tw = Math.round(desk.w * 0.36), cw = (desk.w - tw - 6) / 2, ch = Math.round((desk.h - 6) * 0.56), lh = desk.h - 6 - ch;
    const cell = (i, y, h) => ({ x: desk.x + tw + i * cw, y: desk.y + y, w: cw, h });
    const round = (q) => ({ ...q, cx: Math.round(q.x + q.w / 2), cy: Math.round(q.y + (q.h - 14) / 2 + 2), r: Math.floor(Math.min(q.w / 2 - 9, (q.h - 14) / 2 - 5)) });
    const tele = { x: desk.x + 4, y: desk.y + 3, w: tw - 4, h: desk.h - 6 };
    Object.assign(tele, { cx: Math.round(tele.x + tele.w / 2), r: Math.floor(Math.min(tele.w / 2 - 6, (tele.h - 22) / 2)) }); tele.cy = Math.round(tele.y + (tele.h - 16) / 2 + 2);
    return { wide, dials, hall, desk, tele, trim: round(cell(0, 3, ch)), pump: round(cell(1, 3, ch)), drive: slot(cell(0, 3 + ch, lh)), mix: slot(cell(1, 3 + ch, lh)), ...machines(hall) };
  }
  const slot = (q) => ({ ...q, x0: Math.round(q.x + 16), x1: Math.round(q.x + q.w - 14), cy: Math.round(q.y + (q.h - 14) / 2 + 4) });
  // Wo Diesel, Kupplung, E-Maschine und Schalttafel im Raum stehen
  function machines(h) {
    const floor = h.y + h.h - 8, shaft = floor - Math.round(clamp(h.h * 0.17, 10, 28)), tall = Math.round(clamp(h.h * 0.78, 44, 150 * unit()));
    const diesel = { x: h.x + 8, w: Math.round(h.w * 0.58), y: floor - tall, h: tall };
    const motor = { x: Math.round(h.x + h.w * 0.71), w: Math.round(h.w * 0.25), h: Math.round(tall * 0.48) }; motor.y = floor - motor.h;
    const by = diesel.y - 2, board = { x: motor.x - 4, y: by, w: motor.w + 8, h: Math.max(20, motor.y - by - 6) };
    const pipe = Math.round(diesel.y + diesel.h * 0.5), valves = [0, 1, 2, 3].map((i) => ({ x: Math.round(diesel.x + diesel.w * (0.14 + i * 0.24)), y: pipe }));
    const fuses = [0, 1, 2, 3].map((i) => ({ x: Math.round(board.x + board.w * (0.17 + i * 0.22)), y: Math.round(board.y + board.h * 0.5) }));
    return { floor, shaft, diesel, motor, board, pipe, valves, fuses, clutch: Math.round((diesel.x + diesel.w + motor.x) / 2) };
  }

  // --- Finger ---
  const inside = (q, p, m = 0) => p.x >= q.x - m && p.x < q.x + q.w + m && p.y >= q.y - m && p.y < q.y + q.h + m;
  const active = (s, k) => look.order[k].slice(0, broken(s, k));
  function nearest(s, k, spots, p, reach) {
    const list = active(s, k).map((i) => ({ i, d: Math.hypot(spots[i].x - p.x, spots[i].y - p.y) })).sort((a, b) => a.d - b.d);
    return list.length && list[0].d <= reach ? list[0].i : null;
  }
  // Was der Spieler anfasst, soll auch als Nächstes heil werden: ans Ende der offenen Stellen
  function choose(s, k, i) { const o = look.order[k], n = broken(s, k), at = o.indexOf(i); if (at < n) { o.splice(at, 1); o.splice(n - 1, 0, i); } }
  const angle = (c, p) => Math.atan2(p.x - c.x, c.y - p.y) / RAD;
  const part = (q, p) => ['tele', 'trim', 'pump', 'drive', 'mix'].find((k) => inside(q[k], p));
  const FIXED = { engine: 'evFixed_engine', battery: 'evFixed_battery' };
  // Ein Stück Arbeit. Liefert die Meldung, falls es etwas zu melden gibt
  function work(s, k, n) {
    if (k === 'engine' && s.machine.heat > SIM.MACHINE.melt) return 'engTooHot';
    const before = Math.ceil(s.damage[k] * 12 - 1e-6), done = SIM.handRepair(s, k, n);
    if (s.arcade) ARCADE.mend(k, n);
    if (done || Math.ceil(s.damage[k] * 12 - 1e-6) < before) sounds.push(k === 'engine' ? 'wrench' : 'fuse');
    return done ? FIXED[k] : null;
  }
  // Rasten der Räder und des Hebels: Weite, unterer und oberer Anschlag. Die Normalstellung ist immer eine Raste
  const NOTCH = { trim: [0.025, TRIM0, TRIM1], pump: [0.05, 0, 1], mix: [0.1, 0, 1] };
  function setWheel(s, k, v) {
    const old = s.machine[k];
    SIM.setMachine(s, { [k]: DETENT.near(v, ...NOTCH[k]) });
    if (s.machine[k] !== old) { DETENT.hit(); sounds.push('ratchet'); }
  }
  function setLever(s, k, q, p) {
    const v = clamp((p.x - q.x0) / (q.x1 - q.x0), 0, 1);
    if (k === 'mix') return setWheel(s, 'mix', DETENT.step(s.machine.mix, v, ...NOTCH.mix)), null;
    const want = v < 0.5 ? 'diesel' : 'electric';
    if (want === s.machine.drive) return null;
    if (SIM.setMachine(s, { drive: want })) { DETENT.hit(); return null; }
    return SIM.canLook(s) ? 'engEmpty' : 'engDeep';
  }
  // Zeigerstellung am Telegrafen: Zurück, Stopp, 1, 2, 3
  const STEP = 42, order = (s, q, p) => DETENT.step(s.boat.throttle, angle({ x: q.cx, y: q.cy }, p) / STEP + 2, 1, 0, 4);
  function down(s, p, W, H) {
    follow(s); grab = null;
    const q = layout(W, H), i = nearest(s, 'engine', q.valves, p, 24), k = part(q, p);
    if (i !== null && !k) { choose(s, 'engine', i); grab = { k: 'valve', c: q.valves[i], a: angle(q.valves[i], p) }; }
    else if (k) grab = { k, v: s.machine[k], a: q[k].r ? angle({ x: q[k].cx, y: q[k].cy }, p) : 0 };
    return !!grab;
  }
  // Ziehen. Liefert den Schlüssel einer Meldung oder null
  function move(s, p, W, H) {
    if (!grab) return null;
    const q = layout(W, H), { k } = grab;
    let note = null;
    if (k === 'tele') s.boat.throttle = order(s, q.tele, p);
    else if (k === 'drive' || k === 'mix') note = setLever(s, k, q[k], p);
    else {
      const c = k === 'valve' ? grab.c : { x: q[k].cx, y: q[k].cy };
      if (Math.hypot(p.x - c.x, p.y - c.y) < 4) return null;
      const a = angle(c, p), d = SIM.angleDiff(a, grab.a); grab.a = a;
      if (k === 'valve') { const by = DETENT.ratchet(grab, d); if (!by) return null; look.turn += by; if (broken(s, 'engine')) note = work(s, 'engine', Math.abs(by) / 360); }
      else { grab.v = clamp(grab.v + d / 400 * (k === 'trim' ? TRIM1 - TRIM0 : 1), k === 'trim' ? TRIM0 : 0, k === 'trim' ? TRIM1 : 1); setWheel(s, k, DETENT.step(s.machine[k], grab.v, ...NOTCH[k])); }
    }
    if (note === grab.said) return null; // nicht bei jeder Bewegung dasselbe sagen
    if (note) grab.said = note;
    return note;
  }
  function up() { grab = null; }
  // Tippen: Rad links oder rechts der Mitte dreht ein Stück, ein Leck eine Viertelumdrehung, eine Sicherung ein Handgriff
  function tap(s, p, W, H) {
    follow(s);
    const q = layout(W, H), k = part(q, p);
    if (k === 'tele') { if (Math.abs(angle({ x: q.tele.cx, y: q.tele.cy }, p)) < STEP * 2.8) s.boat.throttle = DETENT.near(angle({ x: q.tele.cx, y: q.tele.cy }, p) / STEP + 2, 1, 0, 4); return null; } // die untere Hälfte ist leer
    if (k === 'trim' || k === 'pump') { nudge(s, k, p.x < q[k].cx ? -1 : 1); return null; }
    if (k) return setLever(s, k, q[k], p);
    const leak = nearest(s, 'engine', q.valves, p, 24);
    if (leak !== null) { choose(s, 'engine', leak); look.turn += 90; return work(s, 'engine', 0.25); }
    const fuse = inside(q.board, p, 8) ? nearest(s, 'battery', q.fuses, p, 99) : null;
    if (fuse !== null) { choose(s, 'battery', fuse); return work(s, 'battery', 1); }
    return null;
  }
  // Fahrtstufe hoch oder runter, für die Pfeiltasten
  const ring = (s, n) => { s.boat.throttle = clamp(s.boat.throttle + n, 0, 4); };
  const nudge = (s, k, n) => setWheel(s, k, s.machine[k] + n * (k === 'trim' ? 0.05 : 0.1));
  // Alles wieder so, wie die Besatzung es fährt. false = der Diesel bekommt gerade keine Luft
  function relax(s) { const { drive, ...rest } = SIM.CREW; SIM.setMachine(s, rest); return s.machine.drive === drive || SIM.setMachine(s, { drive }); }
  // Handgriffe seit dem letzten Aufruf, für den Ton
  const heard = () => sounds.splice(0);

  // --- Zeichnen: feste Teile ---
  function wall(g, W, H, q) {
    const deep = shade(WALL, -0.42), warm = shade(WALL, 0.2);
    rect(g, 0, 0, W, H, WALL);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Math.hypot((x - q.hall.w * 0.5) / (W * 0.62), (y - q.hall.y - q.hall.h * 0.3) / (H * 0.42)), b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
      if (v < 0.5 - b * 0.4) rect(g, x, y, 1, 1, warm); else if (v > 0.6 + b * 0.5) rect(g, x, y, 1, 1, deep);
    }
    for (let x = 20; x < W; x += 68) { rect(g, x, 0, 6, H, shade(WALL, -0.25)); rect(g, x, 0, 1, H, shade(WALL, 0.22)); rect(g, x + 6, 0, 1, H, '#2a1f22'); for (let y = 8; y < H; y += 16) rect(g, x + 2, y, 2, 2, shade(WALL, 0.3)); }
    for (const [y, c, h] of [[2, COPPER, 6], [12, STEEL, 4], [20, '#6d4038', 8], [32, GREEN, 4]]) tube(g, 0, y, W, h, c, 68);
  }
  function tube(g, x, y, w, h, c, every = 0) {
    rect(g, x, y, w, h, c); rect(g, x, y + 1, w, 1, shade(c, 0.4)); rect(g, x, y + h - 2, w, 2, shade(c, -0.45));
    if (every) for (let i = 40; i < w; i += every) { rect(g, x + i, y - 1, 5, h + 2, DARK); rect(g, x + i, y - 1, 1, h + 2, STEEL); }
  }
  // Rundinstrument, Skala von -130° bis 130°. zones: [von, bis, Farbe]
  const SWEEP = 130;
  function face(g, x, y, r, zones, zero) {
    disc(g, x + 2, y + 3, r + 2, '#1d1719'); disc(g, x, y, r + 2, DARK); disc(g, x, y, r + 1, '#7d5324'); disc(g, x, y, r, BRASS); disc(g, x - 1, y - 1, r - 1, '#e3b562'); disc(g, x, y, r - 2, '#5f4020'); disc(g, x, y, r - 3, C.boneDark); disc(g, x + 1, y + 1, r - 4, C.bone);
    const at = (a, d) => [x + Math.sin(a * RAD) * d, y - Math.cos(a * RAD) * d], w = r > 24 ? 3 : 2;
    for (const [a, b, c] of zones) for (let k = a; k <= b; k += 0.006) rect(g, ...at((k * 2 - 1) * SWEEP, r - 5 - w), w, w, c);
    for (let n = 0; n <= 10; n++) line(g, ...at((n / 5 - 1) * SWEEP, r - 5), ...at((n / 5 - 1) * SWEEP, r - (n % 5 ? 8 : 11)), C.ink);
    if (zero) { rect(g, x + r * 0.42, y + r * 0.42, 5, 1, C.ink); rect(g, x + r * 0.42 + 2, y + r * 0.42 - 2, 1, 5, C.ink); rect(g, x - r * 0.42 - 4, y + r * 0.42, 5, 1, C.red); }
  }
  function needle(g, x, y, r, v, color = C.ink) {
    const a = (v * 2 - 1) * SWEEP * RAD, dx = Math.sin(a), dy = -Math.cos(a);
    line(g, x - dx * r * 0.2 + 1, y - dy * r * 0.2 + 2, x + dx * (r - 9) + 1, y + dy * (r - 9) + 2, '#b9ab88'); line(g, x - dx * r * 0.2, y - dy * r * 0.2, x + dx * (r - 9), y + dy * (r - 9), color, 0, r > 24 ? 2 : 1);
    disc(g, x, y, r > 24 ? 4 : 3, DARK); disc(g, x, y, r > 24 ? 2 : 1, BRASS);
  }
  const ZONES = () => {
    const { hot, max } = SIM.MACHINE, ok = '#5f9a5f', bad = C.redLight, sun = '#e0a83e';
    return [[[0.24, 0.8, ok], [0.8, 0.97, bad]], [[0.2, (hot - 0.12) / max, ok], [(hot - 0.12) / max, hot / max, sun], [hot / max, 1, bad]], [[0.02, 0.46, bad], [0.54, 0.98, ok]], [[0, 0.35, ok], [0.35, 0.65, sun], [0.65, 1, bad]]];
  };
  const dial = (q, i) => { const w = q.dials.w / 4, r = Math.floor(Math.min(w / 2 - 5, (q.dials.h - 14) / 2)); return { x: Math.round(q.dials.x + w * (i + 0.5)), y: q.dials.y + r + 3, r }; };

  function block(g, x, y, w, h, c) {
    rect(g, x, y, w, h, DARK); rect(g, x + 1, y + 1, w - 2, h - 2, c); rect(g, x + 1, y + 1, w - 2, 2, shade(c, 0.35)); rect(g, x + 1, y + 1, 1, h - 2, shade(c, 0.2)); rect(g, x + w - 3, y + 1, 2, h - 2, shade(c, -0.3)); rect(g, x + 1, y + h - 4, w - 2, 3, shade(c, -0.4));
  }
  const CYLINDERS = 6;
  // Maße des Diesels: Kopf mit Kipphebeln oben, Kühlrohr mit Ventilen in der Mitte, Kurbelgehäuse mit Schaulöchern unten
  function dieselParts(d) { const head = Math.round(d.y + d.h * 0.2), crank = Math.round(d.y + d.h * 0.6), step = d.w / CYLINDERS; return { head, crank, step, cx: (i) => Math.round(d.x + step * (i + 0.5)), hole: Math.max(4, Math.round(Math.min(step * 0.34, d.h * 0.13))) }; }
  function engines(g, q) {
    const { diesel: d, motor: m, floor, hall, shaft, board } = q, p = dieselParts(d);
    // Flurplatten
    rect(g, hall.x, floor, hall.w, hall.y + hall.h - floor, '#2a2b2c'); rect(g, hall.x, floor, hall.w, 1, STEEL);
    for (let x = hall.x + 3; x < hall.x + hall.w; x += 7) for (let y = floor + 3; y < hall.y + hall.h; y += 4) rect(g, x + (y % 8 ? 0 : 3), y, 3, 1, '#4c5352');
    // Lampen, Werkzeug und Löscher an der Wand
    for (const u of [0.24, 0.52]) cageLamp(g, Math.round(d.x + d.w * u) + 14, hall.y + 6, 40);
    const spare = floor - board.y - board.h - 4; if (m.y - board.y - board.h > 34) extinguisher(g, board.x + board.w - 16, board.y + board.h + 7);
    if (board.y - hall.y > 34) notice(g, board.x + 6, board.y - 30, 30, 24, false);
    if (board.x - d.x - d.w > 34 && spare > 40) wrenches(g, d.x + d.w + 8, d.y + 8, 3);
    // Schatten hinter den Maschinen
    g.globalAlpha = 0.35; rect(g, d.x + 5, d.y + 10, d.w + 4, floor - d.y - 10, '#120d10'); rect(g, m.x + 5, m.y + 4, m.w + 3, m.h - 4, '#120d10'); g.globalAlpha = 1;
    // Auspuffrohr, verschwindet nach oben links
    tube(g, d.x + 6, d.y + 1, d.w - 12, Math.max(5, d.h * 0.07), '#7a5648'); rect(g, d.x + 6, hall.y, 9, d.y - hall.y + 6, '#7a5648'); rect(g, d.x + 8, hall.y, 2, d.y - hall.y + 6, shade('#7a5648', 0.35)); rect(g, d.x + 13, hall.y, 2, d.y - hall.y + 6, shade('#7a5648', -0.45));
    // Zylinder und Gehäuse
    for (let i = 0; i < CYLINDERS; i++) {
      const x = p.cx(i), w = Math.round(p.step * 0.78);
      rect(g, x - 2, d.y + 5, 5, p.head - d.y - 2, '#5d463d');
      block(g, x - (w >> 1), p.head, w, p.crank - p.head + 2, GREEN);
      for (let y = p.head + 5; y < q.pipe - 8; y += 3) rect(g, x - (w >> 1) + 3, y, w - 7, 1, shade(GREEN, -0.35));
      rect(g, x - (w >> 1) + 2, p.head - 2, w - 4, 3, STEEL);
    }
    block(g, d.x, p.crank, d.w, floor - p.crank, shade(GREEN, -0.12));
    for (let i = 0; i < CYLINDERS; i++) { const x = p.cx(i), y = shaft; disc(g, x, y, p.hole + 2, DARK); disc(g, x, y, p.hole + 1, BRASS); disc(g, x, y, p.hole, '#15191a'); }
    for (let x = d.x + 4; x < d.x + d.w - 3; x += 9) rect(g, x, p.crank + 4, 2, 2, STEEL);
    tube(g, d.x - 4, q.pipe - 3, d.w + 6, 7, COPPER);
    // Wanne der E-Maschine mit Kühlrippen
    block(g, m.x - 3, floor - 6, m.w + 6, 6, IRON);
    for (let y = 0; y < m.h - 5; y++) { const u = (y / (m.h - 5)) * 2 - 1, w = Math.round(m.w * (0.86 + 0.14 * Math.sqrt(1 - u * u))), k = 0.35 - Math.abs(u + 0.45) * 0.55; rect(g, m.x + (m.w - w) / 2, m.y + y, w, 1, shade('#5c7078', clamp(k, -0.6, 0.4))); }
    for (let x = m.x + 8; x < m.x + m.w * 0.55; x += 5) { rect(g, x, m.y + 3, 1, m.h - 11, '#2b363b'); rect(g, x + 1, m.y + 3, 1, m.h - 11, '#7e939a'); }
    rect(g, m.x + m.w * 0.62, m.y + m.h * 0.2, m.w * 0.28, m.h * 0.46, DARK); rect(g, m.x + m.w * 0.62 + 1, m.y + m.h * 0.2 + 1, m.w * 0.28 - 2, m.h * 0.46 - 2, '#6b3f24');
    // Schalttafel
    plate(g, board.x, board.y, board.w, board.h, '#3a3f44');
    for (const f of q.fuses) { rect(g, f.x - 6, f.y - 9, 12, 19, DARK); rect(g, f.x - 5, f.y - 8, 10, 17, '#cfc4a6'); rect(g, f.x - 4, f.y - 7, 8, 15, '#23282b'); rect(g, f.x - 3, f.y - 8, 6, 3, COPPER); rect(g, f.x - 3, f.y + 6, 6, 3, COPPER); }
    // Kabel von der Tafel zur Maschine
    for (let i = 0; i < 3; i++) { rect(g, m.x + 6 + i * 5, board.y + board.h - 1, 2, m.y - board.y - board.h + 4, DARK); rect(g, m.x + 6 + i * 5, board.y + board.h - 1, 1, m.y - board.y - board.h + 4, '#5b6270'); }
  }
  function deskPlate(g, q) {
    const d = q.desk; plate(g, d.x + 3, d.y + 2, d.w - 6, d.h - 4, '#374442');
    for (const k of ['trim', 'pump']) wheelBed(g, q[k], k === 'trim' ? -TRIM0 / (TRIM1 - TRIM0) : 0.5);
    for (const k of ['drive', 'mix']) {
      const { x0, x1, cy } = q[k]; rect(g, x0 - 7, cy - 6, x1 - x0 + 15, 13, DARK); rect(g, x0 - 6, cy - 5, x1 - x0 + 13, 11, '#566461'); rect(g, x0 - 3, cy - 2, x1 - x0 + 7, 5, '#0e1719');
      if (k === 'drive') { text(g, 'D', x0, cy - 19, C.bone, 2); text(g, 'E', x1, cy - 19, C.bone, 2); } else {
        for (const [dx, dy] of [[-3, -1], [2, 1], [-1, -3], [1, 2]]) rect(g, x0 + dx, cy - 11 + dy, 3, 2, C.bone); // Schraube
        rect(g, x1 - 5, cy - 13, 9, 5, C.bone); rect(g, x1 + 4, cy - 12, 1, 3, C.bone); rect(g, x1 - 3, cy - 12, 2, 3, '#374442'); rect(g, (x0 + x1) / 2, cy - 10, 1, 4, C.lamp);
      }
    }
    // Telegraf
    const t = q.tele, at = (a, r) => [t.cx + Math.sin(a * RAD) * r, t.cy - Math.cos(a * RAD) * r];
    rect(g, t.cx - 9, t.cy + t.r - 3, 19, 9, DARK); rect(g, t.cx - 8, t.cy + t.r - 3, 17, 8, '#8a5f28');
    disc(g, t.cx + 2, t.cy + 3, t.r, '#1d2324'); disc(g, t.cx, t.cy, t.r, DARK); disc(g, t.cx, t.cy, t.r - 1, '#7d5324'); disc(g, t.cx, t.cy, t.r - 2, BRASS); disc(g, t.cx - 1, t.cy - 1, t.r - 4, '#e3b562'); disc(g, t.cx, t.cy, t.r - 5, '#5f4020'); disc(g, t.cx, t.cy, t.r - 6, C.bone);
    for (let i = 0; i <= 5; i++) line(g, ...at((i - 2.5) * STEP, t.r * 0.42), ...at((i - 2.5) * STEP, t.r - 7), C.ink);
    for (let a = -2.5 * STEP; a <= 2.5 * STEP; a += 1) rect(g, ...at(a, t.r * 0.42), 1, 1, C.ink);
    // Schiffsschraube als Zierde auf der leeren unteren Hälfte
    const ex = t.cx, ey = t.cy + t.r * 0.56, er = t.r * 0.16;
    for (let a = 0; a < 360; a += 120) disc(g, ex + Math.sin(a * RAD) * er, ey - Math.cos(a * RAD) * er, er * 0.72, C.boneDark);
    disc(g, ex, ey, er * 0.4, '#8f8569');
  }
  // Was aus den Tafeln ragt. Zifferblätter und Skalen bleiben flach
  function shapes(g, q) {
    const R = root.RELIEF; if (!R) return;
    for (const f of q.fuses) R.raised(g, f.x - 6, f.y - 9, 12, 19);
    for (let i = 0; i < 4; i++) { const d = dial(q, i); R.raised(g, d.x, d.y, d.r + 2); R.flat(g, d.x, d.y, d.r - 3); }
    for (const { cx, cy, r } of [q.trim, q.pump]) { const big = r > 27 ? 2 : 1, w = 11 * big + 6, h = 5 * big + 6; R.raised(g, cx, cy, r - 2); R.flat(g, cx - w / 2, cy - h / 2, w, h); }
    for (const { x0, x1, cy } of [q.drive, q.mix]) R.raised(g, x0 - 10, cy - 10, x1 - x0 + 21, 21);
    const { cx, cy, r } = q.tele; R.raised(g, cx, cy, r + 1); R.flat(g, cx, cy, r - 6); R.raised(g, cx, cy, 7);
  }
  function wheelBed(g, q, rest) {
    const at = (a, r) => [q.cx + Math.sin(a * RAD) * r, q.cy - Math.cos(a * RAD) * r];
    disc(g, q.cx, q.cy, q.r + 5, DARK); disc(g, q.cx, q.cy, q.r + 4, C.boneDark); disc(g, q.cx, q.cy, q.r + 3, C.bone); disc(g, q.cx, q.cy, q.r - 3, '#20282a');
    for (let n = 0; n <= 20; n++) line(g, ...at((n / 10 - 1) * 135, q.r + 3), ...at((n / 10 - 1) * 135, q.r + (n % 5 ? 1 : -1)), C.ink);
    for (let a = -4; a <= 4; a += 1) line(g, ...at((rest * 2 - 1) * 135 + a, q.r + 4), ...at((rest * 2 - 1) * 135 + a, q.r - 1), '#4f9a5f');
  }

  // --- Zeichnen: bewegte Teile ---
  function handwheel(g, q, v, color, shown) {
    const at = (a, r) => [q.cx + Math.sin(a * RAD) * r, q.cy - Math.cos(a * RAD) * r], R = q.r - 6, spin = (v * 2 - 1) * 200;
    line(g, ...at((v * 2 - 1) * 135, R), ...at((v * 2 - 1) * 135, q.r + 3), C.red, 0, 3);
    for (let n = 0; n < 4; n++) { line(g, q.cx, q.cy, ...at(spin + n * 90, R), DARK, 0, 6); line(g, q.cx, q.cy, ...at(spin + n * 90, R), color, 0, 4); }
    for (const [w, c, o] of [[7, DARK, 0], [5, color, 0], [2, shade(color, 0.4), -1]]) for (let n = 0; n < 130; n++) { const [x, y] = at(n * 360 / 130, R); rect(g, x - w / 2 + o, y - w / 2 + o, w, w, c); }
    const [kx, ky] = at(spin, R); disc(g, kx, ky, 5, DARK); disc(g, kx, ky, 4, BRASS); rect(g, kx - 2, ky - 2, 2, 2, '#fff0bf');
    const big = q.r > 27 ? 2 : 1, w = 11 * big + 6, h = 5 * big + 6; rect(g, q.cx - w / 2 - 1, q.cy - h / 2 - 1, w + 2, h + 2, BRASS); rect(g, q.cx - w / 2, q.cy - h / 2, w, h, '#0e1719'); text(g, String(shown), q.cx, q.cy - Math.floor(5 * big / 2), C.lamp, big);
  }
  function lever(g, q, v, locked) {
    const x = q.x0 + (q.x1 - q.x0) * v, y = q.cy, c = locked ? '#6b7472' : C.red;
    rect(g, x - 2, y - 2, 5, 5, STEEL); disc(g, x + 1, y + 2, 9, '#0e1719'); disc(g, x, y, 9, DARK); disc(g, x, y, 8, shade(c, -0.25)); disc(g, x - 1, y - 1, 6, c); rect(g, x - 4, y - 4, 3, 2, shade(c, 0.6));
  }
  function telegraph(g, t, throttle, reply, clock) {
    const at = (a, r) => [t.cx + Math.sin(a * RAD) * r, t.cy - Math.cos(a * RAD) * r];
    for (let j = -t.r; j <= t.r; j++) for (let i = -t.r; i <= t.r; i++) { const d = Math.hypot(i, j), a = Math.atan2(i, -j) / RAD; if (d < t.r - 7 && d > t.r * 0.42 + 1 && Math.abs(a - (throttle - 2) * STEP) < STEP / 2 - 1.5) rect(g, t.cx + i, t.cy + j, 1, 1, '#f0b95a'); }
    const big = t.r > 36 ? 2 : 1;
    for (let n = 0; n < 5; n++) { const [x, y] = at((n - 2) * STEP, t.r * 0.74); if (n) text(g, String(n - 1), x, y - Math.floor(5 * big / 2), C.ink, big); else rect(g, x - 2 * big, y - big / 2, 4 * big, big, C.ink); }
    const r = (reply - 2) * STEP; line(g, t.cx, t.cy, ...at(r, t.r * 0.56), C.red, 0, 3); // Rückmeldung der Maschine
    const a = (throttle - 2) * STEP; line(g, t.cx, t.cy, ...at(a, t.r + 2), DARK, 0, 6); line(g, t.cx, t.cy, ...at(a, t.r + 1), '#d9a24e', 0, 4); line(g, t.cx - 1, t.cy - 1, ...at(a, t.r), '#ffe2a0');
    const [hx, hy] = at(a, t.r + 1); disc(g, hx, hy, 6, DARK); disc(g, hx, hy, 5, '#6b3a26'); disc(g, hx - 1, hy - 1, 3, '#a0643f');
    disc(g, t.cx, t.cy, 7, DARK); disc(g, t.cx, t.cy, 6, BRASS); disc(g, t.cx - 1, t.cy - 1, 3, '#ffe2a0');
    if (Math.abs(reply - throttle) > 0.3 && Math.floor(clock * 6) % 2) { g.globalAlpha = 0.4; disc(g, t.cx, t.cy, 10, C.lamp); g.globalAlpha = 1; } // Glocke
  }
  function valve(g, x, y, r, a, hot) {
    disc(g, x + 1, y + 2, r, '#2a1f22'); disc(g, x, y, r, DARK); disc(g, x, y, r - 1, hot ? C.redLight : C.red); disc(g, x, y, r - 3, DARK);
    for (const n of [0, 60, 120]) { const dx = Math.sin((a + n) * RAD) * (r - 2), dy = Math.cos((a + n) * RAD) * (r - 2); line(g, x - dx, y + dy, x + dx, y - dy, hot ? C.redLight : C.red, 0, 2); }
    disc(g, x, y, 2, BRASS);
  }
  // Dampfstrahl aus einer undichten Stelle
  function steam(g, x, y, t, n, size) {
    for (let i = 0; i < 9; i++) { const k = (t * 1.3 + i / 9 + n * 0.37) % 1, side = (hash(i + n * 9) - 0.5) * 2; ART.puff(g, x + side * k * size * 0.5, y - k * size, 1.5 + k * size * 0.16, k * k, ['#ffffff', '#e6e2d2', '#b9bdb4'], i); }
  }
  function machinery(g, q, s, t) {
    const { diesel: d, motor: m, shaft, clutch, floor } = q, p = dieselParts(d), heat = s.machine.heat, glow = clamp((heat - 0.6) / 0.4, 0, 1), on = SIM.onDiesel(s), fast = revsNow(s) > 0.05;
    // Kipphebel und Stößel
    const lift = Math.max(2, Math.round(d.h * 0.035));
    for (let i = 0; i < CYLINDERS; i++) {
      const x = p.cx(i), a = look.diesel * 6.283 + [0, 4, 2, 5, 1, 3][i] * 1.047, k = Math.round(Math.sin(a) * lift), w = Math.round(p.step * 0.3);
      const top = p.head - 4 - lift;
      rect(g, x - w, top + k, 3, p.head - top - k - 1, STEEL); rect(g, x + w - 2, top - k, 3, p.head - top + k - 1, STEEL);
      line(g, x - w + 1, top + k, x + w - 1, top - k, DARK, 0, 5); line(g, x - w + 1, top + k, x + w - 1, top - k, C.redLight, 0, 3); disc(g, x, top, 2, BRASS);
      // Kurbel hinter dem Schauloch
      const r = p.hole - 1, cx = x + Math.sin(a) * r * 0.45, cy = shaft + Math.cos(a) * r * 0.45; line(g, x, shaft, cx, cy, STEEL, 0, Math.max(2, r >> 1)); disc(g, cx, cy, Math.max(1, r * 0.4), '#c9d2cc'); disc(g, x, shaft, 1, BRASS);
      if (on && fast && Math.sin(a) > 0.86) { g.globalAlpha = 0.8; disc(g, x, p.head + 1, 2, '#ffd27a'); g.globalAlpha = 1; }
    }
    // Heißes Metall glüht
    if (glow) { g.globalAlpha = 0.55 * glow * (0.85 + 0.15 * Math.sin(t * 7)); rect(g, d.x + 6, d.y + 2, d.w - 12, Math.max(4, d.h * 0.07 - 1), '#ff5a2a'); for (let i = 0; i < CYLINDERS; i++) { const w = Math.round(p.step * 0.78); rect(g, p.cx(i) - (w >> 1) + 1, p.head + 1, w - 2, (q.pipe - p.head) * 0.7, '#e2502a'); } g.globalAlpha = 1; }
    // Welle mit Kupplung: Bei Fahrt mit der E-Maschine stehen die Scheiben auseinander
    const gap = on ? 0 : 5, x0 = d.x + d.w, th = Math.max(2, Math.round(d.h * 0.035)), R = Math.round(clamp(d.h * 0.13, 7, 18));
    const rod = (a, b, phase) => { rect(g, a, shaft - th - 1, b - a, th * 2 + 2, DARK); rect(g, a, shaft - th, b - a, th * 2, '#76837f'); rect(g, a, shaft - th, b - a, 1, '#c9d2cc'); for (let x = 0; x < b - a; x += 1) { const u = ((x + a) / 9 + phase) % 1; if ((u + 1) % 1 < 0.2) rect(g, a + x, shaft - th + 1, 1, th * 2 - 1, '#4c5654'); } };
    rod(x0, clutch - 5 - gap, look.diesel * 2); rod(clutch + 6, m.x + 2, look.shaft * 2); rod(m.x + m.w - 1, q.hall.x + q.hall.w, look.shaft * 2);
    for (const [x, turn] of [[clutch - 6 - gap, look.diesel], [clutch + 1, look.shaft]]) { rect(g, x - 1, shaft - R - 1, 8, R * 2 + 3, DARK); rect(g, x, shaft - R, 6, R * 2 + 1, C.red); rect(g, x, shaft - R, 6, 2, C.redLight); for (let n = 0; n < 4; n++) { const y = Math.cos((turn + n / 4) * 6.283); if (Math.sin((turn + n / 4) * 6.283) > 0) rect(g, x + 1, shaft + y * (R - 3) - 1, 4, 3, C.lamp); } }
    // Bürsten der E-Maschine funken, sie arbeitet als Motor oder als Lader
    const c = SIM.current(s), busy = SIM.onDiesel(s) ? c > 0 && s.boat.battery < 1 : Math.abs(s.boat.speed) > 0.1, bx = m.x + m.w * 0.62, by = m.y + m.h * 0.2, bw = m.w * 0.28 - 2, bh = m.h * 0.46 - 2;
    for (let i = 0; i < bh; i += 3) if (((i / 3 + look.shaft * 24) % 2 + 2) % 2 < 1) rect(g, bx + 1, by + 1 + i, bw, 1, '#c98a4e');
    rect(g, bx + bw * 0.4, by + 1, 3, bh, '#2c3336');
    if (busy) { g.globalAlpha = 0.25; disc(g, bx + bw / 2, by + bh / 2, bh * 0.6, '#7fd6ff'); g.globalAlpha = 1; for (let i = 0; i < 4; i++) if (hash(Math.floor(t * 14) * 5 + i) > 0.45) rect(g, bx + bw * 0.4 - 2 + hash(Math.floor(t * 14) + i * 3) * 8, by + 2 + hash(Math.floor(t * 14) * 2 + i) * (bh - 3), 2, 1, i % 2 ? '#fff' : '#9fe2ff'); }
    // Ventile am Kühlrohr und Lecks
    const leaks = active(s, 'engine'), last = leaks.at(-1), vr = Math.round(clamp(d.h * 0.075, 6, 10));
    q.valves.forEach((v, i) => valve(g, v.x, v.y, vr, i === last ? look.turn : i * 25, leaks.includes(i) && Math.floor(t * 4) % 2));
    for (const i of leaks) { const v = q.valves[i]; steam(g, v.x + 3, v.y - vr + 2, t, i, d.h * 0.42); }
    if (last !== undefined) hint(g, q.valves[last], vr + 5, s.damage.engine, t);
    // Sicherungen
    const blown = active(s, 'battery'), next = blown.at(-1), part12 = Math.ceil(((s.damage?.battery || 0) * 12 - 1e-6)) % 3;
    q.fuses.forEach((f, i) => {
      const bad = blown.includes(i), out = i === next ? (part12 === 2 ? 7 : part12 === 1 ? 3 : 0) : 0; // herausziehen, einsetzen, einrasten
      const fresh = i === next && part12 === 1;
      rect(g, f.x - 3 + out, f.y - 5, 6, 11, bad && !fresh ? '#4a3a30' : '#efe6cc'); rect(g, f.x - 3 + out, f.y - 1, 6, 3, bad && !fresh ? DARK : C.redLight); rect(g, f.x - 2 + out, f.y - 5, 1, 11, bad && !fresh ? '#6d584a' : '#fff');
      disc(g, f.x, f.y - 13, 2, bad ? (Math.floor(t * 4) % 2 ? '#ff7a5c' : C.redDark) : '#7fe0a4');
      if (bad && hash(Math.floor(t * 10) + i * 7) > 0.7) for (let n = 0; n < 5; n++) rect(g, f.x + (hash(n + Math.floor(t * 20)) - 0.5) * 18, f.y + (hash(n * 3 + Math.floor(t * 20)) - 0.5) * 20, 2, 1, n % 2 ? '#ffe9a8' : '#ffb04a');
    });
    if (next !== undefined) hint(g, q.fuses[next], 14, s.damage.battery, t);
    // Bei Hitze steht Dunst im Raum
    if (heat >= SIM.MACHINE.hot) for (let i = 0; i < 4; i++) steam(g, d.x + d.w * (0.15 + i * 0.23), d.y + 4, t * 0.5, i + 5, Math.max(20, d.y - q.hall.y + 24));
    if (floor && on && fast) { g.globalAlpha = 0.5; for (let i = 0; i < 2; i++) rect(g, d.x + 4, floor - 1 - i * 2, d.w - 8, 1, Math.floor(look.diesel * 8) % 2 ? shade(GREEN, 0.1) : shade(GREEN, -0.5)); g.globalAlpha = 1; } // Zittern am Fundament
  }
  // Ring um die Stelle, an der gerade gearbeitet wird. Er schließt sich mit jedem Handgriff.
  function hint(g, p, r, damage, t) {
    const done = 1 - (((damage * 4 - 1e-6) % 1) + 1) % 1;
    for (let n = 0; n < 40; n++) { const a = n * 9 * RAD, lit = n / 40 < done; if (lit || (n + Math.floor(t * 8)) % 4 < 2) rect(g, p.x + Math.sin(a) * r - 1, p.y - Math.cos(a) * r - 1, 2, 2, lit ? '#7fe0a4' : C.lamp); }
  }
  const revsNow = (s) => (SIM.onDiesel(s) && SIM.turning(s) ? Math.max(0.28, SIM.revs(s)) : 0); // Bei „Stopp“ steht der Diesel

  // Ansicht des Raums, Aufruf wie alle anderen in views.js
  function draw(g, W, H, s, t, label) {
    follow(s);
    s.machine ||= { ...SIM.CREW, heat: 0.15 };
    const q = layout(W, H), m = s.machine, dt = clamp(t - look.t, 0, 0.1), { T } = I18N; look.t = t;
    look.spin += (revsNow(s) - look.spin) * Math.min(1, dt * 1.5); look.diesel = (look.diesel + look.spin * dt * 2.2) % 1000;
    look.shaft = (look.shaft + s.boat.speed * dt * 0.35) % 1000;
    const want = gauges(s), soft = dt ? Math.min(1, dt * 4) : 1; look.needles = look.needles.map((v, i) => v + (want[i] - v) * soft);
    look.reply = look.reply === undefined || !dt ? s.boat.throttle : look.reply + (s.boat.throttle - look.reply) * Math.min(1, dt * 2.5);
    g.drawImage(kept('engine', W, H, (k) => { wall(k, W, H, q); engines(k, q); plate(k, q.dials.x + 3, q.dials.y - 3, q.dials.w - 6, q.dials.h + 3, '#4a3c38'); const z = ZONES(); for (let i = 0; i < 4; i++) { const d = dial(q, i); face(k, d.x, d.y, d.r, z[i], i === 2); } deskPlate(k, q); shapes(k, q); }), 0, 0);
    machinery(g, q, s, t);
    const names = ['engRevs', 'engHeat', 'engCurrent', 'engNoise'];
    for (let i = 0; i < 4; i++) { const d = dial(q, i), shiver = look.needles[i] > 0.02 && dt ? (hash(Math.floor(t * 12) + i) - 0.5) * 0.008 : 0; needle(g, d.x, d.y, d.r, clamp(look.needles[i] + shiver, 0, 1), i === 1 && m.heat >= SIM.MACHINE.hot ? C.red : C.ink); label(d.x, q.dials.y + q.dials.h - 6, T(names[i]), 'steel'); }
    telegraph(g, q.tele, s.boat.throttle, look.reply, t);
    if (SIM.drillOf(s)?.steps[s.drill.step]?.order && Math.floor(t * 2) % 2 === 0) for (let a = 0; a < 360; a += 2) rect(g, q.tele.cx + Math.sin(a * RAD) * (q.tele.r + 4) - 1, q.tele.cy - Math.cos(a * RAD) * (q.tele.r + 4) - 1, 3, 3, C.lamp); label(q.tele.cx, Math.min(q.tele.cy + q.tele.r + 14, q.tele.y + q.tele.h - 6), T('throttle' + s.boat.throttle), 'steel lit');
    handwheel(g, q.trim, (m.trim - TRIM0) / (TRIM1 - TRIM0), C.red, Math.round((1 + m.trim) * 100)); label(q.trim.cx, q.trim.y + q.trim.h - 5, T('engTrim'), 'steel');
    handwheel(g, q.pump, m.pump, '#4a8a90', Math.round(m.pump * 100)); label(q.pump.cx, q.pump.y + q.pump.h - 5, T('engPump'), 'steel');
    const air = SIM.canLook(s), diesel = SIM.onDiesel(s), loads = SIM.charging(s);
    lever(g, q.drive, diesel ? 0 : 1, !air); label((q.drive.x0 + q.drive.x1) / 2, Math.min(q.drive.cy + 21, q.drive.y + q.drive.h - 4), T(diesel ? 'engDiesel' : 'engMotor'), 'steel lit');
    lever(g, q.mix, m.mix, !loads); label((q.mix.x0 + q.mix.x1) / 2, Math.min(q.mix.cy + 21, q.mix.y + q.mix.h - 4), T(!loads ? 'engNoLoad' : m.mix < 0.5 ? 'engToDrive' : m.mix > 0.5 ? 'engToLoad' : 'engBoth'), loads ? 'steel lit' : 'steel');
    lamplight(g, W, H, kept('engine', W, H), t);
  }

  VIEWS.engine = draw;
  root.ENGINE = { kit: { valve, steam, hint, pipe: tube }, layout, gauges, broken, trouble, report, down, move, up, tap, ring, nudge, relax, heard, follow };
  if (typeof module !== 'undefined') module.exports = root.ENGINE;
})(globalThis);
