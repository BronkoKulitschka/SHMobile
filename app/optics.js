// Entfernungsmesser und Einstelltrommel an Periskop und Fernglas.
// Messen: Das Glas zeigt das Ziel doppelt. Der Spieler schiebt das zweite Bild hoch, bis dessen Wasserlinie auf der höchsten Mastspitze
// des ersten steht. Aus Masthöhe und Abstand der Bilder folgt die Entfernung. Je weiter weg, desto ungenauer.
// Einstellen: Die Trommel am linken Rand bestimmt, um welche Entfernung herum der nächste Torpedo zündet.
(function (root) {
  const DRUM = { w: 54, h: 122, gap: 12 }; // gap: Bildpunkte je Raste
  const FOOT = 24; // so hoch ist die Peilskala unten im Bild
  const START = 3200, NEAR = 200, FAR = 4500, GEAR = 0.4; // GEAR: Untersetzung beim Schieben, für ruhige Finger
  // id: Schiff, das gerade gemessen wird, far: angezeigte Entfernung, tall: Höhe seiner Mastspitze in Metern
  const hand = { id: null, far: START, tall: 0 };
  let grab = null;

  const measuring = () => hand.id !== null;
  const kindOf = (ship) => (ship.low ? 'mast' : SIM.defs[ship.id].kind);
  // Höchster Punkt über der Wasserlinie, wie in art.js gezeichnet
  const mast = (ship) => Math.max(...ART.SHIPS[kindOf(ship)].parts.map((q) => q[2] + q[3]));
  // Abstand der beiden Bilder in Bildpunkten
  const shift = (W) => (hand.tall * VIEWS.focal(W)) / hand.far;

  function start(s) {
    const ship = SIM.targetAt(s, VIEWS.scope.bearing);
    if (!ship) return false;
    Object.assign(hand, { id: ship.id, far: START, tall: mast(ship) });
    VIEWS.scope.zoom = 4; VIEWS.scope.bearing = SIM.bearing(s.boat, ship);
    return true;
  }
  function stop() { hand.id = null; grab = null; }
  // Das Ziel muss in Sicht bleiben, sonst endet die Messung. Liefert false, wenn sie gerade abgebrochen ist
  function check(s) {
    if (!measuring()) return true;
    const ship = s.ships.find((x) => x.id === hand.id);
    if (ship && ship.sunkAt === undefined && s.contacts[hand.id]?.seen && SIM.canLook(s)) { hand.tall = mast(ship); return true; }
    stop(); return false;
  }
  function take(s) { const q = measuring() ? SIM.noteRange(s, hand.id, hand.far) : null, id = hand.id; stop(); return q && { ...q, id }; }
  // Verschiebt das zweite Bild um dy Bildpunkte nach oben
  function lift(W, dy) { const f = hand.tall * VIEWS.focal(W); hand.far = SIM.clamp(f / Math.max(0.1, shift(W) + dy), NEAR, FAR); }

  // --- Trommel ---
  // Im schnellen Arcade-Stil, für Geschütze und wo nicht geschossen wird, gibt es sie nicht. Beim Messen ist sie aus dem Weg
  const hasDrum = (s) => !measuring() && s.arcade?.style !== 'fast' && CRAFT.of(s.boat.type).weapon !== 'gun' && SIM.canShoot(s) && s.setRange > 0;
  // Knöpfe am linken Rand halten sie frei: top ist deren Unterkante in Bildpunkten, gesetzt von main.js
  const room = { top: 0 };
  function drumAt(H) {
    const h = Math.max(60, Math.min(DRUM.h, H - FOOT - room.top)), y = SIM.clamp(H / 2 - h / 2, room.top, Math.max(room.top, H - FOOT - h));
    return { x: 6, y: Math.round(y), h: Math.round(h) };
  }
  const onDrum = (s, p, H) => { const d = drumAt(H); return hasDrum(s) && p.x < d.x + DRUM.w + 8 && p.y > d.y - 8 && p.y < d.y + d.h + 8; };

  function down(s, p, H) {
    grab = onDrum(s, p, H) ? { part: 'drum', y: p.y, from: s.setRange } : measuring() ? { part: 'image', y: p.y } : null;
    return !!grab;
  }
  // Liefert true, wenn die Trommel eine Raste weiter gesprungen ist
  function move(s, p, W) {
    if (grab?.part === 'image') { lift(W, (grab.y - p.y) * GEAR); grab.y = p.y; }
    if (grab?.part !== 'drum') return false;
    const before = s.setRange;
    return SIM.setRange(s, grab.from + ((p.y - grab.y) / DRUM.gap) * SIM.FUSE.step) !== before;
  }
  const holds = (part) => grab?.part === part;
  function up() { grab = null; }
  // Tippen auf die obere Hälfte stellt eine Raste weiter, auf die untere eine zurück
  function tap(s, p, H) {
    if (!onDrum(s, p, H)) return false;
    const d = drumAt(H); nudge(s, p.y < d.y + d.h / 2 ? 1 : -1); return true;
  }
  const nudge = (s, n) => SIM.setRange(s, s.setRange + n * SIM.FUSE.step);

  // --- Zeichnen ---
  let ghostLayer = null;
  // Zweites Bild des gemessenen Schiffs, durchscheinend. Ein beschädigtes Sehrohr lässt es wackeln
  function ghost(g, W, H, s, ship, x, base, k, aspect, t) {
    if (ship.id !== hand.id) return;
    if (!ghostLayer || ghostLayer.width !== W || ghostLayer.height !== H) ghostLayer = ART.layer(W, H);
    const q = ghostLayer.getContext('2d'), shake = SIM.isSurfaced(s) ? 0 : Math.sin(t * 7) * 4 * (s.damage?.scope || 0), y = Math.round(base) - shift(W) + shake, wide = Math.max(30, SIM.defs[ship.id].length * k * 0.7);
    q.clearRect(0, 0, W, H);
    ART.ship(q, kindOf(ship), ship.low ? 7 : SIM.defs[ship.id].length, x, y, k, aspect, t);
    g.globalAlpha = 0.62; g.drawImage(ghostLayer, 0, 0); g.globalAlpha = 1;
    ART.rect(g, x - wide, y + 1, wide * 2, 1, ART.C.ink); ART.rect(g, x - wide, y, wide * 2, 1, ART.C.lamp); // Wasserlinie des zweiten Bildes
  }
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

  root.OPTICS = { hand, measuring, mast, shift, start, stop, check, take, lift, down, move, up, tap, holds, nudge, hasDrum, drumAt, room, ghost, drum };
  if (typeof module !== 'undefined') module.exports = root.OPTICS;
})(globalThis);
