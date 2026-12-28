// Alle steuerbaren Boote und Schiffe mit ihren Eigenschaften. Alle Zahlen sind erfundene Spielwerte.
// Faktoren beziehen sich auf das Standardboot (1 = gleich).
(function (root) {
  // speed, dive: Fahrt oben und getaucht. turn: Wendigkeit. battery: Ausdauer. noise: Geräusch. profile: wie weit man es sieht.
  // plane: hat ein Suchflugzeug an Bord.
  // ammo, reload, refill: Vorrat, Ladezeit und Nachschub der gezielten Waffe. hull: Rumpfpunkte.
  // tubes: Rohre im Torpedoraum, quiet: so viele Torpedos des Vorrats sind leise. Ohne Torpedoraum (tubes: 0) lädt die Besatzung von selbst nach.
  const base = { surface: false, weapon: 'torpedo', length: 80, speed: 1, dive: 1, turn: 1, battery: 1, noise: 1, profile: 1, ammo: 6, arcadeAmmo: 4, reload: 12, refill: 40, tubes: 3, quiet: 2, hull: 6, bombs: 0, plane: false, sonar: {} };
  const TYPES = {
    small: { ...base, name: { de: 'Küstenboot', en: 'Coastal boat' }, length: 55, speed: 0.95, dive: 1.2, turn: 1.6, battery: 0.8, noise: 0.65, profile: 0.75, ammo: 4, arcadeAmmo: 2, tubes: 2, quiet: 1, hull: 4 },
    standard: { ...base, name: { de: 'Standardboot', en: 'Standard boat' } },
    cruiser: { ...base, name: { de: 'U-Kreuzer', en: 'Cruiser sub' }, length: 105, speed: 1.2, dive: 0.95, turn: 0.75, battery: 1.4, noise: 1.25, profile: 1.35, ammo: 8, arcadeAmmo: 4, reload: 15, refill: 32, tubes: 4, quiet: 3, hull: 6 },
    speedboat: { ...base, surface: true, tubes: 0, name: { de: 'Schnellboot', en: 'Speedboat' }, length: 45, speed: 1.4, turn: 2.4, noise: 0.8, profile: 0.75, arcadeAmmo: 4, reload: 7, refill: 24, hull: 6, bombs: 2, bombRefill: 60 },
    corvette: { ...base, surface: true, plane: true, tubes: 0, name: { de: 'Korvette', en: 'Corvette' }, weapon: 'gun', length: 85, speed: 1, turn: 1.6, arcadeAmmo: 6, reload: 8, refill: 12, hull: 8, bombs: 6, bombRefill: 25, sonar: { wait: 50, near: 0.1 } },
    trawler: { ...base, surface: true, plane: true, tubes: 0, name: { de: 'Fischkutter', en: 'Trawler' }, weapon: 'gun', length: 60, speed: 0.95, turn: 1.8, noise: 0.6, profile: 0.75, arcadeAmmo: 4, reload: 10, refill: 14, hull: 7, bombs: 4, bombRefill: 30, listen: true, sonar: { near: 0.14 } },
  };
  const ids = Object.keys(TYPES);
  const has = (type) => typeof type === 'string' && ids.includes(type);
  root.CRAFT = { TYPES, ids, submarines: ids.filter((id) => !TYPES[id].surface), has, of: (type) => TYPES[has(type) ? type : 'standard'] };
  if (typeof module !== 'undefined') module.exports = root.CRAFT;
})(globalThis);
