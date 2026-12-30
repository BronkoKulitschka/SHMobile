// Testspieler: spielt Einsätze ohne Oberfläche durch, für test/missions.test.js und zum Abstimmen der Schwierigkeit.
// Aufruf: node tools/autoplay.js [Einsatz] [Bootstyp] [Läufe]
const WORLD = require('../app/world.js');
const SIM = require('../app/sim.js');
const { MISSIONS } = require('../app/missions.js');
const CAREER = require('../app/career.js');

// Wegsuche auf einem groben Raster, damit der Testspieler Inseln umfährt. Findet sich so kein Weg, etwa durch eine enge
// Durchfahrt, sucht er noch einmal auf einem feineren, zuletzt auch durch flaches Wasser.
const grids = new Map();
function grid(size) {
  const old = grids.get(size), n = WORLD.size / size;
  if (old && old.land === WORLD.islands) return old;
  const open = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) open.push(SIM.depthAt((x + 0.5) * size, (y + 0.5) * size) > (size > 100 ? 35 : 9));
  const at = (v) => Math.min(n - 1, Math.max(0, Math.floor(v / size)));
  const made = { land: WORLD.islands, open, n, cell: (p) => at(p.y) * n + at(p.x), middle: (i) => ({ x: ((i % n) + 0.5) * size, y: (Math.floor(i / n) + 0.5) * size }) };
  grids.set(size, made);
  return made;
}
function search(from, to, size = 250) {
  const { open, n, cell, middle } = grid(size), start = cell(from), goal = cell(to), prev = new Map([[goal, null]]), queue = [goal];
  for (let q = 0; q < queue.length && !prev.has(start); q++) {
    const i = queue[q], x = i % n, y = Math.floor(i / n);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = x + dx, b = y + dy, j = b * n + a;
      if (a >= 0 && b >= 0 && a < n && b < n && (open[j] || j === start) && !prev.has(j)) { prev.set(j, i); queue.push(j); }
    }
  }
  let i = start, best = null;
  for (let k = 0; k < 900 && i !== undefined && i !== null; k++) { i = prev.get(i); if (i != null && SIM.pathClear(from, middle(i))) best = middle(i); }
  return best || (size > 125 ? search(from, to, 125) : size > 50 ? search(from, to, 50) : to);
}

// Nur alle paar Sekunden neu planen, das hält die Tests schnell
function planner() {
  let until = -1, key = '', point = null;
  return (s, to) => {
    const k = `${grid(250).cell(to)}`;
    if (s.time >= until || k !== key || SIM.dist(s.boat, point) < 60) { point = SIM.pathClear(s.boat, to) ? to : search(s.boat, to); until = s.time + 10; key = k; }
    return point;
  };
}

// Schussposition querab von einem Schiff vor Anker, im freien Wasser
function beside(ship, a) {
  const spots = [900, -900, 650, -650, 450, -450].map((d) => ({ x: ship.x + Math.cos(a) * d, y: ship.y + Math.sin(a) * d }));
  return spots.find((p) => SIM.depthAt(p.x, p.y) > 40 && SIM.pathClear(ship, p)) || ship;
}

// Richtung, in der es ringsum am tiefsten ist
function deepest(b) {
  let best = 0, most = -Infinity;
  for (let a = 0; a < 360; a += 15) {
    const depths = [30, 80, 150, 250].map((d) => SIM.depthAt(b.x + Math.sin((a * Math.PI) / 180) * d, b.y - Math.cos((a * Math.PI) / 180) * d));
    const worth = Math.min(...depths) * 3 + depths[3]; if (worth > most) { most = worth; best = a; }
  }
  return best;
}

// Der nächste Handgriff im Torpedoraum
function loadNext(s) {
  const { tubes, rack } = s.bay, i = Math.max(tubes.findIndex((q) => q.step > 0 && q.step < 4), 0);
  return SIM.work(s, i, ['open', 'load', 'shut', 'flood'][tubes[i].step], rack.fast ? 'fast' : 'quiet');
}

