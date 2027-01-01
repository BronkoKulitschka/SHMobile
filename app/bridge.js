// Brücke im Turm: das Schanzkleid ringsum, das Fernglas auf seinem Rand und das Drehrad für die Vergrößerung.
// Der Turm gehört zum Boot. Beim Umsehen zieht er also vorbei wie das Vorschiff, nur das Fernglas bleibt in Reichweite.
(function (root) {
  const RAD = Math.PI / 180, TAKE = { w: 54, h: 46 }, unit = () => root.SCREEN?.unit || 1, WHEEL = { get w() { return Math.round(38 * unit()); }, get h() { return Math.round(92 * unit()); }, get gap() { return Math.round(28 * unit()); } }; // gap: Bildpunkte je Raste
  const room = { top: 0 }; // Unterkante der Knöpfe am rechten Rand, gesetzt von main.js
  let grab = null, turn = 0, turnedAt = 0;

  // --- Turm ---
  const smooth = (v) => { const q = Math.min(1, Math.max(0, v)); return q * q * (3 - 2 * q); };
  // Oberkante des Schanzkleids in Bildpunkten. rel: Richtung zum Bug, off: Abstand von der Blickmitte, beides in Grad.
  // Der Turm ist längs etwas gestreckt, vorn steht der Rand als Windabweiser höher.
  const dropOf = (H) => H / 2 - Math.min(68, Math.max(42, H * 0.24));
  function rim(H, rel, off) {
    return Math.round(H / 2 + dropOf(H) * 1.03 / ((1 + 0.03 * Math.cos(2 * rel * RAD)) * Math.cos(off * RAD)) - 5 * smooth((58 - Math.abs(rel)) / 22));
  }
  // Tiefer liegt die Oberkante in keiner Richtung. off: Winkel von der Blickmitte zum Bildrand
  const lowest = (H, off) => Math.ceil(H / 2 + dropOf(H) * 1.03 / (0.97 * Math.cos(off * RAD))) + 1;
  // Bis hierher reicht das eigene Deck, darunter verdeckt es das Schanzkleid
  const deckAt = (H) => rim(H, 0, 0) + 12;
  const STANDS = [163, 199]; // Sehrohrböcke hinter dem Wachstand
  // view: { bearing, heading, f, toX, sun, ship }. sun: Peilung von Sonne oder Mond
  function tower(g, W, H, view) {
    const { rect, disc, line, shade, C } = ART, { bearing, heading, f, toX, ship } = view;
    const wall = ship ? '#5d6f72' : C.hullDark, cap = ship ? '#a08a5b' : C.hull, mid = W / 2;
    const facing = (a) => SIM.angleDiff(heading + a, bearing), seen = (a, more = 0) => Math.abs(facing(a)) < Math.atan(mid / f) / RAD + 4 + more;
    const spot = (a) => ({ x: Math.round(toX(heading + a)), y: rim(H, SIM.angleDiff(a, 0), facing(a)) });
    if (!ship) for (const [i, a] of STANDS.entries()) if (seen(a)) { // enden unter dem Horizont, damit sie kein Ziel verdecken
      const { x, y } = spot(a), w = i ? 7 : 10, top = Math.round(H / 2) + (i ? 14 : 7);
      rect(g, x - w - 1, top, w * 2 + 2, y - top + 3, C.ink); rect(g, x - w, top + 1, w * 2, y - top + 2, C.hullDark);
      rect(g, x - w + 1, top + 1, 3, y - top + 2, C.hullLight); rect(g, x + w - 4, top + 1, 4, y - top + 2, shade(C.hullDark, -0.35));
      for (let q = top + 9; q < y; q += 15) { rect(g, x - w - 1, q, w * 2 + 2, 3, C.ink); rect(g, x - w, q, w * 2, 1, C.hullLight); }
      rect(g, x - w + 3, top - 4, w * 2 - 6, 5, C.ink); rect(g, x - w + 4, top - 3, w * 2 - 8, 3, '#c08a3e'); // Stopfbuchse aus Messing
    }
    // Wand spaltenweise, Spalten mit gleicher Höhe und gleichem Licht am Stück
    const at = (x) => {
      const off = Math.atan((x + 0.5 - mid) / f) / RAD, a = SIM.angleDiff(bearing + off, heading);
      return { y: rim(H, a, off), lit: Math.round(-2 * Math.cos((heading + a - view.sun) * RAD)) / 2 }; // Die Innenwand gegenüber der Sonne liegt im Licht
    };
    for (let x = 0, from = 0, now = at(0); x < W; x++) {
      const next = x + 1 < W ? at(x + 1) : null;
      if (next && next.y === now.y && next.lit === now.lit) continue;
      const w = x + 1 - from, { y, lit } = now, c = shade(wall, lit > 0 ? lit * 0.12 : lit * 0.22);
      rect(g, from, y, w, H - y, c); rect(g, from, y - 1, w, 1, C.ink);
      rect(g, from, y, w, 4, shade(cap, lit * 0.12)); rect(g, from, y, w, 1, shade(cap, 0.4)); rect(g, from, y + 4, w, 1, C.ink);
      rect(g, from, y + 5, w, 3, shade(c, -0.3)); rect(g, from, y + 17, w, 2, shade(c, 0.18)); rect(g, from, y + 19, w, 1, shade(c, -0.35));
      from = x + 1; now = next;
    }
    // Spanten und Nieten sitzen fest am Turm, daran sieht man die Drehung
    for (let a = -180; a < 180; a += 4) if (seen(a)) {
      const { x, y } = spot(a);
      if (a % 16) rect(g, x, y + 10, 1, 1, shade(wall, 0.35));
      else { rect(g, x - 2, y + 5, 5, H - y, shade(wall, -0.4)); rect(g, x - 2, y + 5, 3, H - y, shade(wall, 0.12)); rect(g, x - 2, y + 5, 1, H - y, shade(wall, 0.35)); }
    }
    for (const [a, c] of [[-66, C.red], [66, '#3f9a68']]) if (seen(a)) { // Positionslichter: rot an Backbord, grün an Steuerbord
      const { x, y } = spot(a); rect(g, x - 7, y - 10, 14, 11, C.ink); rect(g, x - 6, y - 9, 12, 9, C.hullDark); rect(g, x - 4, y - 8, 8, 7, c); rect(g, x - 3, y - 7, 2, 3, shade(c, 0.6)); rect(g, x - 8, y - 12, 16, 2, C.ink);
    }
    for (const a of [112, -124]) if (seen(a)) { // Rettungsring
      const { x, y } = spot(a), by = y + 5; disc(g, x, by, 12, C.ink); disc(g, x, by, 11, C.bone);
      for (const [dx, dy] of [[-10, -2], [6, -2], [-2, -10], [-2, 6]]) rect(g, x + dx, by + dy, 5, 5, C.red);
      disc(g, x, by, 6, C.ink); disc(g, x, by, 5, wall);
    }
    if (seen(38)) { // Sprachrohr zur Zentrale
      const { x, y } = spot(38); rect(g, x - 3, y - 9, 7, H - y + 9, C.ink); rect(g, x - 2, y - 9, 5, H - y + 9, '#c08a3e'); rect(g, x - 1, y - 9, 1, H - y + 9, '#f0cc84');
      rect(g, x - 7, y - 15, 15, 3, C.ink); for (let i = 0; i < 5; i++) { rect(g, x - 6 + i, y - 13 + i, 13 - 2 * i, 1, '#d9a850'); } rect(g, x - 6, y - 14, 13, 2, '#5a3a1a'); rect(g, x - 6, y - 15, 13, 1, '#f0cc84');
    }
    if (seen(-17)) { // Tochterkompass zeigt den eigenen Kurs
      const { x, y } = spot(-17), cy = y - 8; rect(g, x - 5, y, 10, H - y, C.ink); rect(g, x - 4, y, 8, H - y, C.hullDark); rect(g, x - 4, y, 2, H - y, C.hullLight);
      disc(g, x, cy, 12, C.ink); disc(g, x, cy, 11, '#8a6226'); disc(g, x - 1, cy - 1, 10, '#d9a850'); disc(g, x, cy, 9, C.ink); disc(g, x, cy, 8, C.bone);
      for (let a = 0; a < 360; a += 45) rect(g, x + Math.sin((a - heading) * RAD) * 7, cy - Math.cos((a - heading) * RAD) * 7, 1, 1, C.ink);
      const nx = -Math.sin(heading * RAD), ny = -Math.cos(heading * RAD); line(g, x, cy, x - nx * 5, cy - ny * 5, C.ink); line(g, x, cy, x + nx * 5, cy + ny * 5, C.red); rect(g, x, cy - 10, 1, 3, C.red);
    }
  }

  // --- Fernglas auf dem Rand ---
  // Im schnellen Arcade-Stil schaut man nur mit bloßem Auge
  const ready = (s) => SIM.isSurfaced(s) && s.arcade?.style !== 'fast';
  const inHand = (s, zoom) => ready(s) && zoom > 1;
  function takeAt(W, H, s, bearing) {
    const x = W - TAKE.w - 8, off = Math.atan((x + TAKE.w / 2 - W / 2) / VIEWS.focal(W)) / RAD;
    return { x, y: rim(H, SIM.angleDiff(bearing + off, s.boat.heading), off) + 3 - TAKE.h, ...TAKE };
  }
  function glasses(g, { x, y, w, h }) {
    const { rect, disc, C } = ART, mid = x + w / 2, INK = '#0b181b', D = '#0f2024', M = '#1c3a3f', L = '#2c4a4c', HI = '#5e7a74', BRASS = '#c08a3e';
    const tube = (cx, top, high, r0, r1) => { for (let i = 0; i < high; i++) { const r = Math.round(r0 + (r1 - r0) * i / high); rect(g, cx - r - 1, top + i, r * 2 + 2, 1, INK); rect(g, cx - r, top + i, r * 2, 1, M); rect(g, cx - r + 1, top + i, Math.max(2, r * 0.4), 1, L); rect(g, cx - r + 2, top + i, 1, 1, HI); rect(g, cx + r - 3, top + i, 3, 1, D); } };
    // Der Trageriemen hängt über die Innenwand
    for (let i = 0; i <= 60; i++) { const q = i / 60, sx = x + 1 + q * (w - 3), sy = y + 17 + Math.sin(q * Math.PI) * 45; rect(g, sx - 1, sy, 4, 2, INK); rect(g, sx, sy, 2, 1, '#8a5a34'); }
    rect(g, mid - 6, y + 18, 12, 5, INK); rect(g, mid - 6, y + 19, 12, 3, L); rect(g, mid - 6, y + 31, 12, 4, INK); rect(g, mid - 6, y + 32, 12, 2, M); // Brücke zwischen den Rohren
    for (const side of [-1, 1]) {
      const cx = mid + side * 14;
      tube(cx - side * 2, y + 1, 12, 6, 5); rect(g, cx - side * 2 - 7, y, 14, 4, INK); rect(g, cx - side * 2 - 6, y + 1, 12, 2, L); // Okular mit Augenmuschel
      tube(cx, y + 12, 13, 11, 11); rect(g, cx - 11, y + 12, 22, 1, HI); // Prismengehäuse
      tube(cx, y + 25, h - 25, 9, 11); rect(g, cx - 11, y + h - 5, 22, 1, BRASS); rect(g, cx - 12, y + h - 1, 24, 1, INK);
      disc(g, cx + side * 9, y + 17, 2, INK); disc(g, cx + side * 9, y + 17, 1, BRASS); // Öse für den Riemen
    }
    rect(g, mid - 4, y + 9, 8, 26, INK); for (let i = 0; i < 9; i++) rect(g, mid - 3, y + 10 + i, 6, 1, i % 2 ? D : HI); // Mitteltrieb
    rect(g, mid - 2, y + 20, 4, 14, M); rect(g, mid - 2, y + 20, 1, 14, HI); disc(g, mid, y + 27, 2, BRASS);
  }

  // --- Blick durchs Fernglas: Drehrad am rechten Rohr ---
  // Zwei Bildkreise: Radius r, Abstand off der Mitten von der Bildmitte
  function lens(W, H) { const r = Math.min(W * 0.37, H / 2 - 5); return { r, off: Math.min(r * 0.62, W / 2 - 3 - r) }; }
  const stops = () => OPTICS.zooms(true).slice(1);
  function wheelAt(W, H) {
    const q = lens(W, H), h = Math.round(Math.max(64, Math.min(WHEEL.h, H - 24 - room.top)));
    return { x: Math.round(Math.min(W - WHEEL.w - 4, W / 2 + q.off + q.r - 12)), y: Math.round(SIM.clamp(H / 2 - h / 2, room.top, Math.max(room.top, H - 24 - h))), w: WHEEL.w, h };
  }
  const within = (p, q, more) => p.x > q.x - more && p.x < q.x + q.w + more && p.y > q.y - more && p.y < q.y + q.h + more;
  // Links die Zahlen, rechts der geriffelte Griff. Oben kommt die stärkere Vergrößerung
  function wheel(g, W, H, zoom, t) {
    const { rect, text, C } = ART, { x, y, w, h } = wheelAt(W, H), list = stops(), to = Math.max(0, list.indexOf(zoom)), dt = t - turnedAt, mid = y + Math.round(h / 2);
    turnedAt = t; turn = dt > 0 && dt < 0.3 ? turn + (to - turn) * Math.min(1, dt * 14) : to;
    const n = (v) => Math.round(v * unit()), size = Math.round(2 * unit()), band = n(24), half = h / 2, round = (d) => Math.sin(d / half * 1.15) / Math.sin(1.15) * half; // Rundung: außen rücken die Striche zusammen
    rect(g, x - 2, y - 2, w + 4, h + 4, C.ink); rect(g, x - 1, y - 1, w + 2, h + 2, '#8a6226'); rect(g, x, y, band, h, '#f3e8cf'); rect(g, x + band, y, w - band, h, '#1c3a3f');
    for (let i = -12; i <= 12; i++) {
      const d = i * 7 + ((turn * WHEEL.gap) % 7); if (Math.abs(d) >= half) continue;
      const at = Math.round(mid + round(d)); if (at < y || at > y + h - 3) continue;
      rect(g, x + band + 1, at, w - band - 2, 2, '#5e7a74'); rect(g, x + band + 1, at + 2, w - band - 2, 1, '#0b181b');
    }
    list.forEach((z, i) => {
      const d = (turn - i) * WHEEL.gap; if (Math.abs(d) >= half - 6) return;
      const at = Math.round(mid + round(d)); if (at < y + n(7) || at > y + h - n(8)) return;
      text(g, String(z), x + n(10), at - size * 2, '#2b2a22', size); rect(g, x + band - n(4), at, n(4), 1, '#2b2a22');
    });
    [0.5, 0.3, 0.14].forEach((a, i) => { g.globalAlpha = a; rect(g, x, y + i * n(6), w, n(6), '#0a1214'); rect(g, x, y + h - (i + 1) * n(6), w, n(6), '#0a1214'); });
    g.globalAlpha = 1; rect(g, x + band, y, 1, h, C.ink);
    for (let i = 0, a = n(5); i < a; i++) rect(g, x + band - 1 - i, mid - a + 1 + i, 1, (a - i) * 2 - 1, C.red);
  }

  // Anfassen: s Spielstand, p Finger, zoom jetzige Vergrößerung
  function down(s, p, W, H, zoom) {
    grab = inHand(s, zoom) && within(p, wheelAt(W, H), 7) ? { y: p.y, from: Math.max(0, stops().indexOf(zoom)) } : null;
    return !!grab;
  }
  // Neue Vergrößerung beim Drehen
  function move(p, zoom) {
    if (!grab) return zoom;
    const list = stops(); return list[DETENT.step(Math.max(0, list.indexOf(zoom)), grab.from + (p.y - grab.y) / WHEEL.gap, 1, 0, list.length - 1)];
  }
  const holds = () => !!grab;
  function up() { grab = null; }
  // Tippen: 'take' nimmt das Fernglas, eine Zahl ist die neue Vergrößerung am Rad, null heißt daneben
  function tap(s, p, W, H, zoom, bearing) {
    if (!ready(s)) return null;
    if (zoom <= 1) return within(p, takeAt(W, H, s, bearing), 5) ? 'take' : null;
    const q = wheelAt(W, H), list = stops();
    return within(p, q, 7) ? list[SIM.clamp(list.indexOf(zoom) + (p.y < q.y + q.h / 2 ? 1 : -1), 0, list.length - 1)] : null;
  }

  root.BRIDGE = { room, rim, lowest, deckAt, tower, ready, inHand, takeAt, glasses, lens, wheelAt, wheel, down, move, up, holds, tap };
  if (typeof module !== 'undefined') module.exports = root.BRIDGE;
})(globalThis);
