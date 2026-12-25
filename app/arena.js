// Regeln der Arcade-Runde: mehrere U-Boote jagen sich in einem begrenzten Revier.
// Läuft nur auf dem Handy des Gastgebers. Jeder Spieler bekommt mit viewFor() nur das zu sehen, was sein Boot bemerkt.
// Boot und Torpedos folgen den Regeln aus sim.js. Alle Zahlen sind erfundene Spielwerte.
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const SIM = root.SIM || require('./sim.js');
  const RAD = Math.PI / 180;

  const RULES = {
    players: 6,
    goal: 1, // so viele Treffer gewinnen die Runde
    finale: 14, // Bordzeit nach dem entscheidenden Treffer, damit man ihn noch sieht
    pace: 4, // so viel schneller als im Einsatz vergeht die Zeit
    zone: { x: 5000, y: 4600, r: 2600 },
    ammo: 4, refill: 40, // Bordzeit, nach der ein Torpedo nachkommt
    down: 24, safe: 12, // Bordzeit bis zum neuen Boot und Schonzeit danach
    length: 80,
    drain: 5, charge: 3, // Batterie leert und lädt sich im Arcade-Modus schneller
    // Sichtweite [Beobachter][Ziel]: aufgetaucht oder nur mit Periskop über Wasser
    sight: { surface: { surface: 3000, scope: 900 }, scope: { surface: 2200, scope: 600 } },
    lock: 1800,
    // Sonar: zeigt Boote in der Nähe nur ungefähr und verrät dafür die eigene Richtung
    sonar: { range: 2600, deep: 1500, error: 260, wait: 80, heard: 4000, trace: 24, fresh: 60 },
  };
  const BOATS = [
    { name: { de: 'Hecht', en: 'Pike' }, color: '#c9553f' },
    { name: 'Otter', color: '#e8b23c' },
    { name: { de: 'Robbe', en: 'Seal' }, color: '#5fa8d3' },
    { name: { de: 'Luchs', en: 'Lynx' }, color: '#7fb069' },
    { name: { de: 'Falke', en: 'Falcon' }, color: '#b685c9' },
    { name: { de: 'Biber', en: 'Beaver' }, color: '#f3e8cf' },
  ];
  const boatId = (slot) => 'boot' + slot;
  BOATS.forEach((b, i) => { SIM.defs[boatId(i)] = { id: boatId(i), name: b.name, short: b.name, kind: 'sub' + i, length: RULES.length }; });

  const alive = (p) => p.sunkAt === null;
  const spawns = [];
  for (let a = 0; a < 360; a += 15) {
    const p = { x: RULES.zone.x + Math.sin(a * RAD) * 1900, y: RULES.zone.y - Math.cos(a * RAD) * 1900 };
    if (SIM.depthAt(p.x, p.y) > 40) spawns.push(p);
  }
  // Möglichst weit weg von allen anderen
  function place(arena, p) {
    const others = arena.players.filter((o) => o !== p && o.boat && alive(o));
    const room = (q) => Math.min(1e6, ...others.map((o) => SIM.dist(q, o.boat)));
    const best = Math.max(...spawns.map(room));
    const free = spawns.filter((q) => room(q) >= best - 1), at = free[Math.floor(arena.random() * free.length)];
    const heading = Math.round(SIM.norm(SIM.bearing(at, RULES.zone) + 90));
    p.boat = { x: at.x, y: at.y, heading, targetHeading: heading, speed: 0, throttle: 1, depth: 0, depthOrder: 0, battery: 1, scopeUp: false };
    Object.assign(p, { waypoint: null, aground: false, sunkAt: null, sunkBy: null, safeUntil: arena.time + RULES.safe, ammo: RULES.ammo, reload: 0, refill: 0,
      contacts: {}, recorded: {}, pinged: {}, sonar: 0, ping: null, aim: null, look: null, notice: 0 });
  }

  function newArena(slots, { goal = RULES.goal, random = Math.random } = {}) {
    const arena = { time: 0, goal, endAt: null, over: false, random, torpedoes: [], players: slots.map((slot) => ({ slot, id: boatId(slot), score: 0, order: 0, events: [] })) };
    for (const p of arena.players) place(arena, p);
    return arena;
  }
  const player = (arena, slot) => arena.players.find((p) => p.slot === slot);
  function tell(p, key, ship) { p.events.push(ship ? { key, ship } : { key }); }

  // Befehle kommen von anderen Handys und werden deshalb geprüft.
  const number = (v, a, b) => (Number.isFinite(v) ? SIM.clamp(v, a, b) : null);
  function order(arena, slot, o) {
    const p = player(arena, slot);
    if (!p || !o || !Number.isInteger(o.n)) return;
    p.order = o.n;
    if (!alive(p)) return;
    const throttle = number(o.throttle, 0, SIM.THROTTLE.length - 1), depth = number(o.depthOrder, 0, SIM.DEPTHS.length - 1), heading = number(o.targetHeading, -720, 720);
    if (throttle !== null) p.boat.throttle = Math.round(throttle);
    if (depth !== null) p.boat.depthOrder = Math.round(depth);
    if (heading !== null) p.boat.targetHeading = SIM.norm(heading);
    const x = number(o.waypoint?.x, 0, WORLD.size), y = number(o.waypoint?.y, 0, WORLD.size);
    p.waypoint = x === null || y === null ? null : inZone({ x, y }, 60);
  }
  // look: Blickrichtung durch Periskop oder von der Brücke, sonst null
  function look(arena, slot, bearing) {
    const p = player(arena, slot);
    if (p) p.look = number(bearing, -1e6, 1e6);
  }
  function fire(arena, slot, heading) {
    const p = player(arena, slot);
    if (!p || arena.over || arena.endAt !== null || !alive(p) || !Number.isFinite(heading) || !SIM.canLook(p) || p.reload > 0 || p.ammo < 1) return false;
    arena.torpedoes.push({ ...SIM.launch(p.boat, heading), owner: slot });
    p.ammo--; p.reload = SIM.TORPEDO.reload; p.safeUntil = 0;
    return true;
  }
  function sonar(arena, slot) {
    const p = player(arena, slot), S = RULES.sonar;
    if (!p || arena.over || arena.endAt !== null || !alive(p) || p.sonar > 0) return false;
    p.sonar = S.wait; p.ping = { t: arena.time, x: p.boat.x, y: p.boat.y };
    let echo = false;
    for (const o of arena.players) {
      if (o === p || !alive(o)) continue;
      const d = SIM.dist(p.boat, o.boat);
      if (d < S.heard) { o.pinged[p.id] = arena.time + S.trace; tell(o, 'arcPinged'); }
      if (p.contacts[o.id]?.seen || d > (SIM.canLook(o) ? S.range : S.deep) || !lineClear(p.boat, o.boat)) continue;
      const a = arena.random() * 2 * Math.PI, off = Math.sqrt(arena.random()) * S.error;
      p.contacts[o.id] = { x: o.boat.x + Math.sin(a) * off, y: o.boat.y + Math.cos(a) * off, heading: 0, time: arena.time, seen: false, heard: false, echo: true };
      echo = true;
    }
    tell(p, echo ? 'arcEcho' : 'arcNoEcho');
    return true;
  }
  function leave(arena, slot) {
    const p = player(arena, slot);
    if (!p) return;
    arena.players = arena.players.filter((o) => o !== p);
    arena.torpedoes = arena.torpedoes.filter((t) => t.owner !== slot);
    for (const o of arena.players) { delete o.contacts[p.id]; delete o.recorded[p.id]; tell(o, 'arcGone', p.id); }
    if (arena.players.length < 2) arena.over = true;
  }

  function inZone(p, margin = 0) {
    const z = RULES.zone, d = SIM.dist(p, z), max = z.r - margin;
    return d <= max ? { x: p.x, y: p.y } : { x: z.x + ((p.x - z.x) / d) * max, y: z.y + ((p.y - z.y) / d) * max };
  }

  function stepPlayer(arena, p, dt) {
    if (!alive(p)) { if (arena.time - p.sunkAt >= RULES.down) { place(arena, p); tell(p, 'arcNewBoat'); } return; }
    const b = p.boat, before = b.battery, events = [];
    b.scopeUp = p.look !== null && SIM.canLook(p) && !SIM.isSurfaced(p);
    SIM.stepBoat(p, dt, events);
    for (const e of events) tell(p, e.key);
    const change = b.battery - before;
    b.battery = SIM.clamp(before + change * (change < 0 ? RULES.drain : RULES.charge), 0, 1);
    const inside = inZone(b);
    if (inside.x !== b.x || inside.y !== b.y) {
      Object.assign(b, inside);
      if (!p.edge) tell(p, 'arcEdge');
      p.edge = true;
    } else if (SIM.dist(b, RULES.zone) < RULES.zone.r - 60) p.edge = false;
    p.reload = Math.max(0, p.reload - dt);
    p.sonar = Math.max(0, p.sonar - dt);
    p.refill = p.ammo < RULES.ammo ? p.refill + dt : 0;
    if (p.refill >= RULES.refill) { p.refill = 0; p.ammo++; }
  }

  function stepTorpedoes(arena, dt) {
    arena.torpedoes = arena.torpedoes.filter((t) => {
      const running = SIM.moveTorpedo(t, dt);
      // Auf Tauchtiefe „Tief“ laufen Torpedos über das Boot hinweg
      const hit = arena.endAt === null && arena.players.find((p) => p.slot !== t.owner && alive(p) && arena.time >= p.safeUntil && SIM.canLook(p)
        && SIM.torpedoHits(t, { x: p.boat.x, y: p.boat.y, heading: p.boat.heading, length: RULES.length }));
      if (hit) {
        const by = player(arena, t.owner);
        hit.sunkAt = arena.time; hit.sunkBy = by.id; hit.look = null; hit.boat.speed = 0; hit.waypoint = null;
        by.score++;
        if (by.score >= arena.goal) arena.endAt = arena.time + RULES.finale;
        tell(by, 'evHit', hit.id); tell(hit, 'arcSunk', by.id);
        for (const o of arena.players) {
          delete o.recorded[hit.id];
          delete o.contacts[hit.id];
          if (o !== by && o !== hit) tell(o, 'arcOther', hit.id);
        }
        return false;
      }
      const by = player(arena, t.owner);
      if (!running && by) tell(by, 'evMiss');
      return running;
    });
  }

  function sees(a, b) {
    const eye = SIM.isSurfaced(a) ? 'surface' : a.boat.scopeUp ? 'scope' : null, target = SIM.isSurfaced(b) ? 'surface' : b.boat.scopeUp ? 'scope' : null;
    return !!eye && !!target && SIM.dist(a.boat, b.boat) < RULES.sight[eye][target] && lineClear(a.boat, b.boat);
  }
  // Inseln verdecken die Sicht
  function lineClear(a, b) {
    const n = Math.ceil(SIM.dist(a, b) / 100);
    for (let i = 1; i < n; i++) if (SIM.depthAt(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n) < 0) return false;
    return true;
  }
  const hears = (a, b) => !SIM.isSurfaced(a) && Math.abs(a.boat.speed) < 2 && SIM.dist(a.boat, b.boat) < 300 + Math.abs(b.boat.speed) * 650;

  function stepSenses(arena, dt) {
    for (const p of arena.players) p.noticed = 0;
    for (const p of arena.players) {
      if (!alive(p)) continue;
      let fresh = null;
      for (const o of arena.players) {
        if (o === p || !alive(o)) continue;
        const c = p.contacts[o.id], seen = sees(p, o), pinged = p.pinged[o.id] > arena.time, heard = !seen && (pinged || hears(p, o));
        if (seen) {
          if (!c || (!c.seen && arena.time - c.time > 40)) fresh = 'arcSeen';
          p.contacts[o.id] = { x: o.boat.x, y: o.boat.y, heading: o.boat.heading, time: arena.time, seen, heard };
        } else if (c) { if (heard && !pinged && !c.heard && !c.seen && arena.time - c.time > 40) fresh = fresh || 'evHeard'; c.seen = false; c.heard = heard; } else if (heard) {
          if (!pinged) fresh = fresh || 'evHeard';
          p.contacts[o.id] = { x: 0, y: 0, heading: 0, time: -1e6, seen, heard };
        }
        // Wer das Ziel lange aus den Augen verliert, muss es neu erfassen
        if (!seen && p.recorded[o.id]) p.recorded[o.id] = Math.max(0, p.recorded[o.id] - dt / 40);
        o.noticed = Math.max(o.noticed, seen ? 1 : pinged ? 0.6 : heard ? 0.35 : 0);
      }
      if (fresh) tell(p, fresh);
      stepAim(arena, p, dt);
    }
    for (const p of arena.players) p.notice += SIM.clamp(p.noticed - p.notice, -0.15 * dt, 0.3 * dt);
  }
  function stepAim(arena, p, dt) {
    p.aim = null;
    if (p.look === null || !SIM.canLook(p)) return;
    let best = null;
    for (const o of arena.players) {
      if (!alive(o) || !p.contacts[o.id]?.seen) continue;
      const off = Math.abs(SIM.angleDiff(SIM.bearing(p.boat, o.boat), p.look));
      if (off < 5 && (!best || off < best.off)) best = { id: o.id, off, range: SIM.dist(p.boat, o.boat) };
    }
    if (!best) return;
    p.aim = { id: best.id, range: Math.round(best.range), close: best.range < RULES.lock };
    if (p.aim.close) p.recorded[best.id] = Math.min(1, (p.recorded[best.id] || 0) + dt / 4);
  }

  // Lässt echte Sekunden vergehen
  function step(arena, seconds) {
    let left = seconds * RULES.pace;
    while (left > 1e-6 && !arena.over) {
      const dt = Math.min(0.25, left); left -= dt;
      arena.time += dt;
      for (const p of arena.players) stepPlayer(arena, p, dt);
      stepTorpedoes(arena, dt);
      stepSenses(arena, dt);
      if (arena.endAt !== null && arena.time >= arena.endAt) arena.over = true;
    }
  }

  // --- Sicht eines Spielers, in derselben Form wie ein Spielstand aus sim.js ---
  const FAR = 1e6; // unbekannte Orte liegen weit draußen, dort zeichnet sie niemand
  const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
  function viewFor(arena, slot) {
    const p = player(arena, slot), b = p.boat, ships = [], contacts = {};
    for (const o of arena.players) {
      if (o === p) continue;
      const c = p.contacts[o.id], down = !alive(o);
      if (c) contacts[o.id] = { x: r1(c.x), y: r1(c.y), heading: Math.round(c.heading), time: r1(c.time), seen: c.seen, heard: c.heard, ...(c.echo ? { echo: true } : {}) };
      if (down || (c && c.seen)) {
        const q = o.boat;
        ships.push({ id: o.id, x: r1(q.x), y: r1(q.y), heading: r1(q.heading), v: r1(q.speed), low: !SIM.isSurfaced(o), ...(down ? { sunkAt: r1(o.sunkAt) } : {}) });
      } else {
        const a = c && c.heard ? SIM.bearing(b, o.boat) * RAD : c && c.echo ? SIM.bearing(b, c) * RAD : 0;
        ships.push({ id: o.id, x: Math.round(b.x + Math.sin(a) * FAR), y: Math.round(b.y - Math.cos(a) * FAR), heading: 0, v: 0 });
      }
    }
    // Blasenspuren sieht nur, wer hinausschaut. Eigene Torpedos sind immer auf der Karte.
    const eye = SIM.isSurfaced(p) || b.scopeUp;
    const torpedoes = arena.torpedoes.filter((t) => t.owner === slot || (eye && SIM.dist(t, b) < 900))
      .map((t) => ({ x: r1(t.x), y: r1(t.y), heading: r1(t.heading), run: r1(t.run) }));
    return {
      time: r3(arena.time), order: p.order,
      boat: { ...b, x: r1(b.x), y: r1(b.y), heading: r1(b.heading), targetHeading: r1(b.targetHeading), speed: r3(b.speed), depth: r1(b.depth), battery: r3(b.battery) },
      waypoint: p.waypoint && { x: Math.round(p.waypoint.x), y: Math.round(p.waypoint.y) }, aground: p.aground,
      ships, contacts, torpedoes, recorded: Object.fromEntries(Object.entries(p.recorded).map(([k, v]) => [k, r3(v)])), aim: p.aim,
      suspicion: r3(p.notice), ammo: p.ammo, reload: r1(p.reload / RULES.pace), sunk: p.score,
      arcade: { clock: Math.floor(arena.time / RULES.pace), goal: arena.goal, won: arena.endAt !== null, down: alive(p) ? 0 : Math.ceil((RULES.down - (arena.time - p.sunkAt)) / RULES.pace), by: p.sunkBy, sonar: Math.ceil(p.sonar / RULES.pace), ping: p.ping && arena.time - p.ping.t < 12 ? p.ping : null, rank: 1 + arena.players.filter((o) => o.score > p.score).length, of: arena.players.length },
    };
  }
  // Meldungen seit dem letzten Abruf
  function takeEvents(arena, slot) { const p = player(arena, slot), e = p.events; p.events = []; return e; }
  const scores = (arena) => arena.players.map((p) => ({ slot: p.slot, score: p.score })).sort((a, b) => b.score - a.score);

  root.ARENA = { RULES, BOATS, boatId, newArena, player, order, look, fire, sonar, leave, step, viewFor, takeEvents, scores, inZone };
  if (typeof module !== 'undefined') module.exports = root.ARENA;
})(globalThis);
