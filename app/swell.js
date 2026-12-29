// Seegang: Wie stark Blick und Horizont schwanken. Die Stufe steht im Einsatz (plan.swell), siehe SIM.swell: 0 ruhig, 1 bewegt, 2 stürmisch.
// Ohne Darstellung. Zeit in Sekunden, Winkel in Grad, heave in Bildpunkten.
(function (root) {
  const RAD = Math.PI / 180;
  // Größte Ausschläge je Stufe auf der Brücke. yaw: seitlich, roll: Neigung des Horizonts, heave: auf und ab
  const LEVELS = [{ yaw: 0.12, roll: 0.5, heave: 5 }, { yaw: 0.9, roll: 2.4, heave: 7 }, { yaw: 2, roll: 5.2, heave: 11 }];
  const BELOW = 0.45; // Auf Periskoptiefe ist es ruhiger
  const MOST = 10; // ab dieser Vergrößerung wächst das Schwanken im Bild nicht mehr
  const STILL = Object.freeze({ yaw: 0, roll: 0, heave: 0 });

  // Vergrößert schwankt das Bild stärker, aber nur mit der Wurzel. Sonst ließe sich bei starkem Zoom kein Ziel mehr halten.
  const calm = (zoom) => (zoom > MOST ? zoom / Math.sqrt(MOST) : Math.sqrt(Math.max(1, zoom)));
  function at(level, surfaced, zoom, t) {
    const q = LEVELS[level], k = surfaced ? 1 : BELOW;
    return {
      yaw: q.yaw * k / calm(zoom) * (0.68 * Math.sin(t * 0.53) + 0.32 * Math.sin(t * 0.91 + 2.2)),
      roll: q.roll * k * (0.7 * Math.sin(t * 0.62 + 0.9) + 0.3 * Math.sin(t * 1.07 + 0.8)),
      heave: q.heave * k * (0.8 * Math.sin(t * 0.9) + 0.2 * Math.sin(t * 1.43)),
    };
  }
  // So viel muss rund um das Bild mitgezeichnet werden, damit beim Schwanken keine Lücken entstehen.
  // focal: Brennweite ohne Vergrößerung. Alle Vergrößerungen bekommen denselben Rand, damit beim Zoomen nicht alles neu entsteht.
  function margin(level, W, focal, zoomed) {
    const q = LEVELS[level], zoom = zoomed ? MOST : 1;
    return { x: Math.ceil(Math.tan(q.yaw / calm(zoom) * RAD) * focal * zoom) + 2, y: Math.ceil(q.heave + Math.tan(q.roll * RAD) * W / 2) + 2 };
  }
  root.SWELL = { LEVELS, STILL, at, margin };
  if (typeof module !== 'undefined') module.exports = root.SWELL;
})(globalThis);
