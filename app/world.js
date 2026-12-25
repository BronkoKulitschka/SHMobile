// Spielwelt: alle Namen, Orte und Schiffe stehen nur hier und lassen sich leicht austauschen.
// Einheiten: Meter, Sekunden, Grad (0 = Norden, im Uhrzeigersinn). y wächst nach Süden.
(function (root) {
  const WORLD = {
    title: 'Nebelsund',
    size: 10000,
    harbour: { name: 'Eikhaven', x: 1600, y: 8400, r: 350 },
    start: { x: 1650, y: 8300, heading: 40 },
    islands: [
      { name: 'Eikhaven', x: 700, y: 9100, r: 700, seed: 1 },
      { name: 'Brandholm', x: 2300, y: 6300, r: 650, seed: 2 },
      { name: 'Möwenrücken', x: 5200, y: 7800, r: 550, seed: 3 },
      { name: 'Langskär', x: 5000, y: 4600, r: 800, seed: 4 },
      { name: 'Tornö', x: 8500, y: 6300, r: 650, seed: 5 },
      { name: 'Kleinskär', x: 2300, y: 2000, r: 480, seed: 6 },
      { name: 'Nordhaupt', x: 7400, y: 1400, r: 750, seed: 7 },
    ],
    // Rundkurs des Geleitzugs, im Uhrzeigersinn um Langskär
    route: [[3600, 3700], [5200, 3200], [6600, 3900], [6700, 5400], [5300, 6100], [3700, 5300]],
    convoySpeed: 2.5,
    convoyStart: 1500,
    ships: [
      { id: 'frachter', name: { de: 'Frachter „Alma“', en: 'Freighter “Alma”' }, short: { de: 'Frachter', en: 'Freighter' }, kind: 'cargo', length: 110, offset: 0 },
      { id: 'tanker', name: { de: 'Tanker „Bernstein“', en: 'Tanker “Bernstein”' }, short: 'Tanker', kind: 'tanker', length: 130, offset: -330 },
      { id: 'dampfer', name: { de: 'Dampfer „Kormoran“', en: 'Steamer “Kormoran”' }, short: { de: 'Dampfer', en: 'Steamer' }, kind: 'liner', length: 120, offset: -660 },
    ],
    escort: { id: 'wachboot', name: { de: 'Wachboot', en: 'Patrol boat' }, short: { de: 'Wachboot', en: 'Patrol boat' }, kind: 'escort', length: 70 },
  };
  root.WORLD = WORLD;
  if (typeof module !== 'undefined') module.exports = WORLD;
})(globalThis);
