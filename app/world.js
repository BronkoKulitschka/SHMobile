// Spielwelt: alle Namen, Orte und Schiffe stehen nur hier und lassen sich leicht austauschen.
// Einheiten: Meter, Sekunden, Grad (0 = Norden, im Uhrzeigersinn). y wächst nach Süden.
(function (root) {
  const REGIONS = root.REGIONS || require('./regions.js');
  const COAST = root.COAST || require('./coast.js');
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
    // look: Schiffe mit gleichem Wert ähneln sich. mark: Erkennungsmerkmal für das Erkennungsbuch am Kartentisch (shipbook.js)
    ships: [
      { id: 'frachter', name: { de: 'Frachter „Alma“', en: 'Freighter “Alma”' }, short: { de: 'Frachter', en: 'Freighter' }, kind: 'cargo', length: 110, offset: 0, look: 'cargo', mark: { de: 'Ein roter Schornstein in der Mitte, davor und dahinter je ein Mast.', en: 'One red funnel amidships, one mast ahead of it and one behind.' } },
      { id: 'tanker', name: { de: 'Tanker „Bernstein“', en: 'Tanker “Bernstein”' }, short: 'Tanker', kind: 'tanker', length: 130, offset: -330, look: 'tanker', mark: { de: 'Ein Schornstein ganz hinten, Brücke knapp vor der Mitte, sonst flaches Deck.', en: 'One funnel right aft, bridge just ahead of the middle, flat deck otherwise.' } },
      { id: 'dampfer', name: { de: 'Dampfer „Kormoran“', en: 'Steamer “Kormoran”' }, short: { de: 'Dampfer', en: 'Steamer' }, kind: 'liner', length: 120, offset: -660, look: 'liner', mark: { de: 'Zwei Schornsteine, heller Rumpf, lange Aufbauten mit vielen Fenstern.', en: 'Two funnels, pale hull, long superstructure with many windows.' } },
    ],
    escort: { id: 'wachboot', name: { de: 'Wachboot', en: 'Patrol boat' }, short: { de: 'Wachboot', en: 'Patrol boat' }, kind: 'escort', role: 'escort', length: 70, mark: { de: 'Klein und grau, ein Schornstein, hoher Mast vorn, Geschütz an Bug und Heck.', en: 'Small and grey, one funnel, tall mast forward, guns at bow and stern.' } },
    // Weitere Schiffe für Einsätze und freie Fahrten. hull: nötige Treffer (sonst 1), worth: Ansehen für die Karriere (sonst 40)
    // kind bestimmt nur das Aussehen und den Klang, role die Aufgabe.
    more: [
      { id: 'kohle', name: { de: 'Kohlenfrachter „Ottilie“', en: 'Collier “Ottilie”' }, short: { de: 'Kohle', en: 'Collier' }, kind: 'collier', length: 95, look: 'cargo', mark: { de: 'Hoher, dünner Schornstein hinten, kleine Brücke vor der Mitte, drei Masten.', en: 'Tall thin funnel aft, small bridge ahead of the middle, three masts.' } },
      { id: 'holz', name: { de: 'Holzfrachter „Birke“', en: 'Timber ship “Birke”' }, short: { de: 'Holz', en: 'Timber' }, kind: 'timber', length: 100, worth: 50, look: 'cargo', mark: { de: 'Hohe Holzstapel auf dem Deck, Brücke und Schornstein ganz hinten.', en: 'High stacks of timber on deck, bridge and funnel right aft.' } },
      { id: 'post', name: { de: 'Postschiff „Silbermöwe“', en: 'Mail ship “Silbermöwe”' }, short: { de: 'Post', en: 'Mail' }, kind: 'mail', length: 105, worth: 70, look: 'liner', mark: { de: 'Nur ein dicker Schornstein, dunkler Rumpf, weiße Aufbauten in der Mitte.', en: 'Just one stout funnel, dark hull, white superstructure amidships.' } },
      { id: 'versorger', name: { de: 'Kühlschiff „Nordlicht“', en: 'Reefer “Nordlicht”' }, short: { de: 'Kühlschiff', en: 'Reefer' }, kind: 'reefer', length: 120, worth: 50, look: 'bulk', mark: { de: 'Weißer Rumpf, Brücke knapp hinter der Mitte, drei Masten mit Ladebäumen.', en: 'White hull, bridge just aft of the middle, three masts with derricks.' } },
      { id: 'erz', name: { de: 'Erzfrachter „Hedda“', en: 'Ore carrier “Hedda”' }, short: { de: 'Erz', en: 'Ore' }, kind: 'ore', length: 150, hull: 2, worth: 80, look: 'bulk', mark: { de: 'Sehr lang. Brücke und Schornstein ganz hinten, viele flache Luken davor.', en: 'Very long. Bridge and funnel right aft, many flat hatches ahead of them.' } },
      { id: 'grosstanker', name: { de: 'Großtanker „Morgenrot“', en: 'Large tanker “Morgenrot”' }, short: { de: 'Großtanker', en: 'Large tanker' }, kind: 'bigtanker', length: 160, hull: 2, worth: 90, look: 'tanker', mark: { de: 'Sehr lang. Zwei Schornsteine hinten dicht hintereinander, Brücke weit vorn.', en: 'Very long. Two funnels aft, close together, bridge far forward.' } },
      { id: 'faehre', name: { de: 'Fähre „Seeschwalbe“', en: 'Ferry “Seeschwalbe”' }, short: { de: 'Fähre', en: 'Ferry' }, kind: 'ferry', length: 95, worth: 50, look: 'liner', mark: { de: 'Hohe Aufbauten von vorn bis hinten, ein breiter Schornstein.', en: 'High superstructure from end to end, one wide funnel.' } },
      { id: 'dachs', name: { de: 'Wachboot „Dachs“', en: 'Patrol boat “Dachs”' }, short: { de: 'Wachboot', en: 'Patrol boat' }, kind: 'escort', role: 'escort', length: 70 },
      { id: 'otter', name: { de: 'Wachboot „Otter“', en: 'Patrol boat “Otter”' }, short: { de: 'Wachboot', en: 'Patrol boat' }, kind: 'escort', role: 'escort', length: 70 },
      { id: 'luchs', name: { de: 'Zerstörer „Luchs“', en: 'Destroyer “Luchs”' }, short: { de: 'Zerstörer', en: 'Destroyer' }, kind: 'destroyer', role: 'escort', length: 100, mark: { de: 'Schlank und grau, zwei Schornsteine, drei Geschütze.', en: 'Slim and grey, two funnels, three guns.' } },
    ],
  };
  // Eigene Karten (charts.js) ersetzen Inseln, Hafen und Startplatz, solange sie gespielt oder bearbeitet werden.
  // stamp ändert sich mit jeder Änderung am Land, damit gezeichnete Karten neu entstehen.
  const own = { islands: WORLD.islands, harbour: WORLD.harbour, start: WORLD.start };
  // Karten mit echter Küste (chart.coast) bekommen zusätzlich Küste (coast) und Ortsnamen (places) ihres Seegebiets.
  Object.assign(WORLD, { chart: null, stamp: 0, coast: null, places: [] });
  WORLD.use = (chart = null, changed = false) => {
    if (chart === WORLD.chart && !changed) return;
    WORLD.chart = chart; WORLD.stamp++;
    if (!chart) return void Object.assign(WORLD, own, { coast: null, places: [] });
    const { x, y } = chart.harbour, region = COAST.has(chart.coast) ? REGIONS[chart.coast] : null, at = region?.harbour;
    Object.assign(WORLD, { islands: chart.islands, coast: region ? COAST.field(chart.coast) : null, places: region ? region.places : [],
      harbour: { ...own.harbour, ...(at && at.x === x && at.y === y ? at : {}), x, y }, start: { x, y, heading: (Math.round(Math.atan2(5000 - x, y - 5000) * 57.2958) + 360) % 360 } });
  };
  root.WORLD = WORLD;
  if (typeof module !== 'undefined') module.exports = WORLD;
})(globalThis);
