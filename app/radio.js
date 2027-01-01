// Funkraum: oben das Funkgerät mit dem Spruchformular, darunter das Horchgerät mit Handrad.
// Die Peilung sucht der Spieler selbst: am Rad drehen, bis es am lautesten ist und das grüne Auge sich schließt, dann notieren.
// Regeln (was zu hören ist, wann gefunkt wird) stehen in sim.js, das Gehörte in soundscape.js. Alles mit Endung px in Bildpunkten.
(function (root) {
  const RAD = Math.PI / 180, SPEED = 42; // Zeichen je Sekunde beim Aufnehmen
  const { C, BAYER, rect, disc, line, text, shade, hash } = ART;
  const { clamp } = SIM;
  // a: Peilung am Handrad in Grad, page: aufgeschlagener Funkspruch, null = der neueste
  const hand = { a: 0, page: null };
  let owner = null, grab = null;
  function follow(s) { if (owner !== s) { owner = s; grab = null; hand.a = Math.round(s.boat.heading); hand.page = null; } }

  // --- Funksprüche ---
  const unread = (s) => (s.radio || []).some((q) => q.got < 1);
  const degrees = (a) => String(Math.round(SIM.norm(a)) % 360).padStart(3, '0') + '°';
  // Bordzeit wie auf der Uhr am Kartentisch: Ein Einsatz mit Zeit 0 beginnt um 18 Uhr
  function clockText(time) { const m = Math.floor((18 * 60 + time / 2.5) % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  // Befehl in der taktischen Arcade-Runde, siehe briefFor() in arena.js
  function briefing({ goal, points, foes, ships }) {
    const { T } = I18N;
    return [T('radioOrders'), points ? T('arcOrderPoints', { goal, player: ARENA.RULES.points.player }) : T('arcOrder'), T('arcOrderFoes', { where: foes.join(', ') }), ...(ships.length ? [T('radioSector', { where: ships.join(', ') })] : [])].join('\n');
  }
  function wording(s, q) {
    const { T } = I18N;
    if (s.brief) return briefing(s.brief);
    if (q.kind === 'home') return T('radioHome', { harbour: WORLD.harbour.name });
    const { visit, ships } = SIM.sectors(s.plan);
    return [T('radioOrders'), ...s.plan.goals.map((g) => MISSIONBOARD.goalText(g) + '.'), ...(visit.length ? [T('radioMeet', { where: visit.join(', ') })] : []), ...(ships.length ? [T('radioSector', { where: ships.join(', ') })] : []), ...(s.plan.goals.some((g) => g.type === 'sink' && g.ids) ? [T('radioBook')] : []), ...(s.plan.bonus ? [T('bonusLine', { text: MISSIONBOARD.bonusText(s.plan.bonus) }) + '.'] : [])].join('\n');
  }
  // Nimmt den ältesten offenen Spruch auf, solange der Spieler im Funkraum ist. true = es läuft gerade einer ein
  function receive(s, seconds) {
    follow(s);
    const i = (s.radio || []).findIndex((q) => q.got < 1);
    if (i < 0) return false;
    const q = s.radio[i];
    hand.page = s.radio[i + 1] ? i : null;
    q.got = Math.min(1, q.got + (seconds * SPEED) / wording(s, q).length);
    return q.got < 1;
  }
  // Was auf dem Formular steht
  function form(s) {
    const { T } = I18N, list = s.radio || [];
    if (!list.length) return T(SIM.canLook(s) ? 'radioNone' : 'radioDeep');
    const i = Math.min(hand.page ?? list.length - 1, list.length - 1), q = list[i], full = wording(s, q);
    return `${T('radioHead', { n: i + 1, of: list.length, time: clockText(q.t) })}\n${q.got < 1 ? full.slice(0, Math.floor(full.length * q.got)) + '_' : full}`;
  }
  // Blättert zum vorigen Spruch, nach dem ältesten wieder zum neuesten
  function leaf(s) {
    const n = (s.radio || []).length;
    if (n < 2 || unread(s)) return;
    const i = (hand.page ?? n - 1) - 1;
    hand.page = i < 0 ? null : i;
  }

  // --- Horchgerät ---
  // Textschlüssel für das Schild am Horchgerät: Was meldet der Horcher?
  function status(s) {
    if (!SIM.hasEars(s)) return 'hydroUp';
    if (!SIM.listening(s)) return 'hydroLoud';
    const hit = SIM.onTarget(s, hand.a);
    if (hit) return SIM.isEscort(hit.id) ? 'hydroFast' : 'hydroSlow';
    const best = SIM.hydrophone(s, hand.a)[0];
    return best && Math.abs(best.off) < 35 ? 'hydroNear' : 'hydroNone';
  }
  // Ausschlag des grünen Auges, 0 bis 1. Er pulst im Takt der Schraube, damit es auch ohne Ton geht.
  function glow(s, t) {
    if (!SIM.hasEars(s)) return 0;
    const noise = 0.05 + 0.04 * Math.sin(t * 9) * Math.sin(t * 5.3);
    if (!SIM.listening(s)) return 0.45 + 0.3 * Math.abs(Math.sin(t * 13) * Math.sin(t * 4.1));
    const best = SIM.hydrophone(s, hand.a)[0];
    if (!best) return noise;
    const beat = 0.5 + 0.5 * Math.cos(t * 6.283 * (SIM.isEscort(best.id) ? 3.5 : 1.3));
    return clamp(noise + Math.sqrt(best.level) * (0.82 + 0.18 * beat), 0, 1);
  }

  // Aufteilung: hochkant übereinander, quer nebeneinander (dann bekommt #game die Klasse wide, siehe style.css)
  function layout(W, H) {
    const wide = W > H * 1.05, set = wide ? { x: 0, y: 0, w: Math.round(W * 0.46), h: H } : { x: 0, y: 0, w: W, h: Math.round(H * 0.46) };
    const area = wide ? { x: set.w, y: 0, w: W - set.w, h: H } : { x: 0, y: set.h, w: W, h: H - set.h };
    const r = Math.max(30, Math.floor(Math.min(area.w / 2 - (wide ? 12 : 34), (area.h - 34) / 2)));
    return { wide, set, area, x: Math.round(area.x + area.w / 2), y: area.y + (wide ? 4 : 24) + Math.round((area.h - 30) / 2), r };
  }
  const toward = (c, p) => SIM.norm(Math.atan2(p.x - c.x, c.y - p.y) / RAD);
  // Finger im Funkraum, p in Bildpunkten. true = das Handrad ist angefasst
  function down(s, p, W, H) {
    follow(s);
    const q = layout(W, H), d = Math.hypot(p.x - q.x, p.y - q.y);
    grab = d <= q.r + 12 ? { turn: d < 12 ? 0 : SIM.angleDiff(hand.a, toward(q, p)) } : null;
    return !!grab;
  }
  function move(s, p, W, H) {
    const q = layout(W, H);
    if (grab && Math.hypot(p.x - q.x, p.y - q.y) > 12) hand.a = DETENT.degree(hand.a, SIM.norm(toward(q, p) + grab.turn)); // rastet bei jedem vollen Grad
  }
  function up() { grab = null; }
  // Tippen: auf die Skala dreht das Rad dorthin, auf das Funkgerät blättert
  function tap(s, p, W, H) {
    const q = layout(W, H), d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= q.r + 12) { if (d > q.r * 0.35) hand.a = Math.round(toward(q, p)) % 360; } else if (p.x < q.set.x + q.set.w && p.y < q.set.y + q.set.h) leaf(s);
  }
  const turn = (n) => { hand.a = SIM.norm(Math.round(hand.a) + n); };

  // --- Zeichnen ---
  const cache = new Map();
  function kept(key, w, h, draw) {
    const id = `${key}/${w}/${h}`;
    if (!cache.has(id)) { if (cache.size > 12) cache.clear(); const c = ART.layer(w, h); draw(c.getContext('2d'), w, h); cache.set(id, c); }
    return cache.get(id);
  }
  // Lampenlicht für einen ganzen Raum. room: das feste Hintergrundbild mit seinen Lampen, more: weitere Lichter
  function lamplight(g, W, H, room, t, more = []) {
    const lamps = room.lamps || [{ x: W * 0.4, y: H * 0.08 }], reach = Math.max(W, H) * 0.42;
    root.RELIEF?.room(g, W, H, [...lamps.map((q, i) => ({ x: q.x + Math.sin(t * 0.8 + i) * 5, y: q.y, z: 46, r: reach, color: C.lamp, power: (0.75 + 0.05 * Math.sin(t * 7 + i * 3)) / Math.sqrt(lamps.length) })), ...more], { marks: room.marks, still: true });
  }
  const WALL = '#4a4f5e', STEEL = '#8d9a94', CASE = '#2f3b3c', BRASS = '#c08a3e';
  const screw = (g, x, y) => { disc(g, x, y, 2, '#1b2426'); rect(g, x - 1, y - 1, 2, 2, STEEL); rect(g, x, y, 1, 1, '#1b2426'); };
  function plate(g, x, y, w, h, color) {
    rect(g, x + 3, y + 4, w, h, '#1d212b'); rect(g, x, y, w, h, '#1b2426'); rect(g, x + 1, y + 1, w - 2, h - 2, color);
    root.RELIEF?.flat(g, x + 4, y + 4, w - 8, h - 8);
    // Hammerschlaglack: Licht von links oben, zum Rand hin gerastert dunkler, dazu Schrammen und blanke Kanten
    const light = shade(color, 0.09), dark = shade(color, -0.16), bare = shade(color, 0.3);
    for (let j = 2; j < h - 3; j++) for (let i = 2; i < w - 2; i++) {
      const v = 0.5 * i / w + 0.7 * j / h, b = BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] / 16, n = hash(i * 3.7 + j * 71.3 + w);
      if (v < 0.42 - b * 0.4 || n > 0.985) rect(g, x + i, y + j, 1, 1, light); else if (v > 0.72 + b * 0.5 || n < 0.02) rect(g, x + i, y + j, 1, 1, dark);
    }
    for (let i = 0; i < w * h / 2600; i++) { const px = x + 10 + hash(i + w) * (w - 30), py = y + 6 + hash(i + h) * (h - 16), long = 3 + hash(i + 7) * 8; line(g, px, py, px + long, py + (hash(i) - 0.5) * 4, i % 2 ? dark : light); }
    rect(g, x + 1, y + 1, w - 2, 1, shade(color, 0.35)); for (let i = 0; i < w / 24; i++) rect(g, x + 3 + hash(i + h) * (w - 14), y + 1, 2 + hash(i) * 6, 1, bare); rect(g, x + 1, y + 1, 1, h - 2, shade(color, 0.2)); rect(g, x + 1, y + h - 3, w - 2, 2, shade(color, -0.4));
    for (const [i, j] of [[6, 6], [w - 7, 6], [6, h - 8], [w - 7, h - 8]]) screw(g, x + i, y + j);
  }
  // --- Einrichtung für alle Räume, steht nur im festen Hintergrund
  // Gitterlampe an einem Rohr oder der Decke, x, y: Aufhängung
  function cageLamp(g, x, y, r = 34) {
    (g.canvas.lamps ||= []).push({ x, y: y + 11 }); // hier steht für relief.js, woher das Licht kommt
    ART.halo(g, x, y + 11, 6, r, '#e8b768', 0.42);
    rect(g, x - 1, y, 3, 4, '#1b2426'); rect(g, x - 6, y + 4, 13, 4, '#1b2426'); rect(g, x - 5, y + 4, 11, 1, STEEL);
    disc(g, x, y + 11, 6, '#1b2426'); disc(g, x, y + 11, 5, C.lamp); disc(g, x - 1, y + 10, 3, '#fff8e2'); for (const i of [-3, 0, 3]) rect(g, x + i, y + 7, 1, 9, '#5a4a30'); rect(g, x - 5, y + 11, 11, 1, '#5a4a30');
  }
  // Bücher und Kladden nebeneinander, y: Standfläche
  function books(g, x, y, w) { for (let i = 0, at = x; at < x + w - 4; i++) { const wide = 4 + Math.floor(hash(i + 3) * 4), high = 13 + Math.floor(hash(i + 11) * 8), c = ['#7f2b22', '#2f6a6c', '#8a5f28', '#d9cba6', '#3a4668'][Math.floor(hash(i + 5) * 5)]; rect(g, at, y - high, wide, high, '#1b2426'); rect(g, at, y - high, wide - 1, high, c); rect(g, at, y - high, 1, high, shade(c, 0.3)); rect(g, at + 1, y - high + 3, wide - 3, 2, C.lamp); at += wide; } }
  // Gerahmter Aushang: Tafel mit Zeilen oder Bild der Heimat
  function notice(g, x, y, w, h, kind) {
    rect(g, x + 2, y + 3, w, h, '#1d212b'); rect(g, x, y, w, h, '#4a2f1c'); rect(g, x, y, w, 1, '#8a5f3a'); rect(g, x + 2, y + 2, w - 4, h - 4, kind ? '#e59d86' : C.bone); root.RELIEF?.flat(g, x + 2, y + 2, w - 4, h - 4);
    if (kind) { rect(g, x + 2, y + h * 0.58, w - 4, h * 0.42 - 2, C.sea1); disc(g, x + w * 0.7, y + h * 0.42, 3, C.sun); for (let i = 0; i < w * 0.5; i++) rect(g, x + 2 + i, y + h * 0.58 - Math.sin(i / (w * 0.5) * 3.1) * h * 0.22, 1, Math.max(1, Math.sin(i / (w * 0.5) * 3.1) * h * 0.22), '#4c5a3c'); rect(g, x + 6, y + h * 0.3, 2, h * 0.2, C.bone); rect(g, x + 6, y + h * 0.27, 2, 2, C.red); }
    else { rect(g, x + 4, y + 5, w - 8, 2, C.red); for (let j = 9; j < h - 5; j += 3) rect(g, x + 4, y + j, (w - 8) * (0.6 + 0.4 * hash(j)), 1, '#8c7f58'); }
  }
  function extinguisher(g, x, y) { rect(g, x + 2, y + 3, 9, 24, '#1d1719'); rect(g, x, y, 9, 24, '#1b2426'); rect(g, x + 1, y + 1, 7, 22, C.red); rect(g, x + 1, y + 1, 2, 22, C.redLight); rect(g, x + 6, y + 1, 2, 22, C.redDark); rect(g, x + 2, y + 9, 5, 5, C.bone); rect(g, x + 3, y - 4, 3, 4, '#1b2426'); rect(g, x + 1, y - 5, 8, 2, BRASS); line(g, x + 8, y - 3, x + 12, y + 9, '#1b2426', 0, 2); rect(g, x - 2, y + 7, 13, 1, STEEL); rect(g, x - 2, y + 18, 13, 1, STEEL); }
  function rope(g, x, y) { rect(g, x - 1, y - 11, 3, 4, STEEL); for (const [r, c] of [[10, '#3b2a1c'], [9, '#a08a5b'], [7, '#6b5236'], [6, '#a08a5b'], [4, '#3b2a1c']]) disc(g, x, y, r, c); for (let a = 0; a < 360; a += 24) rect(g, x + Math.sin(a * RAD) * 8, y - Math.cos(a * RAD) * 8, 1, 1, '#d9c691'); disc(g, x, y, 3, '#2a2022'); }
  // Schraubenschlüssel der Größe nach an einer Leiste
  function wrenches(g, x, y, n) { rect(g, x - 3, y, n * 9 + 3, 3, '#4a2f1c'); rect(g, x - 3, y, n * 9 + 3, 1, '#8a5f3a'); for (let i = 0; i < n; i++) { const long = 22 - i * 3, at = x + i * 9; rect(g, at + 2, y + 4, 3, long, '#1d1719'); rect(g, at, y + 3, 3, long, STEEL); rect(g, at, y + 3, 1, long, '#c9d2cc'); for (const q of [y + 2, y + 1 + long]) { rect(g, at - 1, q, 5, 4, STEEL); rect(g, at + 1, q === y + 2 ? q : q + 2, 1, 2, '#1d1719'); } } }
  // Gerundete Bordwand mit Spanten, Rohren und Lampenschein
  function wall(g, W, H, q) {
    const deep = shade(WALL, -0.32), warm = shade(WALL, 0.18);
    rect(g, 0, 0, W, H, WALL);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Math.hypot((x - W * 0.5) / (W * 0.72), (y - H * 0.3) / (H * 0.75)), b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
      if (v < 0.5 - b * 0.4) rect(g, x, y, 1, 1, warm); else if (v > 0.62 + b * 0.42) rect(g, x, y, 1, 1, deep);
    }
    for (let x = 26; x < W; x += 76) { rect(g, x, 0, 6, H, shade(WALL, -0.18)); rect(g, x, 0, 1, H, shade(WALL, 0.25)); rect(g, x + 6, 0, 1, H, '#262b38'); for (let y = 10; y < H; y += 18) rect(g, x + 2, y, 2, 2, shade(WALL, 0.3)); }
    for (const [y, c, h] of [[3, '#7d5a3c', 5], [12, STEEL, 3], [18, '#6d4038', 4]]) { rect(g, 0, y, W, h, c); rect(g, 0, y, W, 1, shade(c, 0.35)); rect(g, 0, y + h - 1, W, 1, shade(c, -0.45)); for (let x = 48; x < W; x += 76) { rect(g, x, y - 1, 4, h + 2, '#2b3238'); rect(g, x, y - 1, 1, h + 2, STEEL); } }
    // Bücherbord, Uhr und Aushang über dem Empfänger, soweit dort Platz ist
    const b = cabinet(q), free = b.y - 26, x0 = b.x + 8;
    if (free > 34) {
      const wide = Math.min(96, b.w * 0.3); books(g, x0 + 4, b.y, wide); rect(g, x0 + wide + 8, b.y - 9, 12, 9, '#1b2426'); rect(g, x0 + wide + 9, b.y - 8, 9, 8, C.bone); rect(g, x0 + wide + 9, b.y - 8, 2, 8, '#fff8e2'); rect(g, x0 + wide + 10, b.y - 5, 7, 1, C.red); rect(g, x0 + wide + 18, b.y - 7, 4, 5, '#1b2426'); rect(g, x0 + wide + 18, b.y - 6, 2, 3, C.bone);
      cageLamp(g, Math.round(b.x + b.w * 0.55), 22 + Math.max(0, free - 60), 46);
      notice(g, b.x + b.w - 44, b.y - 34, 36, 27, true); if (b.w > 300) notice(g, b.x + b.w - 78, b.y - 36, 24, 30, false);
    }
    // Kabel vom Funkgerät zum Horchgerät
    const from = [q.set.x + q.set.w - 24, q.set.y + q.set.h - 14], to = [q.area.x + q.area.w - 20, q.area.y + q.area.h * 0.5];
    for (let i = 0; i <= 80; i++) { const u = i / 80, x = from[0] + (to[0] - from[0]) * u, y = from[1] + (to[1] - from[1]) * u + Math.sin(u * 3.14) * 14; rect(g, x, y, 3, 3, '#1b2426'); rect(g, x, y, 1, 1, '#5b6270'); }
  }
  // Empfänger: Lautsprecher, Skala, Drehknöpfe. Die Höhe richtet sich nach dem Platz unter dem Formular
  function cabinet(q) { const { x, y, w, h } = q.set, tall = clamp(Math.round(h * (q.wide ? 0.36 : 0.44)), 56, 104); return { x: x + 10, y: y + h - tall - 6, w: w - 20, h: tall }; }
  function receiver(g, b) {
    plate(g, b.x, b.y, b.w, b.h, '#4d5648');
    const r = Math.min(Math.floor(b.h / 2) - 12, Math.floor(b.w * 0.14)), cy = b.y + (b.h >> 1), sx = b.x + 16 + r;
    disc(g, sx, cy, r + 3, '#1b2426'); disc(g, sx, cy, r + 2, STEEL); disc(g, sx, cy, r, '#20282a');
    for (let j = -r; j <= r; j += 4) for (let i = -r; i <= r; i += 4) if (Math.hypot(i, j) < r - 2) rect(g, sx + i, cy + j, 2, 2, '#5a6660');
    const d = tuner(b); rect(g, d.x - 2, d.y - 2, d.w + 4, d.h + 4, '#1b2426'); rect(g, d.x - 1, d.y - 1, d.w + 2, d.h + 2, BRASS); rect(g, d.x, d.y, d.w, d.h, '#f0c777');
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (Math.abs(i / d.w - 0.5) * 1.5 + j / d.h * 0.45 > 0.55 + BAYER[(j & 3) * 4 + (i & 3)] / 24) rect(g, d.x + i, d.y + j, 1, 1, '#d99a4c');
    for (let i = 6, n = 0; i < d.w - 4; i += 5, n++) rect(g, d.x + i, d.y + d.h - (n % 5 ? 6 : 11), 1, n % 5 ? 4 : 9, '#4b2f1c');
    for (let n = 1; n < 6; n++) if ((n - 0.5) * 25 + 6 < d.w - 8) text(g, String(n * 2), d.x + 6 + (n - 0.5) * 25, d.y + 4, '#4b2f1c');
    const ky = b.y + b.h - 15; for (const u of [0.12, 0.5, 0.88]) knob(g, d.x + d.w * u, ky, 7);
    const mx = b.x + b.w - 28, my = b.y + 26; disc(g, mx, my, 15, '#1b2426'); disc(g, mx, my, 14, BRASS); disc(g, mx, my, 12, C.bone); for (let a = -50; a <= 50; a += 20) line(g, mx + Math.sin(a * RAD) * 8, my + 5 - Math.cos(a * RAD) * 12, mx + Math.sin(a * RAD) * 10, my + 5 - Math.cos(a * RAD) * 14, a > 20 ? C.red : C.ink);
  }
  // Was am Empfänger und am Horchgerät aus der Tafel ragt und welche Anzeigen darin flach sind
  function shapes(g, q, b) {
    const R = root.RELIEF; if (!R) return;
    const d = tuner(b), r = Math.min(Math.floor(b.h / 2) - 12, Math.floor(b.w * 0.14)), mx = b.x + b.w - 28;
    R.raised(g, b.x + 16 + r, b.y + (b.h >> 1), r + 3); R.raised(g, d.x - 2, d.y - 2, d.w + 4, d.h + 4); R.flat(g, d.x, d.y, d.w, d.h);
    for (const u of [0.12, 0.5, 0.88]) R.raised(g, d.x + d.w * u, b.y + b.h - 15, 8);
    R.raised(g, mx, b.y + 26, 15); R.flat(g, mx, b.y + 26, 12); R.raised(g, mx, b.y + b.h - 18, 6);
    // Peilscheibe: Messingrand und Handrad ragen heraus, Skala und Zählwerk sind flach
    const big = q.r > 60 ? 3 : 2, w = 11 * big + 12, h = 5 * big + 10, { x: ex, y: ey, r: er } = eyeAt(q);
    R.raised(g, q.x, q.y, q.r + 2); R.flat(g, q.x, q.y, q.r - 5); R.raised(g, q.x, q.y, q.r * 0.68); R.flat(g, q.x - w / 2, q.y - h / 2, w, h);
    R.raised(g, ex, ey, er + 4); R.flat(g, ex, ey, er);
    if (!q.wide && q.r > 60) R.raised(g, q.area.x + 10, q.area.y + q.area.h - 57, 46, 40);
    if (!q.wide && q.r > 90) R.raised(g, q.area.x + 18, q.area.y + 45, 34, 14);
  }
  const eyeAt = ({ wide, area }) => { const r = wide ? 13 : 18; return { r, x: wide ? area.x + r + 13 : area.x + area.w - r - 14, y: wide ? r + 14 : area.y + area.h - r - 16 }; }; // quer liegt rechts oben der Menüknopf
  const tuner = (b) => ({ x: Math.round(b.x + b.w * 0.36), y: b.y + 12, w: Math.round(b.w * 0.42), h: Math.max(18, b.h - 46) });
  // Kippschalter mit Kontrolllampen in der freien oberen Ecke des Horchgeräts
  function switches(g, x, y) {
    rect(g, x, y, 38, 27, '#1b2426'); rect(g, x + 1, y + 1, 36, 25, shade('#3d5a52', -0.3)); rect(g, x + 1, y + 1, 36, 1, shade('#3d5a52', 0.2));
    for (let i = 0; i < 3; i++) { const at = x + 8 + i * 11; disc(g, at, y + 6, 2, '#1b2426'); disc(g, at, y + 6, 1, i === 1 ? '#ff9a5c' : '#7fe0a4'); disc(g, at, y + 17, 4, '#1b2426'); disc(g, at, y + 17, 3, STEEL); rect(g, at, i === 1 ? y + 17 : y + 11, 2, 7, C.bone); disc(g, at, i === 1 ? y + 23 : y + 11, 1, '#fff8e2'); }
  }
  function badge(g, x, y) { rect(g, x, y, 40, 17, '#1b2426'); rect(g, x + 1, y + 1, 38, 15, BRASS); rect(g, x + 1, y + 1, 38, 1, '#ecc57a'); rect(g, x + 3, y + 3, 34, 11, '#5f4020'); text(g, 'H 08', x + 20, y + 6, C.lamp); for (const i of [2, 37]) rect(g, x + i, y + 8, 1, 1, '#5f4020'); }
  function knob(g, x, y, r) { disc(g, x + 1, y + 2, r, '#20282a'); disc(g, x, y, r, '#1b2426'); disc(g, x, y, r - 1, '#3a4442'); disc(g, x - 1, y - 1, r - 3, '#56625e'); rect(g, x, y - r + 1, 1, r - 2, C.bone); }

  // Peilscheibe mit fester Gradskala, Nord bleibt oben wie auf der Karte
  function scaleDisc(g, r) {
    const c = r + 3, at = (a, d) => [c + Math.sin(a * RAD) * d, c - Math.cos(a * RAD) * d];
    disc(g, c, c, r + 2, '#1b2426'); disc(g, c, c, r + 1, '#7d5324'); disc(g, c, c, r, BRASS); disc(g, c - 1, c - 1, r - 2, '#e3b562'); disc(g, c, c, r - 4, '#7d5324'); disc(g, c, c, r - 5, C.boneDark); disc(g, c + 1, c + 1, r - 6, C.bone);
    const top = r - 6;
    if (r > 70) for (let a = 0; a < 360; a++) if (a % 5) rect(g, ...at(a, top), 1, 1, '#8f8569');
    for (let a = 0; a < 360; a += 5) line(g, ...at(a, top), ...at(a, top - (a % 30 ? (a % 10 ? 3 : 6) : 9)), a % 90 ? C.ink : C.red, 0, a % 30 ? 1 : 2);
    for (let a = 0; a < 360; a += 30) { const [x, y] = at(a, top - (r > 70 ? 17 : 14)); text(g, String(a), x, y - 2, a % 90 ? C.ink : C.red); }
    disc(g, c, c, r * 0.68, '#1b2426'); disc(g, c, c, r * 0.68 - 1, shade(CASE, 0.1)); disc(g, c, c, r * 0.68 - 4, CASE);
  }
  function wheel(g, x, y, r, a) {
    const R = r * 0.55, at = (b, d) => [x + Math.sin(b * RAD) * d, y - Math.cos(b * RAD) * d];
    // Zeiger bis zur Skala
    line(g, x, y, ...at(a, r - 7), C.ink, 0, 5); line(g, x, y, ...at(a, r - 8), C.redLight, 0, 3);
    for (let n = 0; n < 5; n++) { const p = at(a + 36 + n * 72, R); line(g, x, y, ...p, '#1b2426', 0, 7); line(g, x, y, ...p, '#7a4630', 0, 5); line(g, x - 1, y - 1, p[0] - 1, p[1] - 1, '#a0643f', 0, 1); }
    const thick = Math.max(5, Math.round(r * 0.1));
    for (const [w, c, o] of [[thick + 2, '#1b2426', 0], [thick, '#6b3a26', 0], [Math.max(2, thick - 4), '#a0643f', -1]]) for (let n = 0; n < 220; n++) { const [px, py] = at(n * 360 / 220, R); rect(g, px - w / 2 + o, py - w / 2 + o, w, w, c); }
    for (let n = 0; n < 10; n++) { const [px, py] = at(a + n * 36, R); disc(g, px, py, 1, BRASS); }
    const [kx, ky] = at(a, R); disc(g, kx + 1, ky + 2, 8, '#1b2426'); disc(g, kx, ky, 8, '#4a2f16'); disc(g, kx, ky, 7, BRASS); disc(g, kx - 1, ky - 1, 5, '#ecc57a'); rect(g, kx - 3, ky - 4, 2, 2, '#fff0bf');
    // Zählwerk auf der Nabe zeigt die Peilung
    const big = r > 60 ? 3 : 2, w = 11 * big + 12, h = 5 * big + 10;
    rect(g, x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, '#1b2426'); rect(g, x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2, BRASS); rect(g, x - w / 2, y - h / 2, w, h, '#0e1719');
    text(g, degrees(a).slice(0, 3), x, y - Math.floor(5 * big / 2), C.lamp, big);
  }
  // Magisches Auge: Der dunkle Keil schließt sich, je lauter es ist
  function eye(g, x, y, r, v) {
    disc(g, x + 2, y + 3, r + 4, '#1d212b'); disc(g, x, y, r + 4, '#1b2426'); disc(g, x, y, r + 3, BRASS); disc(g, x, y, r + 1, '#0a1512');
    const gap = 88 * (1 - v);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j); if (d > r || d < r * 0.3) continue;
      const a = Math.abs(Math.atan2(i, j)) / RAD, lit = a > gap; // Keil zeigt nach unten
      rect(g, x + i, y + j, 1, 1, lit ? (a < gap + 9 ? '#d6ffd0' : BAYER[(j & 3) * 4 + (i & 3)] / 16 < d / r - 0.35 ? '#4fbf74' : '#7fe0a4') : '#143326');
    }
    disc(g, x, y, r * 0.3, '#1b2426'); rect(g, x - 1, y - 1, 1, 1, STEEL);
  }
  function phones(g, x, y) { // Kopfhörer am Haken
    for (const [r, c] of [[17, '#1b2426'], [16, '#6b3a26'], [14, null]]) if (c) for (let a = -90; a <= 90; a += 2) rect(g, x + Math.sin(a * RAD) * r - 1, y - Math.cos(a * RAD) * r - 1, 3, 3, c);
    for (const s of [-1, 1]) { rect(g, x + s * 16 - 5, y - 2, 11, 17, '#1b2426'); rect(g, x + s * 16 - 4, y - 1, 9, 15, '#3a4442'); rect(g, x + s * 16 - 4, y - 1, 9, 1, STEEL); rect(g, x + s * 16 - 2, y + 3, 5, 7, '#20282a'); }
    rect(g, x - 2, y - 22, 5, 6, BRASS); rect(g, x - 2, y - 22, 5, 1, '#ecc57a');
  }

  // Ansicht des Raums, Aufruf wie alle anderen in views.js
  function draw(g, W, H, s, t, label) {
    follow(s);
    const q = layout(W, H), b = cabinet(q), live = unread(s), d = tuner(b);
    g.drawImage(kept('room', W, H, (k) => { wall(k, W, H, q); receiver(k, b); plate(k, q.area.x + 4, q.area.y + 4, q.area.w - 8, q.area.h - 8, '#3d5a52'); if (!q.wide && q.r > 90) { switches(k, q.area.x + 16, q.area.y + 34); badge(k, q.area.x + q.area.w - 57, q.area.y + 36); } shapes(k, q, b); }), 0, 0);
    // Funkgerät: Zeiger, Aussteuerung, Rufleuchte
    const key = live && hash(Math.floor(t * 9)) > 0.4, tune = d.x + d.w * (0.62 + 0.004 * Math.sin(t * 2)), mx = b.x + b.w - 28, my = b.y + 26;
    rect(g, tune, d.y + 1, 2, d.h - 2, C.red);
    const swing = (key ? 34 : -42 + 5 * Math.sin(t * 3)) * RAD; line(g, mx, my + 5, mx + Math.sin(swing) * 12, my + 5 - Math.cos(swing) * 12, C.ink); disc(g, mx, my + 6, 2, '#1b2426');
    const lx = mx, ly = b.y + b.h - 18; if (key) { g.globalAlpha = 0.3; disc(g, lx, ly, 11, '#ff7a5c'); g.globalAlpha = 1; }
    disc(g, lx, ly, 6, '#1b2426'); disc(g, lx, ly, 5, BRASS); disc(g, lx, ly, 4, key ? '#ff7a5c' : C.redDark); rect(g, lx - 2, ly - 2, 1, 1, key ? '#fff0bf' : '#e88a6c');
    // Horchgerät
    const size = q.r * 2 + 7; g.drawImage(kept('scale', size, size, (k) => scaleDisc(k, q.r)), q.x - q.r - 3, q.y - q.r - 3);
    const at = (a, r) => [q.x + Math.sin(a * RAD) * r, q.y - Math.cos(a * RAD) * r];
    // Eigener Bug und die notierten Peilungen als Marken am Rand
    for (const [n, c] of [[7, C.ink], [5, C.redLight]]) for (let i = -n; i <= n; i++) line(g, ...at(s.boat.heading, q.r - 6 - n), ...at(s.boat.heading + i * 57 / q.r, q.r + (n > 5 ? 2 : 1)), c);
    for (const n of s.heard || []) if (s.time - n.t < 900) { const p = at(n.a, q.r * 0.74); disc(g, ...p, 3, C.ink); disc(g, ...p, 2, n.fast ? C.redLight : C.lamp); }
    wheel(g, q.x, q.y, q.r, hand.a);
    const e = eyeAt(q); eye(g, e.x, e.y, e.r, glow(s, t));
    if (!q.wide && q.r > 60) phones(g, q.area.x + 33, q.area.y + q.area.h - 34);
    label(q.x, q.wide ? H - 13 : q.area.y + 15, I18N.T(status(s)), 'hydro');
    lamplight(g, W, H, kept('room', W, H), t, key ? [{ x: lx, y: ly, z: 14, r: 26, color: '#ff7a5c', power: 0.8 }] : []);
  }

  VIEWS.radio = draw;
  root.RADIO = { kit: { lamplight, plate, kept, cageLamp, books, notice, extinguisher, rope, wrenches }, hand, follow, unread, receive, form, wording, leaf, status, glow, layout, down, move, up, tap, turn };
  if (typeof module !== 'undefined') module.exports = root.RADIO;
})(globalThis);
