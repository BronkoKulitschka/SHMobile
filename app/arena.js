// Regeln der Arcade-Runde: U-Boote und Überwasserschiffe jagen sich in einem begrenzten Revier.
// Läuft nur auf dem Handy des Gastgebers. Jeder Spieler bekommt mit viewFor() nur das zu sehen, was sein Boot bemerkt.
// Boot und Torpedos folgen den Regeln aus sim.js. Alle Zahlen sind erfundene Spielwerte.
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const CRAFT = root.CRAFT || require('./craft.js');
  const SIM = root.SIM || require('./sim.js');
  const RAD = Math.PI / 180;

  const RULES = {
    players: 6,
    goal: 1, // so viele Treffer gewinnen die Runde
    finale: 14, // Bordzeit nach dem entscheidenden Treffer, damit man ihn noch sieht
    pace: 4, // so viel schneller als im Einsatz vergeht die Zeit
    zone: { x: 5000, y: 4600, r: 2600 },
    down: 24, safe: 12, // Bordzeit bis zum neuen Boot und Schonzeit danach
    drain: 5, charge: 3, // Batterie leert und lädt sich im Arcade-Modus schneller
    // Sichtweite [Beobachter][Ziel]: aufgetaucht oder nur mit Periskop über Wasser
    sight: { surface: { surface: 3000, scope: 900 }, scope: { surface: 2200, scope: 600 } },
    lock: 1800,
    // Schaden in Rumpfpunkten (craft.js). Wasserbomben treffen nur getauchte Boote, näher dran richtet mehr an.
    damage: { torpedo: 6, shell: 2 },
    bomb: { fuse: 6, reload: 5, blast: [[45, 4], [90, 2], [130, 1]], warn: 500 },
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
  // Legt fest, womit ein Platz fährt. kind ist der Schlüssel der Grafik in ART.SHIPS.
  function outfit(slot, type) {
    const b = BOATS[slot], id = boatId(slot);
    SIM.defs[id] = { id, name: b.name, short: b.name, kind: `${type}_${slot}`, length: CRAFT.of(type).length };
  }
  BOATS.forEach((_, i) => outfit(i, 'standard'));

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
    p.boat = { x: at.x, y: at.y, heading, targetHeading: heading, speed: 0, throttle: 1, depth: 0, depthOrder: 0, battery: 1, scopeUp: false, type: p.type, hull: CRAFT.of(p.type).hull, maxHull: CRAFT.of(p.type).hull };
    Object.assign(p, { waypoint: null, aground: false, sunkAt: null, sunkBy: null, safeUntil: arena.time + RULES.safe, ammo: CRAFT.of(p.type).arcadeAmmo, reload: 0, refill: 0,
      bombs: CRAFT.of(p.type).bombs, bombReload: 0, bombRefill: 0, warned: -1e6,
      contacts: {}, recorded: {}, pinged: {}, sonar: 0, ping: null, aim: null, look: null, notice: 0 });
  }

  // crafts: { Platz: Typ }, ohne Angabe fährt ein Platz das Standardboot
  function newArena(slots, { goal = RULES.goal, random = Math.random, crafts = {} } = {}) {
    const arena = { time: 0, goal, endAt: null, over: false, random, torpedoes: [], shells: [], charges: [], blasts: [],
      players: slots.map((slot) => ({ slot, id: boatId(slot), type: CRAFT.has(crafts[slot]) ? crafts[slot] : 'standard', score: 0, order: 0, events: [] })) };
    for (const p of arena.players) { outfit(p.slot, p.type); place(arena, p); }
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
    if (depth !== null && !CRAFT.of(p.type).surface) p.boat.depthOrder = Math.round(depth);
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
    const shot = { ...SIM.launch(p.boat, heading), owner: slot }, craft = CRAFT.of(p.type);
    // Granaten fallen kurz hinter dem angepeilten Ziel ins Wasser
    if (craft.weapon === 'gun') arena.shells.push({ ...shot, range: Math.min(SIM.GUN.range, (p.aim ? p.aim.range : SIM.GUN.range) + 200) });
    else arena.torpedoes.push(shot);
    p.ammo--; p.reload = craft.reload; p.safeUntil = 0;
    return true;
  }
  function bomb(arena, slot) {
    const p = player(arena, slot), B = RULES.bomb;
    if (!p || arena.over || arena.endAt !== null || !alive(p) || p.bombReload > 0 || p.bombs < 1) return false;
    arena.charges.push({ x: p.boat.x, y: p.boat.y, t: arena.time, owner: slot });
    p.bombs--; p.bombReload = B.reload; p.safeUntil = 0;
    for (const o of arena.players) if (o !== p && alive(o) && !SIM.isSurfaced(o) && SIM.dist(o.boat, p.boat) < B.warn && arena.time - o.warned > 20) { o.warned = arena.time; tell(o, 'arcSplash'); }
    return true;
  }
  function sonar(arena, slot) {
    const p = player(arena, slot), S = p && { ...RULES.sonar, ...CRAFT.of(p.type).sonar };
    if (!p || arena.over || arena.endAt !== null || !alive(p) || p.sonar > 0) return false;
    p.sonar = S.wait; p.ping = { t: arena.time, x: p.boat.x, y: p.boat.y };
    let echo = false;
    for (const o of arena.players) {
      if (o === p || !alive(o)) continue;
      const d = SIM.dist(p.boat, o.boat);
      if (d < S.heard) { o.pinged[p.id] = arena.time + S.trace; tell(o, 'arcPinged'); }
      if (p.contacts[o.id]?.seen || d > (SIM.canLook(o) ? S.range : S.deep) || !lineClear(p.boat, o.boat)) continue;
      const a = arena.random() * 2 * Math.PI, r = Math.round(S.near ? Math.min(S.error, Math.max(40, d * S.near)) : S.error), off = Math.sqrt(arena.random()) * r;
      p.contacts[o.id] = { x: o.boat.x + Math.sin(a) * off, y: o.boat.y + Math.cos(a) * off, heading: 0, time: arena.time, seen: false, heard: false, echo: true, r };
      echo = true;
    }
    tell(p, echo ? 'arcEcho' : 'arcNoEcho');
    return true;
  }
  function leave(arena, slot) {
    const p = player(arena, slot);
    if (!p) return;
    arena.players = arena.players.filter((o) => o !== p);
    for (const list of ['torpedoes', 'shells', 'charges']) arena[list] = arena[list].filter((t) => t.owner !== slot);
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
    p.bombReload = Math.max(0, p.bombReload - dt);
    const c = CRAFT.of(p.type);
    p.refill = p.ammo < c.arcadeAmmo ? p.refill + dt : 0;
    if (p.refill >= c.refill) { p.refill = 0; p.ammo++; }
    p.bombRefill = p.bombs < c.bombs ? p.bombRefill + dt : 0;
    if (p.bombRefill >= c.bombRefill) { p.bombRefill = 0; p.bombs++; }
  }

  // Schaden durch einen Gegner. Ohne Rumpfpunkte sinkt das Ziel.
  function harm(arena, hit, by, points) {
    hit.boat.hull = Math.max(0, hit.boat.hull - points);
    if (hit.boat.hull > 0) { tell(by, 'arcDamage', hit.id); tell(hit, 'arcHurt', by.id); return; }
    hit.sunkAt = arena.time; hit.sunkBy = by.id; hit.look = null; hit.boat.speed = 0; hit.waypoint = null;
    by.score++;
    if (by.score >= arena.goal) arena.endAt = arena.time + RULES.finale;
    tell(by, 'evHit', hit.id); tell(hit, 'arcSunk', by.id);
    for (const o of arena.players) {
      delete o.recorded[hit.id];
      delete o.contacts[hit.id];
      if (o !== by && o !== hit) tell(o, 'arcOther', hit.id);
    }
  }
  const open = (arena, p, owner) => arena.endAt === null && p.slot !== owner && alive(p) && arena.time >= p.safeUntil;
  const target = (p) => ({ x: p.boat.x, y: p.boat.y, heading: p.boat.heading, length: CRAFT.of(p.type).length });

  function stepTorpedoes(arena, dt) {
    arena.torpedoes = arena.torpedoes.filter((t) => {
      const running = SIM.moveTorpedo(t, dt), by = player(arena, t.owner);
      // Auf Tauchtiefe „Tief“ laufen Torpedos über das Boot hinweg
      const hit = arena.players.find((p) => open(arena, p, t.owner) && SIM.canLook(p) && SIM.torpedoHits(t, target(p)));
      if (hit) { harm(arena, hit, by, RULES.damage.torpedo); return false; }
      if (!running) tell(by, 'evMiss');
      return running;
    });
  }
  // Granaten treffen nur, was über Wasser ist. Kleine Schritte, damit keine durch ein Ziel hindurchspringt.
  function stepShells(arena, dt) {
    arena.shells = arena.shells.filter((q) => {
      let hit = null, flying = true;
      for (let i = 0; i < 2 && flying && !hit; i++) {
        flying = SIM.moveTorpedo(q, dt / 2, SIM.GUN);
        hit = arena.players.find((p) => open(arena, p, q.owner) && SIM.isSurfaced(p) && SIM.torpedoHits(q, target(p)));
      }
      if (flying && !hit) return true;
      arena.blasts.push({ x: q.x, y: q.y, t: arena.time, kind: 'shell', owner: q.owner });
      if (hit) harm(arena, hit, player(arena, q.owner), RULES.damage.shell);
      return false;
    });
  }
  function stepCharges(arena) {
    arena.blasts = arena.blasts.filter((q) => arena.time - q.t < 12);
    arena.charges = arena.charges.filter((q) => {
      if (arena.time - q.t < RULES.bomb.fuse) return true;
      arena.blasts.push({ x: q.x, y: q.y, t: arena.time, kind: 'depth', owner: q.owner });
      for (const p of arena.players) {
        if (!open(arena, p, q.owner) || SIM.isSurfaced(p)) continue;
        const d = SIM.dist(p.boat, q), ring = RULES.bomb.blast.find(([r]) => d < r);
        if (ring) harm(arena, p, player(arena, q.owner), ring[1]);
      }
      return false;
    });
  }

  function sees(a, b) {
    const eye = SIM.isSurfaced(a) ? 'surface' : a.boat.scopeUp ? 'scope' : null, target = SIM.isSurfaced(b) ? 'surface' : b.boat.scopeUp ? 'scope' : null;
    return !!eye && !!target && SIM.dist(a.boat, b.boat) < RULES.sight[eye][target] * (target === 'surface' ? CRAFT.of(b.type).profile : 1) && lineClear(a.boat, b.boat);
  }
  // Inseln verdecken die Sicht
  function lineClear(a, b) {
    const n = Math.ceil(SIM.dist(a, b) / 100);
    for (let i = 1; i < n; i++) if (SIM.depthAt(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n) < 0) return false;
    return true;
  }
  // Horchen geht getaucht oder mit einem Horchgerät an Bord, aber nur bei kleiner Fahrt
  const hears = (a, b) => (!SIM.isSurfaced(a) || !!CRAFT.of(a.type).listen) && Math.abs(a.boat.speed) < 2.1 && SIM.dist(a.boat, b.boat) < 300 + Math.abs(b.boat.speed) * 650 * CRAFT.of(b.type).noise;

  function stepSenses(arena, dt) {
    for (const p of arena.players) p.noticed = 0;
    for (const p of arena.players) {
      if (!alive(p)) continue;
      let fresh = null, who = null;
      for (const o of arena.players) {
        if (o === p || !alive(o)) continue;
        const c = p.contacts[o.id], seen = sees(p, o), pinged = p.pinged[o.id] > arena.time, heard = !seen && (pinged || hears(p, o));
        if (seen) {
          if (!c || (!c.seen && arena.time - c.time > 40)) fresh = 'arcSeen', who = o.id;
          p.contacts[o.id] = { x: o.boat.x, y: o.boat.y, heading: o.boat.heading, time: arena.time, seen, heard };
        } else if (c) { if (heard && !pinged && !c.heard && !c.seen && arena.time - c.time > 40) fresh = fresh || 'evHeard'; c.seen = false; c.heard = heard; } else if (heard) {
          if (!pinged) fresh = fresh || 'evHeard';
          p.contacts[o.id] = { x: 0, y: 0, heading: 0, time: -1e6, seen, heard };
        }
        // Wer das Ziel lange aus den Augen verliert, muss es neu erfassen
        if (!seen && p.recorded[o.id]) p.recorded[o.id] = Math.max(0, p.recorded[o.id] - dt / 40);
        o.noticed = Math.max(o.noticed, seen ? 1 : pinged ? 0.6 : heard ? 0.35 : 0);
      }
      if (fresh) tell(p, fresh, fresh === 'arcSeen' ? who : undefined);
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
      stepTorpedoes(arena, dt); stepShells(arena, dt); stepCharges(arena);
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
      if (c) contacts[o.id] = { x: r1(c.x), y: r1(c.y), heading: Math.round(c.heading), time: r1(c.time), seen: c.seen, heard: c.heard, ...(c.echo ? { echo: true, r: c.r } : {}) };
      if (down || (c && c.seen)) {
        const q = o.boat;
        ships.push({ id: o.id, type: o.type, x: r1(q.x), y: r1(q.y), heading: r1(q.heading), v: r1(q.speed), low: !SIM.isSurfaced(o), hurt: r1(1 - q.hull / q.maxHull), ...(down ? { sunkAt: r1(o.sunkAt) } : {}) });
      } else {
        const a = c && c.heard ? SIM.bearing(b, o.boat) * RAD : c && c.echo ? SIM.bearing(b, c) * RAD : 0;
        ships.push({ id: o.id, x: Math.round(b.x + Math.sin(a) * FAR), y: Math.round(b.y - Math.cos(a) * FAR), heading: 0, v: 0 });
      }
    }
    // Blasenspuren sieht nur, wer hinausschaut. Eigene Torpedos sind immer auf der Karte.
    const eye = SIM.isSurfaced(p) || b.scopeUp;
    const torpedoes = arena.torpedoes.filter((t) => t.owner === slot || (eye && SIM.dist(t, b) < 900))
      .map((t) => ({ x: r1(t.x), y: r1(t.y), heading: r1(t.heading), run: r1(t.run) }));
    const near = (list, range) => list.filter((q) => q.owner === slot || SIM.dist(q, b) < range);
    return {
      time: r3(arena.time), order: p.order,
      boat: { ...b, color: BOATS[slot].color, x: r1(b.x), y: r1(b.y), heading: r1(b.heading), targetHeading: r1(b.targetHeading), speed: r3(b.speed), depth: r1(b.depth), battery: r3(b.battery) },
      waypoint: p.waypoint && { x: Math.round(p.waypoint.x), y: Math.round(p.waypoint.y) }, aground: p.aground,
      ships, contacts, torpedoes,
      shells: arena.shells.filter((q) => q.owner === slot || (eye && SIM.dist(q, b) < 2500)).map((q) => ({ x: r1(q.x), y: r1(q.y), heading: r1(q.heading), run: r1(q.run), range: Math.round(q.range) })),
      charges: near(arena.charges, 900).map((q) => ({ x: r1(q.x), y: r1(q.y), t: r1(q.t) })),
      blasts: near(arena.blasts, 3000).map((q) => ({ x: r1(q.x), y: r1(q.y), t: r1(q.t), kind: q.kind })),
      recorded: Object.fromEntries(Object.entries(p.recorded).map(([k, v]) => [k, r3(v)])), aim: p.aim,
      suspicion: r3(p.notice), ammo: p.ammo, reload: r1(p.reload / RULES.pace), bombs: p.bombs, bombReload: r1(p.bombReload / RULES.pace), sunk: p.score,
      arcade: { clock: Math.floor(arena.time / RULES.pace), goal: arena.goal, won: arena.endAt !== null, down: alive(p) ? 0 : Math.ceil((RULES.down - (arena.time - p.sunkAt)) / RULES.pace), by: p.sunkBy, sonar: Math.ceil(p.sonar / RULES.pace), ping: p.ping && arena.time - p.ping.t < 12 ? p.ping : null, rank: 1 + arena.players.filter((o) => o.score > p.score).length, of: arena.players.length },
    };
  }
  // Meldungen seit dem letzten Abruf
  function takeEvents(arena, slot) { const p = player(arena, slot), e = p.events; p.events = []; return e; }
  const scores = (arena) => arena.players.map((p) => ({ slot: p.slot, score: p.score })).sort((a, b) => b.score - a.score);

  root.ARENA = { RULES, BOATS, boatId, outfit, newArena, player, order, look, fire, bomb, sonar, leave, step, viewFor, takeEvents, scores, inZone };
  if (typeof module !== 'undefined') module.exports = root.ARENA;
})(globalThis);
