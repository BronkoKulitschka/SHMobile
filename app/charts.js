// Eigene Karten ohne Darstellung: Aufbau, Prüfung, Zufallskarten und der Weg zum Einsatz.
// Eine Karte ist reines JSON. So liegt sie im Speicher und geht im Arcade-Modus an die Mitspieler:
//   islands: Inseln { x, y, r, seed }, seed bestimmt die Form und ist je Karte eindeutig
//   harbour: Hafen und Startplatz für Solo, zone: Mitte des Arcade-Reviers
//   ships: { id, x, y, path }, id aus world.js, jedes Schiff gibt es einmal. path: Wegpunkte [[x, y], …], leer = vor Anker
//   coast: Seegebiet mit echter Küste aus regions.js, fehlt bei erfundenem Land. Inseln kommen dazu.
//   goal: so viele Schiffe muss man solo versenken, time: Index in TIMES, fog: Nebel
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const SIM = root.SIM || require('./sim.js');
  const REGIONS = root.REGIONS || require('./regions.js');
  const COAST = root.COAST || require('./coast.js');

  const LIMITS = { charts: 20, name: 24, islands: 24, path: 8, r: [150, 1200], edge: 200, zone: 2700 };
  const TIMES = [0.8, 0, 0.4]; // Tag, Abend, Nacht, siehe hour in missions.js
  const SPEED = { cargo: 2.5, escort: 3.5 };
  const FLOAT = 8, PORT = 15, SPAWN = 40; // nötige Wassertiefe für Schiffe, Hafen und Startplätze
  const CARGO = [...WORLD.ships, ...WORLD.more].filter((d) => d.role !== 'escort').map((d) => d.id);
  const ESCORTS = [WORLD.escort, ...WORLD.more].filter((d) => d.role === 'escort').map((d) => d.id);
  const SHIPS = [...CARGO, ...ESCORTS];
  const cargoOf = (chart) => chart.ships.filter((s) => !SIM.isEscort(s.id));

  const inside = (v) => Math.round(SIM.clamp(v, LIMITS.edge, WORLD.size - LIMITS.edge));
  const inZone = (v) => Math.round(SIM.clamp(v, LIMITS.zone, WORLD.size - LIMITS.zone));
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  const nextSeed = (chart) => 1 + Math.max(0, ...chart.islands.map((i) => i.seed));
  const cleanName = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : '');

  // Rechnet etwas mit dem Land einer Karte aus, ohne die gerade gespielte zu verlieren
  function on(chart, work) {
    const before = WORLD.chart;
    WORLD.use(chart);
    try { return work(); } finally { WORLD.use(before); }
  }

  // Karten aus dem Speicher oder von anderen Handys: nur bekannte Felder in erlaubten Grenzen. null = unbrauchbar.
  function read(raw) {
    const point = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
    if (!raw || raw.version !== 1 || !point(raw.harbour) || !point(raw.zone) || !Array.isArray(raw.islands) || !Array.isArray(raw.ships)) return null;
    const chart = { version: 1, id: typeof raw.id === 'string' && /^\w{1,30}$/.test(raw.id) ? raw.id : newId(), name: cleanName(raw.name), islands: [], ships: [],
      harbour: { x: inside(raw.harbour.x), y: inside(raw.harbour.y) }, zone: { x: inZone(raw.zone.x), y: inZone(raw.zone.y) },
      goal: Number.isInteger(raw.goal) ? SIM.clamp(raw.goal, 1, CARGO.length) : 1, time: [0, 1, 2].includes(raw.time) ? raw.time : 0, fog: raw.fog === true, ...(COAST.has(raw.coast) ? { coast: raw.coast } : {}) };
    for (const i of raw.islands.slice(0, LIMITS.islands)) {
      if (!point(i) || !Number.isFinite(i.r)) continue;
      const seed = Number.isInteger(i.seed) && i.seed > 0 && i.seed < 1e6 && !chart.islands.some((o) => o.seed === i.seed) ? i.seed : nextSeed(chart);
      chart.islands.push({ x: inside(i.x), y: inside(i.y), r: Math.round(SIM.clamp(i.r, ...LIMITS.r)), seed });
    }
    for (const s of raw.ships) {
      if (!point(s) || !SHIPS.includes(s.id) || chart.ships.some((o) => o.id === s.id)) continue;
      const path = (Array.isArray(s.path) ? s.path : []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      chart.ships.push({ id: s.id, x: inside(s.x), y: inside(s.y), path: path.slice(0, LIMITS.path).map(([x, y]) => [inside(x), inside(y)]) });
    }
    return chart;
  }
  function readAll(raw) {
    const list = Array.isArray(raw) ? raw.slice(0, LIMITS.charts).map(read).filter(Boolean) : [];
    // Jede Karte braucht ihre eigene Kennung, sonst führt „Zur Karte“ nach der Fahrt zur falschen
    list.forEach((c, i) => { while (list.findIndex((o) => o.id === c.id) < i) c.id = newId(); });
    return list;
  }

  const blank = (name = '') => ({ version: 1, id: newId(), name: cleanName(name), islands: [], harbour: { x: 1600, y: 8400 }, zone: { x: 5000, y: 5000 }, ships: [], goal: 1, time: 0, fog: false });
  // Die Spielwelt als Vorlage
  function classic(name) {
    return on(null, () => ({ ...blank(name), islands: WORLD.islands.map(({ x, y, r, seed }) => ({ x, y, r, seed })), harbour: { x: WORLD.harbour.x, y: WORLD.harbour.y },
      ships: [{ id: 'frachter', x: 3600, y: 3700, path: WORLD.route.slice(1).map((p) => [...p]) }, { id: 'wachboot', x: 5200, y: 3000, path: WORLD.route.slice(2).map((p) => [...p]) }] }));
  }

  // Seegebiet mit echter Küste. Ohne Namen, damit jedes Handy ihn in seiner Sprache zeigt (EDITOR.nameOf).
  const region = (id) => ({ ...blank(), id, coast: id, harbour: { x: REGIONS[id].harbour.x, y: REGIONS[id].harbour.y }, zone: { ...REGIONS[id].zone } });
  // Dasselbe als Vorlage für den Editor, mit Schiffen auf den Rundkursen
  function template(id, name) {
    const ship = (id, [first, ...path]) => ({ id, x: first[0], y: first[1], path: path.map((p) => [...p]) }), [a, b] = REGIONS[id].routes;
    return { ...region(id), id: newId(), name: cleanName(name), ships: [ship('frachter', a), ship('wachboot', [...a.slice(1), a[0]]), ship('tanker', b)] };
  }

  // --- Wege ---
  const at = ([x, y]) => ({ x, y });
  // Rundkurs. Läge auf dem Rückweg zum Anfang Land, fährt das Schiff stattdessen denselben Weg zurück.
  function routeOf(ship) {
    const points = [[ship.x, ship.y], ...ship.path];
    if (points.length < 3 || SIM.pathClear(at(points[points.length - 1]), at(points[0]))) return points;
    return [...points, ...points.slice(1, -1).reverse()];
  }
  const legClear = (a, b) => SIM.depthAt(b.x, b.y) >= FLOAT && SIM.pathClear(a, b);
  function shipOk(ship) {
    const points = [[ship.x, ship.y], ...ship.path].map(at);
    return SIM.depthAt(ship.x, ship.y) >= FLOAT && points.every((p, i) => !i || legClear(points[i - 1], p));
  }

  // --- Prüfung ---
  // Zusammenhängendes Wasser auf einem groben Raster. Gibt eine Funktion zurück: Ort → Nummer des Gewässers, 0 = Land.
  function waters(allowed = () => true) {
    const CELL = 100, N = WORLD.size / CELL, area = new Int32Array(N * N).fill(-1), sizes = [0];
    const open = (i) => { const p = { x: ((i % N) + 0.5) * CELL, y: (Math.floor(i / N) + 0.5) * CELL }; return allowed(p) && SIM.depthAt(p.x, p.y) > 5; };
    for (let first = 0; first < N * N; first++) {
      if (area[first] >= 0) continue;
      if (!open(first)) { area[first] = 0; continue; }
      const id = sizes.length, queue = [first]; area[first] = id; sizes.push(0);
      while (queue.length) {
        const i = queue.pop(), x = i % N; sizes[id]++;
        for (const j of [x > 0 ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
          if (j < 0 || j >= N * N || area[j] >= 0) continue;
          if (open(j)) { area[j] = id; queue.push(j); } else area[j] = 0;
        }
      }
    }
    const of = (p) => area[SIM.clamp(Math.floor(p.y / CELL), 0, N - 1) * N + SIM.clamp(Math.floor(p.x / CELL), 0, N - 1)];
    return { of, largest: sizes.indexOf(Math.max(...sizes)) };
  }
  // Startplätze im Arcade-Revier: tiefes Wasser, alle im selben, größten Gewässer
  function spawns(zone) {
    const water = waters((p) => SIM.dist(p, zone) < zone.r), list = [];
    for (const k of [1, 0.65, 0.3]) for (let a = 0; a < 360; a += 15) {
      const t = (a * Math.PI) / 180, p = { x: zone.x + Math.sin(t) * zone.start * k, y: zone.y - Math.cos(t) * zone.start * k };
      if (SIM.depthAt(p.x, p.y) > SPAWN && water.of(p) === water.largest) list.push(p);
    }
    return list;
  }
  // Was dem Spielen im Weg steht, als Schlüssel aus i18n.js. zones: Reviere aus arena.js mit nötigen Startplätzen
  const ZONES = [{ r: 2600, start: 1900, need: 6 }, { r: 2000, start: 1600, need: 2 }];
  function problems(chart) {
    return on(chart, () => {
      const both = [], solo = [], multi = [];
      if (chart.ships.some((s) => !shipOk(s))) both.push('chShipLand');
      if (!cargoOf(chart).length) solo.push('chNoCargo');
      if (SIM.depthAt(chart.harbour.x, chart.harbour.y) < PORT) solo.push('chHarbourLand');
      else { const water = waters(), home = water.of(chart.harbour); if (cargoOf(chart).some((s) => shipOk(s) && water.of(s) !== home)) solo.push('chNoWay'); }
      if (ZONES.some((z) => spawns({ ...chart.zone, ...z }).length < z.need)) multi.push('chNoRoom');
      return { solo: [...both, ...solo], multi: [...both, ...multi] };
    });
  }

  // --- Spielen ---
  const goalOf = (chart) => SIM.clamp(chart.goal, 1, Math.max(1, cargoOf(chart).length));
  function groupOf(ship) {
    const escort = SIM.isEscort(ship.id), moving = ship.path.length > 0;
    return { route: moving ? routeOf(ship) : [[ship.x, ship.y], [ship.x - 300, ship.y]], loop: moving, speed: moving ? SPEED[escort ? 'escort' : 'cargo'] : 0, start: 0,
      ...(escort ? { escorts: [{ id: ship.id, ahead: 0, side: 0, sweep: 0 }] } : { ships: [{ id: ship.id, offset: 0 }] }) };
  }
  // Plan für SIM.newGame, siehe missions.js. Die Karte reist im Spielstand mit, spätere Änderungen stören die Fahrt nicht.
  function toPlan(chart, random = Math.random) {
    const copy = read(JSON.parse(JSON.stringify(chart)));
    return on(copy, () => ({ id: 'chart', chart: copy, seed: 1 + Math.floor(random() * 1e9), hour: TIMES[copy.time], sight: copy.fog ? 0.6 : 1, swell: copy.fog ? 0 : 1,
      goals: [{ type: 'sink', n: goalOf(copy) }], groups: copy.ships.map(groupOf) }));
  }

  // Zufallskarte, die solo und im Arcade-Modus spielbar ist
  function random(name, rnd = Math.random) {
    const from = (a, b) => Math.round(a + rnd() * (b - a)), spot = (deep, a = 700) => {
      for (let i = 0; i < 200; i++) { const p = { x: from(a, WORLD.size - a), y: from(a, WORLD.size - a) }; if (SIM.depthAt(p.x, p.y) > deep) return p; }
      return { x: 5000, y: 5000 };
    };
    for (let tries = 0; tries < 40; tries++) {
      const chart = blank(name), count = from(5, 10);
      for (let i = 0; i < count; i++) chart.islands.push({ x: from(500, 9500), y: from(500, 9500), r: from(280, 950), seed: from(i * 1000 + 1, i * 1000 + 999) });
      on(chart, () => {
        chart.harbour = spot(20, 1200);
        const pool = [...CARGO], guards = [...ESCORTS], add = (list) => {
          const p = spot(40), ship = { id: list.splice(Math.floor(rnd() * list.length), 1)[0], x: p.x, y: p.y, path: [] };
          for (let i = 0, last = p; i < 60 && ship.path.length < 4; i++) {
            const q = { x: inside(last.x + from(-2200, 2200)), y: inside(last.y + from(-2200, 2200)) };
            if (SIM.dist(q, last) > 900 && legClear(last, q)) { ship.path.push([q.x, q.y]); last = q; }
          }
          chart.ships.push(ship);
        };
        for (let i = from(2, 4); i > 0; i--) add(pool);
        for (let i = from(1, 2); i > 0; i--) add(guards);
      });
      Object.assign(chart, { goal: from(1, 2), time: from(0, 2), fog: rnd() < 0.2 });
      const p = problems(chart);
      if (!p.solo.length && !p.multi.length && chart.ships.every((s) => SIM.dist(s, chart.harbour) > 2000)) return chart;
    }
    return classic(name);
  }

  root.CHARTS = { LIMITS, TIMES, CARGO, ESCORTS, SHIPS, inside, inZone, nextSeed, cleanName, on, read, readAll, blank, classic, region, template, random, ZONES, routeOf, legClear, shipOk, spawns, problems, goalOf, groupOf, cargoOf, toPlan };
  if (typeof module !== 'undefined') module.exports = root.CHARTS;
})(globalThis);
