// Baukasten für die Schiffe (Kitbashing): Jedes Schiff ist eine kurze Liste gemeinsamer Bauteile. Gezeichnet werden sie in art.js.
// Bauteile sind in Metern gebaut, dasselbe Teil ist also auf jedem Schiff gleich groß. Ein neues Schiff braucht nur einen Eintrag in FLEET.
(function (root) {
  const BONE = '#ead9b0', CREAM = '#f3e3bd', WHITE = '#fff3d0', ROOF = '#8a5a3c', WOOD = '#6b5236', DARK = '#2a2f30', POLE = '#4b4b4f', LAMP = '#ffd27a', PALE = '#f3e8cf', BAND = '#e2cd9a';
  const IRON = '#7b8a85', BOATS = '#e8dcc0', RAIL = '#c3b795';
  const NAVY = { house: ['#82949a', '#93a4a6', '#b6c4ba'], roof: '#39484b', pole: '#39484b', boat: BOATS, vent: '#6d7f84', rail: '#c3cfc6' };
  const PAINT = { house: [BONE, CREAM, WHITE], roof: ROOF, pole: WOOD, boat: BOATS, vent: '#c9b98e', rail: RAIL };

  // Jedes Teil liefert [Abstand zur Mitte m, Breite m, Unterkante m, Höhe m, Farbe, Art], Höhen ab der Stelle, auf der es steht.
  // p: Farben des Schiffs. Art siehe part in art.js, d: Kleinteil, erst von nahem zu sehen
  const tiers = (p, list) => list.flatMap(([dx, w, y, h], i) => [[dx, w, y, h, p.house[p.house.length - list.length + i] || p.house[0], 'h'], [dx, w + 1.4, y + h, 0.6, i === list.length - 1 ? p.roof : p.house[2]]]);
  const wings = (p, x, w, y) => [[x, w, y - 0.6, 0.6, p.roof], [x, w, y, 1, p.house[1]]]; // Brückennock: offener Balkon zu beiden Seiten
  const KIT = {
    // Brücken und Deckshäuser. aerial: Höhe des Funkmasts auf dem Dach
    bridgeS: (p, aerial = 6) => [...tiers(p, [[0, 10.5, 0, 4.4], [0.4, 8.5, 5, 3.6]]), ...wings(p, 0.4, 12.5, 5), [0.4, 0.8, 9.2, aerial, POLE], [3.4, 0.9, 9.2, 1.2, LAMP, 'd']],
    bridgeM: (p, aerial = 6) => [...tiers(p, [[0, 16, 0, 4.4], [0.5, 13, 5, 3.6], [1.5, 9.5, 9.2, 3.4]]), ...wings(p, 1.5, 13.5, 9.2), [1, 0.8, 13.2, aerial, POLE], [4.6, 0.9, 13.2, 1.2, LAMP, 'd'], [-5.5, 4, 9.2, 1.1, p.rail, 'r']],
    bridgeL: (p, aerial = 6) => [...tiers(p, [[0, 20, 0, 4.4], [0, 16.5, 5, 3.6], [1.8, 10.5, 9.2, 3.4]]), ...wings(p, 1.8, 15, 9.2), [1.8, 0.8, 13.2, aerial, POLE], [5.4, 0.9, 13.2, 1.2, LAMP, 'd'], [-7, 4, 9.2, 1.1, p.rail, 'r'], [-9, 2, 5, 1.1, p.rail, 'r']],
    bridgeWar: (p) => [...tiers(p, [[0, 12.5, 0, 3.5], [0, 10, 3.6, 3.4], [0.4, 7, 7.1, 3.1]]), ...wings(p, 0.4, 10, 7.1), [0.2, 2.2, 10.8, 1.8, LAMP], [-2.4, 3.4, 10.8, 1.1, p.rail, 'r']],
    house: (p, wide = 13) => [...tiers({ ...p, house: [p.house[0]] }, [[0, wide, 0, 4.2]]), [0, wide, 4.8, 1.1, p.rail, 'r']],
    // Kajütdeck für Fahrgäste, beliebig lang
    saloon: (p, wide, tier = 0) => [[0, wide, 0, 3.6, p.house[tier], 'h'], [0, wide + 2, 3.6, 0.6, tier ? p.roof : '#fff8e2'], [0, wide, 4.2, 1.1, p.rail, 'r']],
    // Schornsteine: Rohr, Ring, schwarze Kappe, Dampfpfeife. Sie dürfen im Deckshaus stecken, wenn sie vorher in der Liste stehen
    slim: (p, color, high = 13, band = BAND) => stack(3.8, high, color, band),
    stout: (p, color, high = 13, band = BAND) => stack(6, high, color, band),
    wide: (p, color, high = 10.4, band = BAND) => stack(8.8, high, color, band),
    // Masten und Ladegeschirr. high: ganze Höhe
    mast: (p, high, wood = p.pole) => [[0, 1.2, 0, high, wood], [0, 9, high - 4, 0.9, wood], [0, 2.2, high - 7, 0.8, wood, 'd'], [0, 2.8, 0, 2.6, IRON, 'k']],
    cargoMast: (p, high) => [...KIT.mast(p, high), [-3.4, 1.8, 0, 1.6, IRON, 'd'], [3.4, 1.8, 0, 1.6, IRON, 'd']],
    warMast: (p, high) => [[0, 0.9, 0, high, p.pole], [0, 6.4, high * 0.58, 0.8, p.pole], [0, 4, high * 0.76, 0.6, p.pole, 'd'], [0, 2.6, high - 5.4, 1.6, '#8a9b98']],
    // Deck
    hatch: (p, color = '#a08a5b', wide = 9) => [[0, wide, 0, 1.6, IRON, 'k'], [0, wide - 0.8, 1.6, 0.9, color]],
    crates: () => [[-2.4, 4.2, 0, 2.6, '#b5654a', 'k'], [2, 3.8, 0, 2.2, '#55776f', 'k']],
    timber: (p, wide = 28) => [[0, wide, 0, 3.4, '#b98a4e', 'k'], [0, wide, 3.4, 3.2, '#d2a765', 'k'], [0, wide - 4, 6.6, 2.6, '#b98a4e', 'k'], ...[-0.44, -0.15, 0.15, 0.44].map((u) => [u * wide, 0.6, 0, 7.6, WOOD])],
    pipes: (p, wide) => [[0, wide, 1.8, 0.8, '#b98270'], [0, wide, 3.2, 0.5, '#d2a58e', 'r'], ...[-0.38, -0.13, 0.13, 0.38].map((u) => [u * wide, 1.2, 0, 1.8, '#8f5a4c'])],
    valve: (p, color = '#c9553f') => [[0, 1.4, 0, 3.6, color], [0, 2.6, 3.6, 0.7, color, 'd']],
    vent: (p) => [[0, 0.9, 0, 2.4, p.vent, 'd'], [0.4, 1.8, 2.4, 1.5, p.vent, 'd'], [1.1, 0.6, 2.7, 0.9, '#a5382b', 'd']],
    boat: (p) => [[0, 5, 0.2, 2, p.boat, 'b']],
    winch: () => [[0, 2.4, 0, 1.6, IRON]],
    rail: (p, wide = 12) => [[0, wide, 0, 1.5, p.rail, 'r']],
    // Bewaffnung. aft: Rohr nach achtern
    gun: (p, aft) => [[0, 3, 0, 1, p.roof], [0, 4.8, 0.8, 2.6, p.house[0], aft ? 'a' : 'g']],
    platform: (p) => [[0, 7, 0, 2.6, p.house[0], 'h']],
    charges: (p) => [[0, 6, 0, 0.8, p.roof], ...[-2, 0, 2].map((x) => [x, 1.5, 0.8, 1.4, '#4d5a5c', 'k'])],
    tubes: () => [[0, 6, 0, 1, '#39484b'], [0, 7.4, 1, 1.5, '#4d6066', 'k']],
    light: () => [[0, 0.8, 0, 1.4, POLE], [0, 2, 1.4, 1.6, LAMP]],
  };
  const stack = (w, h, color, band) => [[0, w, 0, h - 2.2, color, 'f'], [0, w, h - 5.2, 1.6, band, 'f'], [0, w, h - 2.2, 2.2, DARK, 'f'], [w / 2 + 0.5, 0.6, h - 7, 4, IRON, 'd']];
  const STACKS = new Set(['slim', 'stout', 'wide']), MASTS = new Set(['mast', 'cargoMast', 'warMast']);
  const each = (places, name, up = 0, ...more) => places.map((x) => [name, x, up, ...more]);

  // length: gebaute Länge in Metern. parts: [Teil, Platz von -0.5 (Heck) bis 0.5 (Bug), Höhe über Deck m, weitere Angaben des Teils], hinten Liegendes zuerst
  const FLEET = {
    cargo: { length: 110, side: '#3d4a4c', trim: '#a5382b', deck: 8, rust: true, parts: [
      ['slim', -0.045, 9, '#c9553f'], ...each([0.27, -0.28], 'cargoMast', 0, 20), ...each([0.37, 0.18, -0.19, -0.38], 'hatch'), ...each([0.18], 'crates', 2.5),
      ['bridgeL', 0], ['boat', -0.06, 9.4], ['vent', 0.115], ['vent', -0.115], ['winch', 0.44, 2.6]] },
    tanker: { length: 130, side: '#6d4038', trim: DARK, deck: 6, rust: true, parts: [
      ['stout', -0.41, 7, '#2f6a6c'], ...each([0.3, -0.14], 'mast', 0, 15, '#3a2f2a'), ['pipes', 0.02, 0, 82], ...each([0.36, 0.21, -0.05, -0.21], 'valve'),
      ['bridgeM', 0.08, 0, 6.8], ['house', -0.39, 0, 20], ['house', -0.385, 4.8, 15], ['boat', -0.335, 5], ['vent', -0.45, 4.8]] },
    liner: { length: 120, side: PALE, trim: '#1d4f55', deck: 9, parts: [
      ...each([0.1, -0.1], 'stout', 8, '#e59d3c'), ...each([0.38, -0.38], 'cargoMast', 0, 20), ...each([0.425, -0.425], 'hatch', 0, '#a08a5b', 6),
      ['saloon', 0, 0, 82], ['saloon', 0.01, 4.2, 68, 1], ['house', 0.2, 8.4, 14], ['house', 0.005, 8.4, 9], ...each([0.13, 0.055, -0.045, -0.15, -0.21, -0.27], 'boat', 8.6), ...each([0.16, -0.055, -0.18], 'vent', 8.4), ['rail', -0.44, 1.6]] },
    ore: { length: 150, side: '#5a4038', trim: '#c08a3e', deck: 8, rust: true, parts: [
      ['slim', -0.445, 6, '#3d4a4c', 13, LAMP], ...each([0.34, 0.25, 0.16, 0.07, -0.05, -0.14, -0.23], 'hatch', 0, '#a5573c', 11), ['mast', 0.01, 0, 14], ['mast', 0.43, 2.6, 10],
      ['bridgeL', -0.395, 0, 5], ['boat', -0.455, 5], ['vent', -0.315], ['winch', 0.4]] },
    ferry: { length: 95, side: '#dfe0cc', trim: '#a5382b', deck: 10, paint: { house: [PALE, WHITE, '#fff8e2'], roof: '#c9553f', boat: '#c9553f', rail: RAIL }, parts: [
      ['wide', -0.12, 8, '#c9553f'], ['mast', 0.3, 11, 7, POLE], ['saloon', 0, 0, 80], ['saloon', 0.02, 4.2, 68, 1], ['house', 0.28, 8.4, 14], ...each([0.15, 0.06, -0.22, -0.3], 'boat', 8.6), ...each([0.0, -0.02 - 0.17], 'vent', 8.4), ...each([0.43, -0.42], 'rail', 4.2, 7)] },
    reefer: { length: 120, side: '#e6e4d2', trim: '#2f6a6c', deck: 8, paint: { roof: '#2f6a6c', pole: '#c9a35c' }, parts: [
      ['stout', -0.165, 7, '#2f6a6c'], ...each([0.34, 0.18, -0.36], 'cargoMast', 0, 17), ...each([0.41, 0.26, 0.1, -0.28, -0.43], 'hatch', 0, '#8fb0a6'),
      ['bridgeL', -0.09, 0, 7.8], ['house', -0.17, 0, 8], ['boat', -0.145, 5], ['vent', 0.02]] },
    collier: { length: 95, side: '#33393a', trim: '#c08a3e', deck: 8, rust: true, parts: [
      ['slim', -0.37, 4, DARK, 17, LAMP], ...each([0.36, 0, -0.19], 'cargoMast', 0, 17), ...each([0.27, -0.095, -0.27], 'hatch', 0, '#4a4a48', 8),
      ['bridgeS', 0.13], ['house', -0.39, 0, 14], ['boat', -0.44, 5], ['vent', -0.315, 4.8]] },
    timber: { length: 100, side: '#4a5a40', trim: '#e8dcc0', deck: 7, rust: true, parts: [
      ['slim', -0.445, 5.8, '#c9553f'], ...each([0.21, -0.14], 'timber'), ...each([0.38, 0.035], 'cargoMast', 0, 18), ['bridgeM', -0.385, 0, 5], ['boat', -0.43, 5]] },
    mail: { length: 105, side: '#1f4650', trim: PALE, deck: 9, paint: { house: [WHITE, '#fff8e2', WHITE] }, parts: [
      ['wide', -0.03, 8, '#c9553f', 14.8], ...each([0.34, -0.34], 'cargoMast', 0, 21), ...each([0.41, -0.41], 'hatch', 0, '#a08a5b', 6),
      ['saloon', 0.01, 0, 50], ['saloon', 0.02, 4.2, 38, 1], ['house', 0.14, 8.4, 11], ...each([0.065, -0.11], 'boat', 8.6), ['vent', 0.215, 4.2], ['vent', -0.15, 8.4]] },
    bigtanker: { length: 160, side: '#38444a', trim: '#a5382b', deck: 7, rust: true, parts: [
      ...each([-0.355, -0.43], 'stout', 8, '#c9553f'), ...each([0.4, -0.05], 'mast', 0, 16, '#3a2f2a'), ['pipes', 0, 0, 92], ...each([0.36, 0.14, -0.13, -0.24], 'valve', 0, LAMP),
      ['bridgeM', 0.25], ['house', -0.39, 0, 28], ['house', -0.39, 4.8, 25], ['boat', -0.315, 5], ['vent', -0.3]] },
    destroyer: { length: 100, side: '#566870', trim: '#39484b', deck: 6, navy: true, parts: [
      ['stout', 0.03, 0, '#6d7f84', 11.5], ['stout', -0.13, 0, '#6d7f84', 10.5], ['warMast', 0.1, 0, 25], ['mast', -0.24, 4, 9],
      ['bridgeWar', 0.17], ['gun', 0.37, 2], ['platform', 0.275], ['gun', 0.275, 2.6], ['gun', -0.35, 0, true], ['house', -0.24, 0, 7], ['tubes', -0.05], ['boat', -0.185], ['charges', -0.445], ['vent', 0.085], ['vent', -0.08], ['rail', 0.43, 2.6, 9], ['rail', -0.41]] },
    escort: { length: 70, side: '#5d6f72', trim: '#39484b', deck: 5, navy: true, parts: [
      ['stout', -0.1, 0, '#6f8180', 12, '#a5382b'], ['warMast', 0.06, 0, 23.4], ['light', 0.075, 19.5], ['bridgeWar', 0.13], ['gun', 0.33, 1],
      ['platform', -0.3], ['gun', -0.3, 2.6, true], ['boat', -0.2], ['charges', -0.43], ['vent', 0], ['winch', -0.02], ['rail', 0.42, 2.6, 7]] },
  };

  // Setzt ein Schiff zusammen, wie art.js es zeichnet: Plätze und Breiten in Schiffslängen, Höhen über der Wasserlinie.
  // from: zu jedem Eintrag in parts Bauteil, Nummer darin und Platz. stays: so viele Einträge in rig sind Leinen, der Rest Ladebäume. Beides braucht solid.js
  // more: abweichende Angaben, etwa length für einen längeren Nachbau, und add: zusätzliche Teile
  function build(id, more = {}) {
    const m = { ...FLEET[id], ...more }, L = m.length, p = { ...(m.navy ? NAVY : PAINT), ...m.paint }, parts = [], from = [], funnel = [], tops = [];
    for (const [name, at, up = 0, ...rest] of [...m.parts, ...(more.add || [])]) {
      const list = KIT[name](p, ...rest);
      if (STACKS.has(name)) funnel.push(at);
      if (MASTS.has(name)) tops.push([at, m.deck + up + Math.max(...list.map((q) => q[2] + q[3])) - 1]);
      list.forEach(([dx, w, y, h, color, style = ''], i) => { parts.push([at + dx / L, w / L, m.deck + up + y, h, color, style]); from.push([name, i, at]); });
    }
    // Leinen laufen vom Bug über alle Mastspitzen zum Heck
    const line = [[0.48, m.deck + 3], ...tops.sort((a, b) => b[0] - a[0]), [-0.48, m.deck + 2]], rig = line.slice(1).map((q, i) => [...line[i], ...q]);
    // Ladebäume: von jedem Lademast schräg nach oben über die Luken
    for (const [name, at, up = 0] of m.parts) if (name === 'cargoMast') for (const s of [-1, 1]) rig.push([at, m.deck + up + 3, at + (s * 8.5) / L, m.deck + up + 11]);
    return { side: m.side, trim: m.trim, deck: m.deck, rust: m.rust, funnel, rig, stays: line.length - 1, parts, from };
  }
  root.KIT = { PARTS: KIT, FLEET, build };
  if (typeof module !== 'undefined') module.exports = root.KIT;
})(globalThis);