// Spielt wie ein geübter Mensch: oben anfahren, getaucht lauern, schießen, tief weg, nach Hause.
function play(s, limit = 9000) {
  const b = s.boat, end = s.time + limit;
  let evade = false, back = 0, busy = 0;
  const way = planner();
  while (s.status === 'playing' && s.time < end) {
    let view = null;
    const goal = s.plan.goals.find((q) => !SIM.met(s, q)), escorts = s.ships.filter((x) => SIM.isEscort(x.id) && x.sunkAt === undefined);
    const guard = Math.min(1e9, ...escorts.map((x) => SIM.dist(x, b)));
    if (s.suspicion > 0.4 && guard < 2500) evade = true;
    if (s.suspicion <= 0.05 || guard > 3000) evade = false;
    b.scopeUp = false;
    const go = (p, depthOrder, throttle) => { b.targetHeading = SIM.bearing(b, way(s, p)); b.depthOrder = depthOrder; b.throttle = throttle; };
    if (evade) {
      const from = escorts.sort((p, q) => SIM.dist(p, b) - SIM.dist(q, b))[0];
      // Weg vom Verfolger, aber nur ins tiefe Wasser
      const away = SIM.bearing(from, b), turns = [0, 30, -30, 60, -60, 90, -90, 130, -130];
      const spot = (a) => ({ x: b.x + Math.sin((a * Math.PI) / 180) * 500, y: b.y - Math.cos((a * Math.PI) / 180) * 500 });
      const free = turns.map((k) => spot(away + k)).find((p) => p.x > 200 && p.y > 200 && p.x < 9800 && p.y < 9800 && SIM.depthAt(p.x, p.y) > 50 && SIM.pathClear(b, p));
      go(free || WORLD.harbour, 2, guard < 85 ? 4 : guard < 500 ? 2 : 3);
      if (guard < 400) SIM.dropDecoy(s);
    } else if (!goal || (s.ammo < 1 && goal.type === 'sink')) {
      if (SIM.dist(b, WORLD.harbour) < 300) b.throttle = 1; else go(WORLD.harbour, guard < 2200 ? 1 : 0, guard < 2200 ? 3 : 4);
    } else if (goal.type === 'visit') {
      const d = SIM.dist(b, goal);
      if (d < 150) { b.throttle = 1; b.depthOrder = guard > 1500 || s.visited ? 0 : 1; } else go(goal, d < 2500 ? 1 : 0, d < 2500 ? 3 : 4);
    } else {
      const want = (x) => !SIM.isEscort(x.id) && x.sunkAt === undefined && (!goal.ids || goal.ids.includes(x.id)) && !(goal.type === 'scan' && s.recorded[x.id] >= 1) && !(goal.type === 'identify' && s.known[x.id]);
      const ship = s.ships.filter(want).sort((p, q) => SIM.dist(p, b) - SIM.dist(q, b))[0];
      const d = SIM.dist(ship, b), lead = SIM.dist(ship, b) / 5, a = ship.heading * Math.PI / 180, q = s.plan.groups[ship.group];
      const ahead = q.speed ? SIM.pathPoint(SIM.pathOf(q), s.convoy[ship.group] + ship.offset + Math.min(lead, 700) * (ship.v || 0)) : beside(ship, a);
      if (d > 2300 && guard > 2200) go(ahead, 0, 4);
      else if (d > 1100 || !SIM.lineClear(b, ship)) go(ahead, 1, 3);
      else { b.depthOrder = 1; b.throttle = 1; }
      if (d < 1300 && SIM.canLook(s) && SIM.lineClear(b, ship)) {
        b.scopeUp = !SIM.isSurfaced(s);
        const aim = s.recorded[ship.id] >= 1 ? SIM.aimBearing(s, ship) : null;
        // Misst wie ein Spieler, nie ganz genau. Verdeckt ein anderes Schiff das Ziel, wartet er
        const fresh = () => s.time - s.ranged[ship.id]?.t < 20;
        if (aim !== null && !fresh()) { SIM.setRange(s, d * (s.fired % 2 ? 0.92 : 1.08)); SIM.measure(s, ship.id); }
        if (aim !== null && fresh()) {
          SIM.setRange(s, s.ranged[ship.id].r);
          if (goal.type === 'sink' && !s.torpedoes.length) SIM.fire(s, aim);
        }
        if (goal.type === 'identify' && s.sketches[ship.id]?.q >= SIM.SKETCH.good) SIM.identify(s, ship.id, ship.id);
        view = { bearing: aim !== null && fresh() ? aim : SIM.bearing(b, ship) };
      }
    }
    if (s.aground) back = s.time + 40; // festgefahren: auf der Stelle ins tiefste Wasser drehen, dann hinaus
    if (s.time < back) { b.targetHeading = deepest(b); b.throttle = Math.abs(SIM.angleDiff(b.targetHeading, b.heading)) < 25 ? 3 : 1; }
    // Leere Rohre: Er verlässt das Periskop und lädt, für jeden Handgriff braucht er ein paar Sekunden
    if (s.bay && !SIM.readyTubes(s) && s.ammo && (!evade || guard > 600)) {
      view = null; b.scopeUp = false;
      if (s.time > busy) { busy = s.time + 3; loadNext(s); }
    }
    SIM.step(s, 0.25, view);
  }
  return s;
}

module.exports = { play };

if (require.main === module) {
  const [only, type = 'standard', runs = 3] = process.argv.slice(2);
  for (const m of MISSIONS) if (!only || only === m.id) for (let seed = 1; seed <= runs; seed++) {
    const s = play(SIM.newGame(type, { ...m, seed }));
    console.log(m.id, type, s.status, s.reason || '', `${Math.round((s.time - s.began) / 60)} min, versenkt ${s.sunk}, Schüsse ${s.fired}, Rumpf ${s.boat.hull}/${s.boat.maxHull}, Alarm ${s.alerts}, Sterne ${CAREER.score(s).list.map(Number).join('')}, Ort ${Math.round(s.boat.x)}/${Math.round(s.boat.y)}`);
  }
}
