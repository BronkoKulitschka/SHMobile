// Einsätze der Karriere und zufällige freie Fahrten. Alles frei erfunden, wie die Welt in world.js.
// Neuer Einsatz: Eintrag in MISSIONS, Texte mis_<id>, mis_<id>_text und mis_<id>_bonus in i18n.js. Mehr ist nicht nötig.
// Ein Plan ist reines JSON und wird mit dem Spielstand gespeichert:
//   groups: Schiffsgruppen mit Weg (route, loop: false = einfache Strecke), Fahrt (speed), Startpunkt auf dem Weg (start),
//     ships mit Abstand zur Spitze (offset), escorts mit Lage zur Gruppe (ahead, side, sweep, phase, siehe escortStation in sim.js)
//   goals, bonus: Aufträge, siehe goalState und bonusMet in sim.js
//   hour: Tageszeit beim Ablegen (0 = Abendrot, 0,25 bis 0,58 = Nacht, 0,8 = Mittag), sight: Sicht (1 = klar), reports: Sekunden zwischen Funkmeldungen
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const ROUTES = {
    langskaer: WORLD.route,
    moewen: [[4000, 7000], [5200, 6500], [6500, 7000], [6600, 8400], [5200, 9200], [3900, 8600]],
    kleinskaer: [[1100, 1100], [2500, 900], [3700, 1500], [3600, 2900], [2200, 3300], [1000, 2700]],
    tornoe: [[8500, 5000], [9600, 5600], [9700, 7000], [8500, 7600], [7300, 7000], [7200, 5600]],
    nordhaupt: [[5900, 2600], [7300, 3100], [8800, 2600], [7300, 2700]],
    durchfahrt: [[9800, 3500], [7300, 3700], [6300, 3100], [3700, 3200], [1200, 3900], [200, 4300]],
  };
  const row = (...ids) => ids.map((id, i) => ({ id, offset: i * -330 }));

  const MISSIONS = [
    { id: 'first', hour: 0.75, goals: [{ type: 'sink', n: 1 }], bonus: { type: 'shots', n: 3 },
      groups: [{ route: ROUTES.moewen, speed: 2.5, start: 1200, ships: row('kohle') }] },
    { id: 'watch', hour: 0.68, goals: [{ type: 'scan', ids: ['frachter', 'tanker', 'dampfer'] }], bonus: { type: 'quiet' },
      groups: [{ route: ROUTES.langskaer, speed: 2.5, start: 1500, ships: row('frachter', 'tanker', 'dampfer'), escorts: [{ id: 'wachboot' }] }] },
    { id: 'pickup', hour: 0.22, goals: [{ type: 'visit', x: 7450, y: 6350, r: 220, hold: 30 }], bonus: { type: 'quiet' },
      groups: [{ route: ROUTES.tornoe, speed: 3, start: 0, escorts: [{ id: 'dachs', side: 0, ahead: 0, sweep: 200 }] }] },
    { id: 'tanker', hour: 0.9, goals: [{ type: 'sink', ids: ['tanker'] }], bonus: { type: 'sink', n: 3 },
      groups: [{ route: ROUTES.langskaer, speed: 2.5, start: 5200, ships: row('frachter', 'tanker', 'dampfer'), escorts: [{ id: 'wachboot' }] }] },
    { id: 'mail', hour: 0.72, reports: 150, goals: [{ type: 'sink', ids: ['post'] }], bonus: { type: 'shots', n: 2 },
      groups: [{ route: ROUTES.durchfahrt, loop: false, speed: 4, start: 0, ships: row('post'), escorts: [{ id: 'luchs', ahead: 150, sweep: 250 }] }] },
    { id: 'fog', hour: 0.66, sight: 0.55, reports: 240, goals: [{ type: 'sink', n: 2 }], bonus: { type: 'sink', n: 4 },
      groups: [{ route: ROUTES.kleinskaer, speed: 2.3, start: 3000, ships: row('versorger', 'frachter', 'kohle', 'dampfer'), escorts: [{ id: 'wachboot' }, { id: 'dachs', side: -1, ahead: -700, phase: 2 }] }] },
    { id: 'roads', hour: 0.15, goals: [{ type: 'sink', n: 2 }], bonus: { type: 'sink', ids: ['erz'] },
      groups: [
        { route: [[6500, 2450], [6200, 2450]], loop: false, speed: 0, start: 0, ships: [{ id: 'versorger' }] },
        { route: [[7300, 2550], [7000, 2550]], loop: false, speed: 0, start: 0, ships: [{ id: 'erz' }] },
        { route: [[8200, 2500], [7900, 2500]], loop: false, speed: 0, start: 0, ships: [{ id: 'kohle' }] },
        { route: ROUTES.nordhaupt, speed: 3, start: 0, escorts: [{ id: 'dachs', side: 0, ahead: 0, sweep: 300 }, { id: 'luchs', side: 0, ahead: 2900, sweep: 300, phase: 2 }] },
      ] },
    { id: 'convoy', hour: 0.8, reports: 300, goals: [{ type: 'sink', n: 3 }], bonus: { type: 'sink', ids: ['grosstanker'] },
      groups: [{ route: ROUTES.langskaer, speed: 2.7, start: 2500, ships: row('versorger', 'grosstanker', 'frachter', 'erz', 'dampfer'),
        escorts: [{ id: 'wachboot', ahead: 200 }, { id: 'dachs', side: -1, ahead: -500, phase: 2 }, { id: 'luchs', ahead: -1300, sweep: 300, phase: 4 }] }] },
  ];

  // Freie Fahrt: Strecke, Schiffe, Wetter und Tageszeit sind jedes Mal anders. level: 0 ruhig, 1 normal, 2 schwer
  const FREE_ROUTES = ['langskaer', 'moewen', 'kleinskaer', 'tornoe'], LEVELS = 3;
  function free(level, random = Math.random) {
    const pick = (list) => list[Math.floor(random() * list.length)], place = pick(FREE_ROUTES);
    const pool = [...WORLD.ships, ...WORLD.more].filter((d) => d.role !== 'escort').map((d) => d.id), ids = [];
    while (ids.length < 3 + level) ids.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    const escorts = [{ id: 'wachboot' }, { id: 'dachs', side: -1, ahead: -500, phase: 2 }, { id: 'luchs', ahead: -900, phase: 4 }].slice(0, 1 + level);
    return {
      id: 'free', level, place, seed: 1 + Math.floor(random() * 1e9), hour: Math.floor(random() * 100) / 100, sight: random() < 0.25 ? 0.6 : 1, reports: [180, 270, 420][level],
      goals: [{ type: 'sink', n: 1 }],
      groups: [{ route: random() < 0.5 ? ROUTES[place] : [...ROUTES[place]].reverse(), speed: [2.2, 2.5, 2.8][level], start: Math.floor(random() * 6000), ships: row(...ids), escorts }],
    };
  }
  const find = (id) => MISSIONS.find((m) => m.id === id);
  root.MISSIONS = { MISSIONS, ROUTES, LEVELS, free, find };
  if (typeof module !== 'undefined') module.exports = root.MISSIONS;
})(globalThis);
