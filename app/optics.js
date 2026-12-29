// Zoomstufen und Einstelltrommel für Periskop und Fernglas. Die Trommel sitzt am linken Rand. Sie bestimmt, um welche Entfernung herum der nächste Torpedo zündet.
// Nach dem Messen stellt die Mannschaft sie ein (SIM.measure), der Spieler kann von Hand nachstellen.
(function (root) {
  const DRUM = { w: 54, h: 122, gap: 12 }; // gap: Bildpunkte je Raste
  const FOOT = 24; // so hoch ist die Peilskala unten im Bild
  let grab = null;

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

  // Im schnellen Arcade-Stil, für Geschütze und wo nicht geschossen wird, gibt es sie nicht.
  const hasDrum = (s) => s.arcade?.style !== 'fast' && CRAFT.of(s.boat.type).weapon !== 'gun' && SIM.canShoot(s) && s.setRange > 0;
  // Knöpfe am linken Rand halten sie frei: top ist deren Unterkante in Bildpunkten, gesetzt von main.js
  const room = { top: 0 };
  function drumAt(H) {
    const h = Math.max(60, Math.min(DRUM.h, H - FOOT - room.top)), y = SIM.clamp(H / 2 - h / 2, room.top, Math.max(room.top, H - FOOT - h));
    return { x: 6, y: Math.round(y), h: Math.round(h) };
  }
  const onDrum = (s, p, H) => { const d = drumAt(H); return hasDrum(s) && p.x < d.x + DRUM.w + 8 && p.y > d.y - 8 && p.y < d.y + d.h + 8; };

  function down(s, p, H) {
    grab = onDrum(s, p, H) ? { y: p.y, from: s.setRange } : null;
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
  // Tippen auf die obere Hälfte stellt eine Raste weiter, auf die untere eine zurück
  function tap(s, p, H) {
    if (!onDrum(s, p, H)) return false;
    const d = drumAt(H); nudge(s, p.y < d.y + d.h / 2 ? 1 : -1); return true;
  }
  const nudge = (s, n) => SIM.setRange(s, s.setRange + n * SIM.FUSE.step);

  function drum(g, W, H, s) {
    if (!hasDrum(s)) return;
    const { rect, text, C } = ART, { x, y, h } = drumAt(H), { w, gap } = DRUM, mid = Math.round(y + h / 2), { step, min, max } = SIM.FUSE;
    rect(g, x - 2, y - 2, w + 4, h + 4, C.ink); rect(g, x - 1, y - 1, w + 2, h + 2, '#8a6226'); rect(g, x, y, w, h, '#f3e8cf');
    for (let v = min; v <= max; v += step) {
      const at = Math.round(mid - ((v - s.setRange) / step) * gap);
      if (at < y + 3 || at > y + h - 4) continue;
      const main = v % 100 === 0;
      rect(g, x + w - (main ? 12 : 7), at, main ? 12 : 7, 1, '#2b2a22');
      if (main && at > y + 7 && at < y + h - 8) text(g, String(v), x + 20, at - 4, '#2b2a22', 2);
    }
    // Zu den Rändern dunkler, damit es rund aussieht
    [0.5, 0.32, 0.16].forEach((a, i) => { g.globalAlpha = a; rect(g, x, y + i * 9, w, 9, '#1a0c0c'); rect(g, x, y + h - (i + 1) * 9, w, 9, '#1a0c0c'); });
    g.globalAlpha = 1;
    rect(g, x, mid, 3, 1, C.red); rect(g, x + w - 14, mid, 14, 1, C.red); for (let i = 0; i < 5; i++) rect(g, x + w - 1 + i - 4, mid - i, 1, i * 2 + 1, C.red);
  }

  root.OPTICS = { zooms, fit, closer, pinch, down, move, up, tap, holds, nudge, hasDrum, drumAt, room, drum };
  if (typeof module !== 'undefined') module.exports = root.OPTICS;
})(globalThis);
