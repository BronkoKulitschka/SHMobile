// Zoomstufen, Entfernungsmesser und Einstelltrommel für Periskop und Fernglas. Die Trommel sitzt am linken Rand und ist beides zugleich:
// Zwei Linien liegen am Schiff im Fadenkreuz, eine an der Wasserlinie, eine so hoch, wie die Mastspitze in der eingestellten Entfernung wäre.
// Der Spieler dreht, bis die obere die Mastspitze berührt. Um diese Entfernung herum zündet auch der nächste Torpedo.
(function (root) {
  const unit = () => root.SCREEN?.unit || 1, DRUM = { get w() { return Math.round(54 * unit()); }, get h() { return Math.round(122 * unit()); }, get gap() { return Math.round(12 * unit()); } }; // gap: Bildpunkte je Raste, am Desktop feiner gezeichnet
  const FOOT = 24; // so hoch ist die Peilskala unten im Bild
  const TALL = 28.5; // mittlere Masthöhe in Metern, solange das Schiff nicht bestimmt ist. Damit liegt man höchstens 11 % daneben
  let grab = null; // id: Das Schiff, das beim Anfassen der Trommel im Fadenkreuz war, bleibt es bis zum Loslassen

  // Vergrößerungen. 1 ist der Blick ohne Vergrößerung, auf der Brücke also ohne Fernglas
  const ZOOMS = { scope: [1, 2, 4, 8], glasses: [1, 4, 7, 10] };
  const zooms = (surfaced) => (surfaced ? ZOOMS.glasses : ZOOMS.scope);
  const apart = (a, b) => Math.abs(Math.log(a / b));
  // Passende Stufe, etwa wenn das Boot auftaucht und das Fernglas andere Stufen hat als das Periskop
  const fit = (zoom, surfaced) => zooms(surfaced).reduce((best, z) => (apart(z, zoom) < apart(best, zoom) ? z : best));
  // by: 1 näher heran, -1 weiter weg
  function closer(zoom, by, surfaced) { const list = zooms(surfaced); return list[SIM.clamp(list.indexOf(fit(zoom, surfaced)) + by, 0, list.length - 1)]; }
  // Zwei Finger verlangen die Vergrößerung want. Gewechselt wird erst deutlich hinter der Mitte, damit es nicht hin und her springt
  function pinch(held, want, surfaced) { const to = fit(want, surfaced); return apart(to, want) < apart(held, want) - 0.12 ? to : held; }

  // Im schnellen Arcade-Stil und in Übungen ohne Messen gibt es sie nicht.
  const lesson = (s) => SIM.drillOf(s);
  const hasDrum = (s) => s.arcade?.style !== 'fast' && s.setRange > 0 && SIM.canLook(s) && (!s.drill || !!(lesson(s).torpedoes || lesson(s).unknown));

  // --- Messen ---
  // Das Schiff, an dem die Linien liegen: im Fadenkreuz a und im Bild. Mit bloßem Auge auf der Brücke gibt es keine
  function target(s, a) {
    const zoom = root.VIEWS.scope.zoom;
    if (!hasDrum(s) || (SIM.isSurfaced(s) && zoom === 1)) return null;
    if (grab?.id) return s.ships.find((x) => x.id === grab.id && x.sunkAt === undefined && s.contacts[x.id]?.seen) || null;
    const ship = SIM.targetAt(s, a);
    return ship && Math.abs(SIM.angleDiff(SIM.bearing(s.boat, ship), a)) < 14 / zoom + Math.atan(SIM.defs[ship.id].length / 2 / SIM.dist(s.boat, ship)) * 57.3 ? ship : null;
  }
  const mast = (kind) => Math.max(...ART.SHIPS[kind].parts.map((q) => q[2] + q[3]));
  // Masthöhe, mit der die Trommel rechnet: die des Schiffs, für das der Spieler es hält. Wer falsch bestimmt, misst also falsch
  function tall(s, ship) { const as = SIM.knownAs(s, ship.id); return ship.low ? mast('mast') : as ? mast(SIM.defs[as].kind) : TALL; }
  // Höhe der oberen Linie über der Wasserlinie in Bildpunkten, f: Brennweite
  const rise = (s, ship, f) => (tall(s, ship) * f) / s.setRange;
  // Gehört ins Bild der Außenwelt, damit die Linien mit dem Schiff schwanken. Ein beschädigtes Sehrohr lässt die obere zittern
  function lines(g, s, a, f, horizon, toX, t) {
    const ship = target(s, a);
    if (!ship) return;
    const { rect, C } = ART, d = SIM.dist(s.boat, ship), x = Math.round(toX(SIM.bearing(s.boat, ship))), half = Math.max(46, Math.round((SIM.defs[ship.id].length * f * 0.6) / d));
    const shake = SIM.isSurfaced(s) ? 0 : Math.sin(t * 7) * 4 * (s.damage?.scope || 0), base = Math.round(horizon + 1 + (5 / d) * f), top = Math.round(base - rise(s, ship, f) + shake);
    for (const y of [base, top]) { rect(g, x - half, y - 1, half * 2, 3, C.ink); rect(g, x - half, y, half * 2, 1, C.lamp); }
  }
  // Knöpfe am linken Rand halten sie frei: top ist deren Unterkante in Bildpunkten, gesetzt von main.js
  const room = { top: 0 };
  function drumAt(H) {
    const h = Math.max(60, Math.min(DRUM.h, H - FOOT - room.top)), y = SIM.clamp(H / 2 - h / 2, room.top, Math.max(room.top, H - FOOT - h));
    return { x: 6, y: Math.round(y), h: Math.round(h) };
  }
  const onDrum = (s, p, H) => { const d = drumAt(H); return hasDrum(s) && p.x < d.x + DRUM.w + 8 && p.y > d.y - 8 && p.y < d.y + d.h + 8; };

  function down(s, p, H, a) {
    grab = null;
    if (onDrum(s, p, H)) grab = { y: p.y, from: s.setRange, id: target(s, a)?.id };
    return !!grab;
  }
  // Liefert true, wenn die Trommel eine Raste weiter gesprungen ist
  function move(s, p) {
    if (!grab) return false;
    const before = s.setRange;
    return SIM.setRange(s, DETENT.step(before, grab.from + ((p.y - grab.y) / DRUM.gap) * SIM.FUSE.step, SIM.FUSE.step, SIM.FUSE.min, SIM.FUSE.max)) !== before;
  }
  const holds = () => !!grab;
  function up() { grab = null; }
  // Tippen über dem roten Zeiger stellt eine Raste weiter, darunter eine zurück. Auf dem Zeiger bleibt sie stehen, so lässt sich noch einmal notieren
  function tap(s, p, H) {
    if (!onDrum(s, p, H)) return false;
    const d = drumAt(H), off = d.y + d.h / 2 - p.y; if (Math.abs(off) > DRUM.gap) nudge(s, Math.sign(off)); return true;
  }
  const nudge = (s, n) => SIM.setRange(s, s.setRange + n * SIM.FUSE.step);

  function drum(g, W, H, s) {
    if (!hasDrum(s)) return;
    const { rect, text, C } = ART, { x, y, h } = drumAt(H), { w, gap } = DRUM, mid = Math.round(y + h / 2), { step, min, max } = SIM.FUSE, u = unit(), n = (v) => Math.round(v * u), size = Math.round(2 * u);
    if (s.drill && lesson(s).steps[s.drill.step]?.drum && Math.floor(performance.now() / 500) % 2 === 0) rect(g, x - 5, y - 5, w + 10, h + 10, C.lamp); // Darum geht es gerade
    rect(g, x - 2, y - 2, w + 4, h + 4, C.ink); rect(g, x - 1, y - 1, w + 2, h + 2, '#8a6226'); rect(g, x, y, w, h, '#f3e8cf');
    for (let v = min; v <= max; v += step) {
      const at = Math.round(mid - ((v - s.setRange) / step) * gap);
      if (at < y + 3 || at > y + h - 4) continue;
      const main = v % 100 === 0;
      rect(g, x + w - n(main ? 12 : 7), at, n(main ? 12 : 7), size >> 1, '#2b2a22');
      if (main && at > y + n(7) && at < y + h - n(8)) text(g, String(v), x + n(20), at - size * 2, '#2b2a22', size);
    }
    // Zu den Rändern dunkler, damit es rund aussieht
    [0.5, 0.32, 0.16].forEach((a, i) => { g.globalAlpha = a; rect(g, x, y + i * n(9), w, n(9), '#1a0c0c'); rect(g, x, y + h - (i + 1) * n(9), w, n(9), '#1a0c0c'); });
    g.globalAlpha = 1;
    rect(g, x, mid, 3, 1, C.red); rect(g, x + w - n(14), mid, n(14), 1, C.red); for (let i = 0, a = n(5); i < a; i++) rect(g, x + w - a + i, mid - i, 1, i * 2 + 1, C.red);
  }

  root.OPTICS = { zooms, fit, closer, pinch, down, move, up, tap, holds, nudge, hasDrum, drumAt, room, target, tall, rise, lines, drum };
  if (typeof module !== 'undefined') module.exports = root.OPTICS;
})(globalThis);
