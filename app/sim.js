// Spielregeln ohne Darstellung. Der Zustand ist reines JSON und lässt sich direkt speichern.
// Alle Zahlen sind erfundene Spielwerte. Texte gibt es hier nicht, Ereignisse nennen nur ihren Schlüssel aus i18n.js.
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const CRAFT = root.CRAFT || require('./craft.js');
  const { DRILLS, CENTRE, orbit } = root.DRILLS || require('./drills.js');
  const RAD = Math.PI / 180;

  // Zurück, Stopp, Klein, Halbe, Voll
  const THROTTLE = [
    { surface: -2, submerged: -1 },
    { surface: 0, submerged: 0 },
    { surface: 2.5, submerged: 1.2 },
    { surface: 5, submerged: 2.3 },
    { surface: 8, submerged: 3.5 },
  ];
  // Oben, Periskop, Tief
  const DEPTHS = [
    { depth: 0 },
    { depth: 12 },
    { depth: 45 },
  ];
  const RANGE = { bridge: 4500, scope: 3000, listen: 6000, record: 1800 };
  // Reine Spielwerte, so gewählt, dass Vorhalten nötig ist und ein Schuss gut zu verfolgen bleibt
  const TORPEDO = { speed: 14, range: 2500, count: 6, reload: 12 };
  const GUN = { speed: 60, range: 1200 };
  const SINK_SECONDS = 25;
  const RECORD_SECONDS = 4;
  const RECORD_ANGLE = 4;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const norm = (a) => ((a % 360) + 360) % 360;
  const angleDiff = (to, from) => ((to - from + 540) % 360 + 360) % 360 - 180;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const bearing = (from, to) => norm(Math.atan2(to.x - from.x, from.y - to.y) / RAD);
  const turn = (from, to, max) => norm(from + clamp(angleDiff(to, from), -max, max));

  // Küstenradius einer Insel in einer Richtung
  function coastRadius(isle, angle) {
    const s = isle.seed;
    return isle.r * (1 + 0.13 * Math.sin(3 * angle + s) + 0.08 * Math.sin(5 * angle + s * 2.3) + 0.04 * Math.sin(11 * angle + s * 5));
  }
  function depthAt(x, y) {
    let depth = 90;
    for (const isle of WORLD.islands) {
      const dx = x - isle.x, dy = y - isle.y;
      depth = Math.min(depth, (Math.hypot(dx, dy) - coastRadius(isle, Math.atan2(dy, dx))) / 6);
    }
    return depth; // negativ = Land
  }

  function pathClear(a, b) {
    const n = Math.ceil(dist(a, b) / 40);
    for (let i = 1; i <= n; i++) if (depthAt(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n) < 5) return false;
    return true;
  }

  // Inseln verdecken die Sicht
  function lineClear(a, b) {
    const n = Math.ceil(dist(a, b) / 100);
    for (let i = 1; i < n; i++) if (depthAt(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n) < 0) return false;
    return true;
  }

  const legs = WORLD.route.map((p, i) => {
    const q = WORLD.route[(i + 1) % WORLD.route.length];
    const a = { x: p[0], y: p[1] }, b = { x: q[0], y: q[1] };
    return { a, b, length: dist(a, b), heading: bearing(a, b) };
  });
  const routeLength = legs.reduce((n, l) => n + l.length, 0);
  function routePoint(s) {
    s = ((s % routeLength) + routeLength) % routeLength;
    for (const l of legs) {
      if (s <= l.length) {
        const t = s / l.length;
        return { x: l.a.x + (l.b.x - l.a.x) * t, y: l.a.y + (l.b.y - l.a.y) * t, heading: l.heading };
      }
      s -= l.length;
    }
    return { ...legs[0].a, heading: legs[0].heading };
  }
  // Position des Wachboots: pendelt auf der Außenseite neben dem Geleitzug
  function escortStation(s) {
    const p = routePoint(s.convoy + 100 + 550 * Math.sin(s.time / 130));
    const out = (p.heading - 90) * RAD, d = 380 + 150 * Math.sin(s.time / 90);
    return { x: p.x + Math.sin(out) * d, y: p.y - Math.cos(out) * d };
  }

  // type: U-Boot-Typ aus craft.js
  function newGame(type = 'standard') {
    const s = {
      version: 1, time: 0, status: 'playing',
      boat: { x: WORLD.start.x, y: WORLD.start.y, heading: WORLD.start.heading, targetHeading: WORLD.start.heading,
        speed: 0, throttle: 1, depth: 0, depthOrder: 0, battery: 1, scopeUp: false, type },
      waypoint: null, convoy: WORLD.convoyStart, ships: [], contacts: {}, recorded: {}, suspicion: 0,
      lastKnown: null, aground: false, torpedoes: [], ammo: CRAFT.of(type).ammo, reload: 0, fired: 0, sunk: 0,
    };
    for (const d of WORLD.ships) {
      const p = routePoint(s.convoy + d.offset);
      s.ships.push({ id: d.id, x: p.x, y: p.y, heading: p.heading });
    }
    const e = escortStation(s);
    s.ships.push({ id: WORLD.escort.id, x: e.x, y: e.y, heading: 90 });
    return s;
  }
  // Übung statt Einsatz: gleiche Regeln, andere Ausgangslage
  function newDrill(id) {
    const d = DRILLS[id], s = newGame();
    s.drill = { id, step: 0 };
    Object.assign(s.boat, { ...CENTRE, heading: 0, targetHeading: 0 }, d.start);
    s.ships = d.ships.filter((e) => !e.later).map((e) => ({ id: e.id, ...orbit(e, 0, 0) }));
    s.suspicion = d.suspicion || 0;
    if (s.suspicion) s.lastKnown = { x: s.boat.x, y: s.boat.y };
    return s;
  }
  // Ergänzt Spielstände aus der Zeit vor den Torpedos
  function upgrade(s) { return { torpedoes: [], ammo: TORPEDO.count, reload: 0, fired: 0, sunk: 0, ...s }; }
  const fullAmmo = (s) => CRAFT.of(s.boat.type).ammo;
  // Ein beschädigter Spielstand soll den Start nicht verhindern
  const usable = (s) => !!s && s.version === 1 && s.status === 'playing' && Number.isFinite(s.time) && Number.isFinite(s.boat?.x) && Number.isFinite(s.boat?.y)
    && Array.isArray(s.ships) && s.ships.length > 0 && s.ships.every((x) => defs[x?.id]) && !!s.contacts && !!s.recorded;
  const drillOf = (s) => (s.drill ? DRILLS[s.drill.id] : null);
  function stepDrill(s, events) {
    const d = drillOf(s);
    const now = d.steps[s.drill.step];
    if (!now || !now.done || !now.done(s)) return;
    events.push(nextStep(s) ? { type: 'drill', key: 'evStep' } : { type: 'end' });
  }
  // Geht zum nächsten Schritt, false = Übung zu Ende. Schritte ohne Bedingung schaltet die Oberfläche hiermit weiter.
  function nextStep(s) {
    const d = drillOf(s), step = d.steps[++s.drill.step];
    if (!step) { s.status = 'won'; return false; }
    for (const id of step.spawn || []) s.ships.push({ id, ...orbit(d.ships.find((e) => e.id === id), s.time, WORLD.convoySpeed) });
    if (step.remove) s.ships = s.ships.filter((x) => !step.remove.includes(x.id));
    if (step.suspicion) { s.suspicion = step.suspicion; s.lastKnown = { x: s.boat.x, y: s.boat.y }; }
    return true;
  }
  const defs = Object.fromEntries([...WORLD.ships, WORLD.escort].map((d) => [d.id, d]));
  const isSurfaced = (s) => s.boat.depth < 4;
  const canLook = (s) => s.boat.depth <= 13;

  function stepBoat(s, dt, events) {
    const b = s.boat, c = CRAFT.of(b.type);
    if (s.waypoint) {
      if (dist(b, s.waypoint) < 80) {
        s.waypoint = null; b.throttle = 1; b.targetHeading = b.heading;
        events.push({ type: 'waypoint', key: 'evWaypoint' });
      } else b.targetHeading = bearing(b, s.waypoint);
    }
    const surfaced = isSurfaced(s);
    let want = THROTTLE[b.throttle][surfaced ? 'surface' : 'submerged'] * (surfaced ? c.speed : c.dive);
    if (!surfaced && b.battery <= 0) want = clamp(want, -0.8, 0.8);
    b.speed += clamp(want - b.speed, -0.35 * dt, 0.35 * dt);
    const agility = Math.min(1, Math.abs(b.speed) / 1.5);
    b.heading = turn(b.heading, b.targetHeading, 3 * c.turn * agility * dt);

    const nx = b.x + Math.sin(b.heading * RAD) * b.speed * dt;
    const ny = b.y - Math.cos(b.heading * RAD) * b.speed * dt;
    const water = depthAt(nx, ny);
    if (water < 5 && water <= depthAt(b.x, b.y)) {
      if (!s.aground) events.push({ type: 'aground', key: 'evAground' });
      s.aground = true; b.speed = 0; b.throttle = 1; s.waypoint = null;
    } else {
      if (water > 8) s.aground = false;
      b.x = clamp(nx, 50, WORLD.size - 50);
      b.y = clamp(ny, 50, WORLD.size - 50);
    }
    const floor = Math.max(0, depthAt(b.x, b.y) - 4);
    const target = Math.min(DEPTHS[b.depthOrder].depth, floor);
    b.depth += clamp(target - b.depth, -0.9 * dt, 0.9 * dt);

    if (c.surface) return;
    const drain = (0.00008 + 0.000035 * b.speed * b.speed) / c.battery;
    const before = b.battery;
    b.battery = clamp(b.battery + (isSurfaced(s) ? 0.0015 : -drain) * dt, 0, 1);
    if (before >= 0.2 && b.battery < 0.2) events.push({ type: 'battery', key: 'evBattery' });
  }

  // --- Torpedos ---
  const canShoot = (s) => canLook(s) && (!s.drill || !!drillOf(s).torpedoes);
  // Diese vier Funktionen kennen weder Spielerboot noch Geleitzug und lassen sich in anderen Modi nutzen.
  // from und target brauchen x und y, target zusätzlich heading, v (Fahrt) und length.
  const launch = (from, heading) => ({ x: from.x, y: from.y, heading: norm(heading), run: 0 });
  // Bewegt den Torpedo, false = Reichweite zu Ende oder Land erreicht. Schritte bis 0,25 s verwenden.
  function moveTorpedo(t, dt, shot = TORPEDO) {
    const d = shot.speed * dt;
    t.x += Math.sin(t.heading * RAD) * d; t.y -= Math.cos(t.heading * RAD) * d; t.run += d;
    return t.run < (t.range || shot.range) && depthAt(t.x, t.y) > 3;
  }
  function torpedoHits(t, target) {
    const dx = t.x - target.x, dy = t.y - target.y, a = target.heading * RAD;
    return Math.abs(dx * Math.sin(a) - dy * Math.cos(a)) < target.length / 2 && Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < 12;
  }
  // Vorhalt: Richtung zum Treffpunkt, wenn das Ziel Kurs und Fahrt hält. null = nicht erreichbar.
  function leadBearing(from, target, shot = TORPEDO) {
    const dx = target.x - from.x, dy = target.y - from.y, v = target.v || 0;
    const vx = Math.sin(target.heading * RAD) * v, vy = -Math.cos(target.heading * RAD) * v;
    const a = shot.speed ** 2 - v * v, b = dx * vx + dy * vy;
    const t = (b + Math.sqrt(b * b + a * (dx * dx + dy * dy))) / a;
    if (t * shot.speed > shot.range) return null;
    return bearing(from, { x: target.x + vx * t, y: target.y + vy * t });
  }

  // Vorhalt für die gezielte Waffe des eigenen Boots
  const aimBearing = (s, target) => leadBearing(s.boat, target, CRAFT.of(s.boat.type).weapon === 'gun' ? GUN : TORPEDO);

  function fire(s, heading) {
    if (s.status !== 'playing' || !canShoot(s) || s.reload > 0 || s.ammo < 1) return false;
    s.torpedoes.push(launch(s.boat, heading));
    s.ammo--; s.fired++; s.reload = CRAFT.of(s.boat.type).reload;
    return true;
  }
  function stepTorpedoes(s, dt, events) {
    s.reload = Math.max(0, s.reload - dt);
    s.torpedoes = s.torpedoes.filter((t) => {
      const running = moveTorpedo(t, dt);
      const ship = s.ships.find((x) => x.sunkAt === undefined && torpedoHits(t, { ...x, length: defs[x.id].length }));
      if (ship) {
        ship.sunkAt = s.time;
        if (defs[ship.id].kind !== 'escort') s.sunk++;
        if (s.contacts[ship.id]) Object.assign(s.contacts[ship.id], { seen: false, heard: false });
        events.push({ type: 'hit', key: 'evHit', ship: ship.id });
        // Der Knall verrät, wo das Boot liegt
        if (s.ships.some((x) => x.sunkAt === undefined && defs[x.id].kind === 'escort')) {
          s.suspicion = Math.max(s.suspicion, Math.min(0.8, s.suspicion + 0.45));
          s.lastKnown = { x: s.boat.x, y: s.boat.y };
        }
        return false;
      }
      if (running) return true;
      events.push({ type: 'miss', key: 'evMiss' });
      return false;
    });
    if (s.drill && !s.ammo && !s.reload) s.ammo = fullAmmo(s);
    // Beim freien Üben tauchen versenkte Schiffe wieder auf
    if (s.drill && drillOf(s).respawn) for (const x of s.ships) if (s.time - x.sunkAt > SINK_SECONDS + 15) { delete x.sunkAt; delete s.recorded[x.id]; }
  }

  function stepShips(s, dt) {
    s.convoy = (s.convoy + WORLD.convoySpeed * dt) % routeLength;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) { ship.v = 0; continue; }
      const d = defs[ship.id], round = s.drill && drillOf(s).ships.find((e) => e.id === ship.id);
      if (d.kind !== 'escort') {
        const p = round ? orbit(round, s.time, WORLD.convoySpeed) : routePoint(s.convoy + d.offset);
        ship.x = p.x; ship.y = p.y; ship.v = WORLD.convoySpeed;
        ship.heading = turn(ship.heading, p.heading, 2 * dt);
        continue;
      }
      const hunting = s.suspicion > 0.4 && s.lastKnown;
      const goal = hunting ? s.lastKnown : round ? orbit(round, s.time, WORLD.convoySpeed) : escortStation(s);
      const away = dist(ship, goal);
      ship.v = 0;
      if (away < 15) continue;
      ship.heading = turn(ship.heading, bearing(ship, goal), 9 * dt);
      const v = Math.min(5.5, away / 10);
      const nx = ship.x + Math.sin(ship.heading * RAD) * v * dt;
      const ny = ship.y - Math.cos(ship.heading * RAD) * v * dt;
      if (depthAt(nx, ny) > 4) { ship.x = nx; ship.y = ny; ship.v = v; } else ship.heading = norm(ship.heading + 14 * dt);
    }
  }

  // Wie weit das Boot bemerkt werden kann
  function noticeRange(s, watcherKind) {
    const b = s.boat, c = CRAFT.of(b.type), noise = Math.abs(b.speed) * c.noise;
    if (isSurfaced(s)) return (watcherKind === 'escort' ? 1600 : 1000) * c.profile;
    if (watcherKind !== 'escort') return 0;
    if (canLook(s)) return 300 + noise * 120 + (b.scopeUp ? 250 : 0);
    return 150 + noise * 70;
  }
  function stepSuspicion(s, dt, events) {
    const before = s.suspicion;
    let rise = 0;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) continue;
      const r = noticeRange(s, defs[ship.id].kind), d = dist(ship, s.boat);
      if (d < r && (rise < 0.012 + 0.06 * (1 - d / r)) && (!canLook(s) || lineClear(ship, s.boat))) rise = Math.max(rise, 0.012 + 0.06 * (1 - d / r));
    }
    s.suspicion = clamp(s.suspicion + (rise || -0.01) * dt, 0, s.drill && drillOf(s).safe ? 0.99 : 1);
    if (rise) s.lastKnown = { x: s.boat.x, y: s.boat.y };
    if (before < 0.4 && s.suspicion >= 0.4) events.push({ type: 'alert', key: 'evAlert' });
    if (s.suspicion >= 1) { s.status = 'lost'; events.push({ type: 'end' }); }
  }

  function stepContacts(s, events) {
    const b = s.boat;
    const see = isSurfaced(s) ? RANGE.bridge : canLook(s) && b.scopeUp ? RANGE.scope : 0;
    const hear = !isSurfaced(s) && Math.abs(b.speed) < 2 ? RANGE.listen : 0;
    let fresh = false;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) continue;
      const d = dist(ship, b), c = s.contacts[ship.id];
      const seen = d < see && lineClear(b, ship), heard = !seen && d < hear;
      if (seen) {
        if (!c || s.time - c.time > 240) fresh = true;
        s.contacts[ship.id] = { x: ship.x, y: ship.y, heading: ship.heading, time: s.time, seen, heard: false };
      } else if (heard && !c) {
        fresh = true;
        s.contacts[ship.id] = { time: -1e9, seen: false, heard: true, x: 0, y: 0, heading: 0 };
      } else if (c) { c.seen = false; c.heard = heard; }
    }
    if (fresh) events.push({ type: 'contact', key: see ? 'evSeen' : 'evHeard' });
  }

  // view: { bearing } bei Blick durch Periskop oder von der Brücke, sonst null
  function stepRecording(s, dt, view, events) {
    s.aim = null;
    if (!view || !canLook(s)) return;
    let best = null;
    for (const d of WORLD.ships) {
      const ship = s.ships.find((x) => x.id === d.id);
      if (!ship || ship.sunkAt !== undefined) continue;
      const off = Math.abs(angleDiff(bearing(s.boat, ship), view.bearing)), range = dist(ship, s.boat);
      const see = isSurfaced(s) ? RANGE.bridge : RANGE.scope;
      if (off < RECORD_ANGLE && range < see && (!best || off < best.off) && lineClear(s.boat, ship)) best = { id: d.id, off, range };
    }
    if (!best) return;
    s.aim = { id: best.id, range: best.range, close: best.range < RANGE.record };
    const have = s.recorded[best.id] || 0;
    if (!s.aim.close || have >= 1) return;
    s.recorded[best.id] = Math.min(1, have + dt / RECORD_SECONDS);
    if (s.recorded[best.id] >= 1) {
      events.push({ type: 'recorded', key: canShoot(s) ? 'evRecorded' : 'evDrillRecorded', ship: best.id });
    }
  }
  const targetCount = (s) => s.ships.filter((x) => x.id !== WORLD.escort.id).length;

  function step(s, dt, view) {
    const events = [];
    if (s.status !== 'playing') return events;
    s.time += dt;
    stepBoat(s, dt, events);
    stepShips(s, dt);
    stepTorpedoes(s, dt, events);
    stepContacts(s, events);
    stepRecording(s, dt, view, events);
    stepSuspicion(s, dt, events);
    if (s.drill) { if (s.status === 'playing') stepDrill(s, events); return events; }
    if (s.status === 'playing' && dist(s.boat, WORLD.harbour) < WORLD.harbour.r) {
      if (s.sunk) { s.status = 'won'; events.push({ type: 'end' }); }
      else if (s.ammo < fullAmmo(s)) { s.ammo = fullAmmo(s); events.push({ type: 'refill', key: 'evRefill' }); }
    }
    return events;
  }

  const SIM = { THROTTLE, DEPTHS, RANGE, TORPEDO, GUN, SINK_SECONDS, defs, legs, routeLength, clamp, norm, angleDiff, dist, bearing, coastRadius, depthAt, pathClear, lineClear, usable,
    routePoint, escortStation, newGame, newDrill, drillOf, nextStep, targetCount, upgrade, canShoot, fire, launch, moveTorpedo, torpedoHits, leadBearing, aimBearing, step, stepBoat, isSurfaced, canLook, noticeRange };
  root.SIM = SIM;
  if (typeof module !== 'undefined') module.exports = SIM;
})(globalThis);
