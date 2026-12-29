// Einsätze der Karriere und zufällige freie Fahrten. Schiffe und Aufträge sind frei erfunden, die Küsten echt (regions.js).
// Neuer Einsatz: Eintrag in MISSIONS, Texte mis_<id> und mis_<id>_text in i18n.js. Mehr ist nicht nötig.
// Ein Plan ist reines JSON und wird mit dem Spielstand gespeichert:
//   groups: Schiffsgruppen mit Weg (route, loop: false = einfache Strecke), Fahrt (speed), Startpunkt auf dem Weg (start),
//     ships mit Abstand zur Spitze (offset), escorts mit Lage zur Gruppe (ahead, side, sweep, phase, siehe escortStation in sim.js)
//   goals, bonus: Aufträge, siehe goalState und bonusMet in sim.js
//   chart: Karte aus charts.js, ohne Angabe die erfundene Spielwelt
//   hour: Tageszeit beim Ablegen (0 = Abendrot, 0,25 bis 0,58 = Nacht, 0,8 = Mittag), sight: Sicht (1 = klar)
//   swell: Seegang (0 ruhig, 1 bewegt, 2 stürmisch, ohne Angabe ruhig)
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const REGIONS = root.REGIONS || require('./regions.js');
  const CHARTS = root.CHARTS || require('./charts.js');
  // Rundkurse der erfundenen Spielwelt
  const ROUTES = {
    langskaer: WORLD.route,
    moewen: [[4000, 7000], [5200, 6500], [6500, 7000], [6600, 8400], [5200, 9200], [3900, 8600]],
    kleinskaer: [[1100, 1100], [2500, 900], [3700, 1500], [3600, 2900], [2200, 3300], [1000, 2700]],
    tornoe: [[8500, 5000], [9600, 5600], [9700, 7000], [8500, 7600], [7300, 7000], [7200, 5600]],
  };
  // Begleitboote rund um eine Gruppe, der Reihe nach: außen, innen hinten, innen vorn, Nachhut
  const SCREEN = [{}, { side: -1, ahead: -500, phase: 2 }, { side: -1, ahead: 700, phase: 1 }, { ahead: -1300, sweep: 300, phase: 4 }];
  const screen = (...ids) => ids.map((id, i) => ({ id, ...SCREEN[i] }));
  const row = (...ids) => ids.map((id, i) => ({ id, offset: i * -330 }));
  const anchored = (id, x, y) => ({ route: [[x, y], [x - 300, y]], loop: false, speed: 0, start: 0, ships: [{ id }] });

  // chart: Seegebiet mit echter Küste aus regions.js
  const MISSIONS = [
    { id: 'first', chart: CHARTS.region('kattegat'), hour: 0.75, swell: 0, goals: [{ type: 'sink', ids: ['kohle'] }], bonus: { type: 'shots', n: 3 },
      groups: [{ route: REGIONS.kattegat.routes[0], speed: 2.5, start: 4300, ships: row('faehre', 'kohle') }] },
    { id: 'watch', chart: CHARTS.region('belt'), hour: 0.68, swell: 0, goals: [{ type: 'identify', ids: ['frachter', 'tanker', 'dampfer'] }], bonus: { type: 'quiet' },
      groups: [{ route: REGIONS.belt.routes[0], speed: 2.5, start: 2200, ships: row('frachter', 'tanker', 'dampfer'), escorts: screen('wachboot', 'dachs') }] },
    { id: 'pickup', chart: CHARTS.region('aland'), hour: 0.22, swell: 1, goals: [{ type: 'visit', x: 7350, y: 7050, r: 220, hold: 30 }], bonus: { type: 'quiet' },
      groups: [{ route: [[6200, 7500], [8000, 7100], [8500, 8200], [6900, 8900], [5400, 8400]], speed: 3, start: 0, escorts: [{ id: 'dachs', side: 0, ahead: 0, sweep: 200 }, { id: 'otter', side: 0, ahead: 900, sweep: 200, phase: 1 }] }] },
    { id: 'tanker', chart: CHARTS.region('kykladen'), hour: 0.9, swell: 1, goals: [{ type: 'sink', ids: ['tanker'] }], bonus: { type: 'sink', ids: ['dampfer'] },
      groups: [{ route: REGIONS.kykladen.routes[0], speed: 2.5, start: 4000, ships: row('grosstanker', 'tanker', 'dampfer'), escorts: screen('wachboot', 'dachs') }] },
    { id: 'mail', chart: CHARTS.region('gibraltar'), hour: 0.72, swell: 1, goals: [{ type: 'sink', ids: ['post'] }], bonus: { type: 'shots', n: 2 },
      groups: [{ route: [[9800, 3600], [7300, 4200], [4800, 4900], [3000, 5000], [1200, 4600], [200, 4300]], loop: false, speed: 4, start: 0, ships: row('dampfer', 'post'), escorts: [{ id: 'luchs', ahead: 150, sweep: 250 }, { id: 'otter', side: -1, ahead: -500, sweep: 250, phase: 2 }] }] },
    { id: 'fog', chart: CHARTS.region('faeroeer'), hour: 0.66, swell: 0, sight: 0.55, goals: [{ type: 'sink', ids: ['versorger', 'kohle'] }], bonus: { type: 'sink', ids: ['dampfer'] },
      groups: [{ route: REGIONS.faeroeer.routes[1], speed: 2.3, start: 5000, ships: row('versorger', 'frachter', 'kohle', 'dampfer'), escorts: screen('wachboot', 'dachs', 'otter') }] },
    { id: 'roads', chart: CHARTS.region('orkney'), hour: 0.15, swell: 1, goals: [{ type: 'sink', ids: ['erz', 'kohle'] }], bonus: { type: 'sink', ids: ['versorger'] },
      groups: [
        anchored('versorger', 4550, 6400), anchored('erz', 4900, 6050), anchored('kohle', 5200, 6300),
        { route: [[4200, 8500], [6000, 8800], [7400, 8300], [7600, 9300], [5600, 9300]], speed: 3, start: 0, escorts: [{ id: 'dachs', side: 0, ahead: 0, sweep: 300 }, { id: 'otter', side: 0, ahead: 2000, sweep: 300, phase: 1 }, { id: 'luchs', side: 0, ahead: 4000, sweep: 300, phase: 2 }] },
      ] },
    { id: 'convoy', chart: CHARTS.region('lofoten'), hour: 0.8, swell: 2, goals: [{ type: 'sink', ids: ['grosstanker', 'erz'] }], bonus: { type: 'sink', ids: ['versorger'] },
      groups: [{ route: REGIONS.lofoten.routes[0], speed: 2.7, start: 3500, ships: row('versorger', 'grosstanker', 'tanker', 'erz', 'frachter', 'dampfer'),
        escorts: screen('wachboot', 'dachs', 'otter', 'luchs') }] },
  ];

  // Freie Fahrt: Strecke, Schiffe, Wetter und Tageszeit sind jedes Mal anders. level: 0 ruhig, 1 normal, 2 schwer
  // place: Seegebiet aus regions.js oder HOME für die erfundene Spielwelt, ohne Angabe eines davon zufällig
  const HOME = 'nebelsund', PLACES = [HOME, ...Object.keys(REGIONS)], LEVELS = 3;
  function free(level, random = Math.random, place = null) {
    const pick = (list) => list[Math.floor(random() * list.length)];
    if (!PLACES.includes(place)) place = pick(PLACES);
    const course = pick(place === HOME ? Object.values(ROUTES) : REGIONS[place].routes);
    const pool = [...WORLD.ships, ...WORLD.more].filter((d) => d.role !== 'escort'), take = (list) => pool.splice(pool.indexOf(pick(list)), 1)[0];
    // Das gesuchte Schiff, auf „Schwer“ zwei. Ab „Normal“ fährt ein ähnliches mit, damit man genau hinsehen muss
    const targets = [take(pool)], ships = [...targets];
    if (level > 0) ships.push(take(pool.filter((d) => d.look === targets[0].look)));
    if (level > 1) { targets.push(take(pool)); ships.push(targets[1]); }
    while (ships.length < 3 + level) ships.push(take(pool));
    const ids = ships.map((d) => d.id); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const escorts = screen(...['wachboot', 'dachs', 'otter', 'luchs'].slice(0, 2 + level));
    return {
      id: 'free', level, place, ...(place === HOME ? {} : { chart: CHARTS.region(place) }), seed: 1 + Math.floor(random() * 1e9), hour: Math.floor(random() * 100) / 100, sight: random() < 0.25 ? 0.6 : 1,
      goals: [{ type: 'sink', ids: targets.map((d) => d.id) }],
      groups: [{ route: random() < 0.5 ? course : [...course].reverse(), speed: [2.2, 2.5, 2.8][level], start: Math.floor(random() * 6000), ships: row(...ids), escorts }],
      swell: Math.floor(random() * (level ? 3 : 2)), // auf ruhigen Fahrten kein Sturm
    };
  }
  const find = (id) => MISSIONS.find((m) => m.id === id);
  root.MISSIONS = { MISSIONS, ROUTES, HOME, PLACES, LEVELS, free, find };
  if (typeof module !== 'undefined') module.exports = root.MISSIONS;
})(globalThis);
