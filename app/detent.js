// Rasten für alles, was der Finger dreht oder schiebt: Lineal, Zirkel, Kompass, Handräder, Hebel und Ventile.
// Hier steht nur, wann etwas weiterspringt. Dass es klickt, meldet felt(), die Vibration dazu macht main.js.
(function (root) {
  // So weit (in Teilen einer Raste) muss es über die alte Stellung hinaus, damit es zwischen zwei Rasten nicht zittert
  const HOLD = 0.65, FINE = 0.3;
  let clicks = false;
  const hit = () => { clicks = true; };
  // true, wenn seit der letzten Frage etwas eingerastet ist
  function felt() { const was = clicks; clicks = false; return was; }
  // Nächste Raste zu v, alle size Einheiten. lo und hi sind die Anschläge
  const near = (v, size, lo = -Infinity, hi = Infinity) => Number(Math.min(hi, Math.max(lo, Math.round(v / size) * size)).toFixed(6)) + 0;
  // Neue Stellung, wenn held eingerastet ist und der Finger free verlangt
  function step(held, free, size, lo, hi) {
    if (Math.abs(free - held) <= HOLD * size) return held;
    const to = near(free, size, lo, hi);
    if (to !== held) hit();
    return to;
  }
  // Dasselbe für Winkel in vollen Grad, rundherum
  const degree = (held, free) => { const by = SIM.angleDiff(free, held), base = Math.round(held); if (Math.abs(by) <= HOLD) return held; hit(); return SIM.norm(Math.round(base + SIM.angleDiff(free, base))); };
  // Langsames Drehen ist untersetzt, zum genauen Einstellen. Schnelles folgt dem Finger. speed in Grad je Sekunde
  const gear = (speed) => FINE + (1 - FINE) * SIM.clamp((speed - 30) / 70, 0, 1);
  // Untersetzt drehen. grab: { finger, free, time }, finger: neue Richtung des Fingers. Liefert den gerasteten Winkel
  function rotate(grab, held, finger, time) {
    const by = SIM.angleDiff(finger, grab.finger), dt = (time - grab.time) / 1000;
    grab.free = SIM.norm(grab.free + by * (dt > 0 ? gear(Math.abs(by) / dt) : 1)); grab.finger = finger; grab.time = time;
    return degree(held, grab.free);
  }
  // Ventile und Handräder ohne Anzeige rasten alle 15°. Liefert, um wie viel sich das Rad nach by Grad am Finger wirklich dreht
  const COG = 15;
  function ratchet(grab, by) {
    grab.free = (grab.free || 0) + by;
    const old = grab.held || 0; grab.held = step(old, grab.free, COG);
    return grab.held - old;
  }

  root.DETENT = { hit, felt, near, step, degree, gear, rotate, ratchet };
  if (typeof module !== 'undefined') module.exports = root.DETENT;
})(globalThis);
