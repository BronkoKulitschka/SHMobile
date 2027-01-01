// Regeln der Arcade-Runde: U-Boote und Überwasserschiffe jagen sich in einem begrenzten Revier.
// Zwei Spielstile: „tactic“ mit allen Räumen und Geräten der Karriere, „fast“ auf Zeit mit Karte und Periskop (STYLES).
// Läuft nur auf dem Handy des Gastgebers. Jeder Spieler bekommt mit viewFor() nur das zu sehen, was sein Boot bemerkt.
// Boot und Torpedos folgen den Regeln aus sim.js. Alle Zahlen sind erfundene Spielwerte.
(function (root) {
  const WORLD = root.WORLD || require('./world.js');
  const CRAFT = root.CRAFT || require('./craft.js');
  const SIM = root.SIM || require('./sim.js');
  const CHARTS = root.CHARTS || require('./charts.js');
  const RAD = Math.PI / 180;

  const RULES = {
    players: 6,
    goal: 1, // so viele Treffer gewinnen die Runde
    finale: 14, // Bordzeit nach dem entscheidenden Treffer, damit man ihn noch sieht
    pace: 2, // so viel schneller als im Einsatz vergeht die Zeit
    // Reviere: start = Abstand der Startplätze von der Mitte
    zone: { x: 5000, y: 4600, r: 2600, start: 1900 },
    duel: { x: 3000, y: 4200, r: 2000, start: 1600 }, // zu zweit kleiner und ohne Insel in der Mitte, damit man sich schnell findet
    // Schiffe auf eigenen Karten: Dann zählen Punkte statt Treffer, ein Spieler bringt mehr als ein Schiff
    points: { goal: 3, player: 2, ship: 1 },
    // Begleitboote auf eigenen Karten jagen U-Boote. notice: so weit bemerken sie eins, forget: so lange suchen sie weiter
    escort: { notice: { surface: 1400, scope: 450 }, forget: 40, speed: 5.5, reach: 70, pattern: 2, gap: 3, wait: 40, gunRange: 1100, gunWait: 12 },
    down: 24, safe: 12, // Bordzeit bis zum neuen Boot und Schonzeit danach
    power: 3, // Batterie leert und lädt sich im Arcade-Modus schneller
    decoys: 2, hush: 0.5, // Köder je U-Boot. Solange einer läuft, hört man das Boot selbst nur auf den Bruchteil hush
    // Sichtweite [Beobachter][Ziel]: aufgetaucht oder nur mit Periskop über Wasser. Schiffe ohne Spieler sieht man durchs Periskop so weit wie von der Brücke
    sight: { surface: { surface: 3000, scope: 900 }, scope: { surface: 2200, scope: 600 } },
    lock: 1800,
    // Schaden in Rumpfpunkten (craft.js). Wasserbomben treffen nur getauchte Boote, näher dran richtet mehr an.
    damage: { torpedo: 6, shell: 2, ram: 3 }, // ram: höchstens so viel bei einem Zusammenstoß
    bomb: { fuse: 6, reload: 5, blast: [[45, 4], [90, 2], [130, 1]], warn: 500 },
    // Sonar: zeigt Boote in der Nähe nur ungefähr und verrät dafür die eigene Richtung
    sonar: { range: 2600, deep: 1500, error: 260, wait: 80, heard: 4000, trace: 24, fresh: 60 },
    // Suchflugzeug: meldet U-Boote nur ungefähr und mit Glück, tief getauchte nie. Wer darunter fährt, wird gewarnt.
    // Zum Start muss das Schiff langsam fahren (slow), danach dauert es lange bis zum nächsten Flug (wait).
    plane: { speed: 45, reach: 2200, circle: 350, search: 70, wait: 200, first: 60, slow: 3, look: 10,
      spot: { surface: { range: 700, chance: 0.6, r: 220 }, scope: { range: 350, chance: 0.25, r: 300 } }, near: 1000, seen: 1800 },
  };
  // Was der schnelle Stil anders macht. Zeiten in Bordzeit, bei pace 6 sind 6 davon eine echte Sekunde.
  // limit: Länge der Runde, dive: so viel schneller wechselt die Tiefe, air: so lange reicht die Batterie auf „Tief“, fill: so lange lädt sie danach,
  // supply: so viel schneller kommt Munition nach, scope: so weit fällt ein Boot auf Periskoptiefe auf, near: so nah hört man jedes Boot
  const FAST = { pace: 6, limit: 1080, dive: 3, air: 120, fill: 48, supply: 2, down: 18, safe: 18, scope: 1600, near: 900, back: 60,
    zone: { x: 3000, y: 4200, r: 2000, start: 1600 }, duel: { x: 3000, y: 4200, r: 1400, start: 1100 } };
  const STYLES = { fast: { ...RULES, ...FAST }, tactic: RULES };
  const isStyle = (v) => Object.hasOwn(STYLES, v);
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
  // Schiffe der Karte sind für Sicht, Horchen und Treffer wie Spielerboote gebaut, nur ohne Platz (slot)
  const bodies = (arena) => [...arena.players, ...arena.ships];
  const lengthOf = (p) => (p.npc ? SIM.defs[p.id].length : CRAFT.of(p.type).length);
  function trafficOf(chart, zone) {
    return chart.ships.filter((s) => SIM.dist(s, zone) < zone.r).map((s) => {
      const group = CHARTS.groupOf(s), at = SIM.pathPoint(SIM.pathOf(group), 0), hull = (SIM.defs[s.id].hull || 1) * RULES.damage.torpedo;
      return { id: s.id, npc: true, type: 'standard', group, way: 0, sunkAt: null, safeUntil: 0, hunt: null, bombs: 0, bombAt: 0, gunAt: 0,
        boat: { x: at.x, y: at.y, heading: at.heading, speed: 0, depth: 0, scopeUp: false, hull, maxHull: hull } };
    });
  }
  // Startplätze im tiefen Wasser
  function spawnsIn(zone) {
    const spawns = [], r = zone.start;
    for (let a = 0; a < 360; a += 15) {
      const p = { x: zone.x + Math.sin(a * RAD) * r, y: zone.y - Math.cos(a * RAD) * r };
      if (SIM.depthAt(p.x, p.y) > 40) spawns.push(p);
    }
    return spawns;
  }
  // Möglichst weit weg von allen anderen
  function place(arena, p) {
    const others = bodies(arena).filter((o) => o !== p && o.boat && alive(o));
    const room = (q) => Math.min(1e6, ...others.map((o) => SIM.dist(q, o.boat)));
    const best = Math.max(...arena.spawns.map(room));
    const free = arena.spawns.filter((q) => room(q) >= best - 1), at = free[Math.floor(arena.random() * free.length)];
    const heading = Math.round(SIM.norm(SIM.bearing(at, arena.zone) + 90));
    p.boat = { x: at.x, y: at.y, heading, targetHeading: heading, speed: 0, throttle: arena.fast ? 4 : 1, depth: 0, depthOrder: 0, battery: 1, scopeUp: false, type: p.type, hull: CRAFT.of(p.type).hull, maxHull: CRAFT.of(p.type).hull };
    Object.assign(p, { waypoint: null, aground: false, sunkAt: null, sunkBy: null, safeUntil: arena.time + arena.rules.safe, ammo: CRAFT.of(p.type).arcadeAmmo, reload: 0, refill: 0,
      bombs: CRAFT.of(p.type).bombs, bombReload: 0, bombRefill: 0, splashed: -1e6,
      plane: null, planeWait: RULES.plane.first, planeWarned: -1e6, spotted: -1e6,
      contacts: {}, recorded: {}, pinged: {}, sonar: 0, ping: null, aim: null, look: null, notice: 0, status: 'playing', time: arena.time });
    if (arena.fast) p.quick = arena.rules.dive;
    // Im Duell gibt es nur schnelle Torpedos, damit jeder ihre Blasenspur sehen kann
    else Object.assign(p, { bay: SIM.newBay(CRAFT.of(p.type), CRAFT.of(p.type).arcadeAmmo, 0), power: RULES.power, machine: { ...SIM.CREW, heat: SIM.CREW_HEAT }, damage: SIM.noDamage(), repair: null, decoys: CRAFT.of(p.type).surface ? 0 : RULES.decoys, decoy: null, decoyWait: 0, rammed: [], warned: -1e6 });
  }

  // crafts: { Platz: Typ }, ohne Angabe fährt ein Platz das Standardboot
  // chart: eigene Karte aus charts.js, sonst die Spielwelt
  // style: Schlüssel aus STYLES
  function newArena(slots, { goal, random = Math.random, crafts = {}, chart = null, style = 'tactic' } = {}) {
    WORLD.use(chart);
    const fast = style === 'fast', rules = STYLES[style], field = (r) => { const q = slots.length > 2 ? r.zone : r.duel; return chart ? { ...q, ...chart.zone } : q; }, starts = (z) => (chart ? CHARTS.spawns(z) : spawnsIn(z));
    let zone = field(rules), spawns = starts(zone);
    // Zwischen vielen Inseln ist das kleine Revier manchmal zu eng, dann gilt das große
    if (fast && spawns.length < slots.length) { zone = field(RULES); spawns = starts(zone); }
    const ships = chart ? trafficOf(chart, zone) : [];
    const arena = { time: 0, style, fast, rules, chart, ships, goal: fast ? null : goal ?? (ships.length ? RULES.points.goal : RULES.goal), points: !fast && ships.length > 0, zone, spawns, endAt: null, over: false, random, torpedoes: [], shells: [], charges: [], blasts: [], rammed: new Set(),
      players: slots.map((slot) => ({ slot, id: boatId(slot), type: CRAFT.has(crafts[slot]) ? crafts[slot] : 'standard', score: 0, order: 0, events: [] })) };
    for (const p of arena.players) { outfit(p.slot, p.type); place(arena, p); }
    if (!fast) for (const p of arena.players) p.brief = briefFor(arena, p);
    return arena;
  }
  // Befehl zum Rundenbeginn für den Funkraum: Ziel und die Sektoren, in denen Gegner und Schiffe beim Start stehen
  function briefFor(arena, p) {
    const where = (list) => [...new Set(list.map((o) => SIM.sectorOf(o.boat)))].sort();
    return { goal: arena.goal, points: arena.points, foes: where(arena.players.filter((o) => o !== p)), ships: where(arena.ships.filter((s) => !SIM.isEscort(s.id))) };
  }
  const player = (arena, slot) => arena.players.find((p) => p.slot === slot);
  // Wem ein Geschoss gehört: Platz eines Spielers oder id eines Begleitboots
  const shooter = (arena, owner) => player(arena, owner) || arena.ships.find((s) => s.id === owner);
  function tell(p, key, ship) { if (p.npc) return; p.events.push(ship ? { key, ship } : { key }); }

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
    p.waypoint = x === null || y === null ? null : inZone({ x, y }, arena.zone, 60);
    if (arena.fast) return;
    if (o.repair === null || SIM.SYSTEMS.includes(o.repair)) p.repair = o.repair;
    const m = o.machine;
    if (!m) return;
    if (['diesel', 'electric'].includes(m.drive)) SIM.setMachine(p, { drive: m.drive });
    for (const k of ['trim', 'pump', 'mix']) if (Number.isFinite(m[k])) SIM.setMachine(p, { [k]: m[k] });
  }
  // Der Spieler dichtet im Maschinenraum selbst ein Leck ab oder setzt eine Sicherung ein, n: Handgriffe
  function mend(arena, slot, k, n) {
    const p = player(arena, slot), turns = number(n, 0, 3);
    if (p && !arena.fast && alive(p) && turns !== null && ['engine', 'battery', 'tubes'].includes(k)) SIM.handRepair(p, k, turns);
  }
  // Ein Handgriff im Torpedoraum oder act „pick“: Rohr i für den nächsten Schuss wählen
  function load(arena, slot, i, act, kind) {
    const p = player(arena, slot);
    if (!p || arena.over || !alive(p) || !p.bay?.tubes[i] || !Number.isInteger(i)) return false;
    if (act === 'pick') { p.bay.pick = i; return true; }
    return SIM.work(p, i, act, kind);
  }
  function decoy(arena, slot) {
    const p = player(arena, slot);
    if (!p || arena.fast || arena.over || !alive(p) || !SIM.dropDecoy(p)) return false;
    tell(p, 'evDecoy');
    return true;
  }
  // look: Blickrichtung durch Periskop oder von der Brücke, sonst null. zoom: Vergrößerung
  function look(arena, slot, bearing, zoom) {
    const p = player(arena, slot);
    if (p) { p.look = number(bearing, -1e6, 1e6); p.zoom = number(zoom, 1, 10) ?? 4; }
  }
  // range: am Torpedo eingestellte Entfernung, nur im taktischen Stil
  function fire(arena, slot, heading, range) {
    const p = player(arena, slot);
    if (!p || arena.over || arena.endAt !== null || !alive(p) || !Number.isFinite(heading) || !SIM.canLook(p) || p.reload > 0 || p.ammo < 1) return false;
    if (p.bay && !SIM.release(p)) return false;
    const shot = { ...SIM.launch(p.boat, heading), owner: slot }, craft = CRAFT.of(p.type);
    // Granaten fallen kurz hinter dem angepeilten Ziel ins Wasser
    if (craft.weapon === 'gun') arena.shells.push({ ...shot, range: Math.min(SIM.GUN.range, (p.aim ? p.aim.range : SIM.GUN.range) + 200) });
    else arena.torpedoes.push(arena.fast || !Number.isFinite(range) ? shot : { ...shot, fuse: SIM.fuseFor(p.boat, heading, SIM.clamp(range, SIM.FUSE.min, SIM.FUSE.max), bodies(arena).filter((o) => o !== p && alive(o) && p.recorded[o.id] >= 1).map((o) => ({ ...target(o), v: o.boat.speed }))) });
    if (!p.bay) { p.ammo--; p.reload = craft.reload; }
    p.safeUntil = 0;
    return true;
  }
  function bomb(arena, slot) {
    const p = player(arena, slot), B = RULES.bomb;
    if (!p || arena.over || arena.endAt !== null || !alive(p) || p.bombReload > 0 || p.bombs < 1) return false;
    arena.charges.push({ x: p.boat.x, y: p.boat.y, t: arena.time, owner: slot });
    p.bombs--; p.bombReload = B.reload; p.safeUntil = 0;
    for (const o of arena.players) if (o !== p && alive(o) && !SIM.isSurfaced(o) && SIM.dist(o.boat, p.boat) < B.warn && arena.time - o.splashed > 20) { o.splashed = arena.time; tell(o, 'arcSplash'); }
    return true;
  }
  // Köder, auf den andere hereinfallen, solange das Boot selbst getaucht ist
  const lure = (o) => (o.decoy && !SIM.isSurfaced(o) ? o.decoy : null);
  // Ungefährer Ort: Das Boot ist irgendwo in einem Kreis mit Radius r
  function echo(arena, p, o, r) {
    const at = lure(o) || o.boat, a = arena.random() * 2 * Math.PI, off = Math.sqrt(arena.random()) * r;
    p.contacts[o.id] = { x: at.x + Math.sin(a) * off, y: at.y + Math.cos(a) * off, heading: 0, time: arena.time, seen: false, heard: false, echo: true, r };
  }
  function sonar(arena, slot) {
    const p = player(arena, slot), S = p && { ...RULES.sonar, ...CRAFT.of(p.type).sonar };
    if (!p || arena.over || arena.endAt !== null || !alive(p) || p.sonar > 0) return false;
    p.sonar = S.wait; p.ping = { t: arena.time, x: p.boat.x, y: p.boat.y };
    let found = false;
    for (const o of bodies(arena)) {
      if (o === p || !alive(o)) continue;
      const d = SIM.dist(p.boat, o.boat);
      if (d < S.heard && !o.npc) { o.pinged[p.id] = arena.time + S.trace; tell(o, 'arcPinged'); }
      if (p.contacts[o.id]?.seen || d > (SIM.canLook(o) ? S.range : S.deep) || !SIM.lineClear(p.boat, o.boat)) continue;
      echo(arena, p, o, Math.round(S.near ? Math.min(S.error, Math.max(40, d * S.near)) : S.error));
      found = true;
    }
    tell(p, found ? 'arcEcho' : 'arcNoEcho');
    return true;
  }
  // Schickt das Flugzeug über ein Gebiet. Ist es weiter weg als erlaubt, sucht es am Rand der Reichweite.
  function plane(arena, slot, to) {
    const p = player(arena, slot), P = RULES.plane, x = number(to?.x, 0, WORLD.size), y = number(to?.y, 0, WORLD.size);
    if (!p || x === null || y === null || arena.over || arena.endAt !== null || !alive(p) || !CRAFT.of(p.type).plane || p.plane || p.planeWait > 0) return false;
    if (Math.abs(p.boat.speed) > P.slow) { tell(p, 'arcPlaneSlow'); return false; }
    const goal = inZone({ x, y }, arena.zone), far = SIM.dist(p.boat, goal), k = Math.min(1, P.reach / Math.max(1, far));
    p.plane = { x: p.boat.x, y: p.boat.y, heading: SIM.bearing(p.boat, goal), goal: { x: p.boat.x + (goal.x - p.boat.x) * k, y: p.boat.y + (goal.y - p.boat.y) * k }, phase: 'out', left: P.search, look: P.look };
    p.safeUntil = 0; tell(p, 'arcPlaneGo');
    return true;
  }
  function stepPlane(arena, p, dt) {
    const f = p.plane, P = RULES.plane;
    if (!f) { p.planeWait = Math.max(0, p.planeWait - dt); return; }
    const home = f.phase === 'back', centre = home ? p.boat : f.goal, d = SIM.dist(f, centre);
    if (home && d < 60) { p.plane = null; p.planeWait = P.wait; tell(p, 'arcPlaneBack'); return; }
    if (f.phase === 'out' && d < P.circle) f.phase = 'search';
    // Beim Suchen kreist es: quer zum Mittelpunkt, zu weit draußen wieder etwas hinein
    const want = SIM.bearing(f, centre) + (f.phase === 'search' ? 90 - SIM.clamp((d - P.circle) / 4, -50, 50) : 0);
    f.heading = SIM.norm(f.heading + SIM.clamp(SIM.angleDiff(want, f.heading), -40 * dt, 40 * dt));
    f.x += Math.sin(f.heading * RAD) * P.speed * dt; f.y -= Math.cos(f.heading * RAD) * P.speed * dt;
    for (const o of arena.players) if (o !== p && alive(o) && !CRAFT.of(o.type).surface && SIM.dist(f, o.boat) < P.near && arena.time - o.planeWarned > 60) { o.planeWarned = arena.time; tell(o, 'arcPlaneNear'); }
    if (f.phase !== 'search') return;
    f.left -= dt; f.look -= dt;
    if (f.left <= 0) f.phase = 'back';
    if (f.look > 0) return;
    f.look = P.look;
    for (const o of arena.players) {
      const spot = SIM.isSurfaced(o) ? P.spot.surface : SIM.canLook(o) ? P.spot.scope : null;
      if (o === p || !alive(o) || CRAFT.of(o.type).surface || !spot || p.contacts[o.id]?.seen || SIM.dist(f, o.boat) > spot.range || arena.random() > spot.chance) continue;
      echo(arena, p, o, spot.r);
      if (arena.time - p.spotted > 30) { p.spotted = arena.time; tell(p, 'arcPlaneSpot'); }
    }
  }
  function leave(arena, slot) {
    const p = player(arena, slot);
    if (!p) return;
    arena.players = arena.players.filter((o) => o !== p);
    for (const list of ['torpedoes', 'shells', 'charges']) arena[list] = arena[list].filter((t) => t.owner !== slot);
    for (const o of arena.players) { delete o.contacts[p.id]; delete o.recorded[p.id]; tell(o, 'arcGone', p.id); }
    if (arena.players.length < 2) arena.over = true;
  }

  function inZone(p, z, margin = 0) {
    const d = SIM.dist(p, z), max = z.r - margin;
    return d <= max ? { x: p.x, y: p.y } : { x: z.x + ((p.x - z.x) / d) * max, y: z.y + ((p.y - z.y) / d) * max };
  }

  function stepPlayer(arena, p, dt) {
    if (!alive(p)) { if (arena.time - p.sunkAt >= arena.rules.down) { place(arena, p); tell(p, 'arcNewBoat'); } return; }
    const b = p.boat, before = b.battery, events = [], hurt = p.damage || {};
    p.time = arena.time;
    b.scopeUp = p.look !== null && SIM.canLook(p) && !SIM.isSurfaced(p);
    SIM.stepBoat(p, dt, events);
    SIM.stepBay(p, dt, events);
    if (p.machine) { SIM.stepMachine(p, dt, events); SIM.stepRepair(p, dt, events); }
    if (arena.fast) stepFast(arena, p, before, dt, events);
    for (const e of events) tell(p, e.key);
    const inside = inZone(b, arena.zone);
    if (inside.x !== b.x || inside.y !== b.y) {
      Object.assign(b, inside);
      if (!p.edge) tell(p, 'arcEdge');
      if (arena.fast) { p.waypoint = null; b.targetHeading = SIM.bearing(b, arena.zone); } // dreht von selbst um
      p.edge = true;
    } else if (SIM.dist(b, arena.zone) < arena.zone.r - 60) p.edge = false;
    p.reload = Math.max(0, p.reload - dt * (p.bay ? 1 : 1 - 0.6 * (hurt.tubes || 0)));
    p.sonar = Math.max(0, p.sonar - dt);
    p.bombReload = Math.max(0, p.bombReload - dt);
    const c = CRAFT.of(p.type), more = dt * (arena.rules.supply || 1);
    p.refill = p.ammo < c.arcadeAmmo ? p.refill + more : 0;
    if (p.refill >= c.refill) { p.refill = 0; p.ammo++; if (p.bay) p.bay.rack.fast++; }
    p.bombRefill = p.bombs < c.bombs ? p.bombRefill + more : 0;
    if (p.bombRefill >= c.bombRefill) { p.bombRefill = 0; p.bombs++; }
  }

  // Der schnelle Stil nimmt dem Spieler alles außer Kurs, Tiefe und Schuss ab
  function stepFast(arena, p, before, dt, events) {
    const b = p.boat, c = CRAFT.of(p.type), { air, fill } = arena.rules;
    if (!c.surface) b.battery = SIM.clamp(before + (SIM.canLook(p) ? dt / fill : -dt / (air * c.battery)), 0, 1);
    // Auf Grund steht es, bis der Bug zum tiefen Wasser zeigt, dann läuft es von selbst mit voller Kraft weiter
    const ahead = (d) => SIM.depthAt(b.x + Math.sin(b.heading * RAD) * d, b.y - Math.cos(b.heading * RAD) * d);
    if (p.aground) b.throttle = ahead(40) < 5 || (ahead(3) < 5 && ahead(3) <= ahead(0)) ? 1 : 4;
    if (!b.battery && b.depthOrder === 2) { b.depthOrder = 1; events.push({ key: 'arcAir' }); }
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].type === 'waypoint') { b.throttle = 4; events.splice(i, 1); } // läuft auf seinem Kurs weiter
      else if (events[i].type === 'battery') events.splice(i, 1);
      else if (events[i].type === 'aground') events[i] = { key: 'arcAground' };
    }
  }
  // Ein Treffer beschädigt neben dem Rumpf auch eine Anlage, wie in der Karriere
  function breakSystem(arena, p, points) {
    if (!p.damage || (points < 2 && arena.random() > 0.4)) return;
    const k = SIM.SYSTEMS[Math.floor(arena.random() * SIM.SYSTEMS.length)];
    p.damage[k] = Math.min(1, p.damage[k] + 0.25 * points);
  }

  // Schaden durch einen Gegner. Ohne Rumpfpunkte sinkt das Ziel.
  function harm(arena, hit, by, points) {
    hit.boat.hull = Math.max(0, hit.boat.hull - points);
    if (hit.boat.hull > 0) { breakSystem(arena, hit, points); if (hit.npc) hit.scared = arena.time + 60; tell(by, 'arcDamage', hit.id); tell(hit, 'arcHurt', by.id); return; }
    sink(arena, hit, by);
    if (!by.npc) by.score += !arena.points ? 1 : hit.npc ? RULES.points.ship : RULES.points.player;
    if (arena.goal !== null && by.score >= arena.goal) arena.endAt = arena.time + RULES.finale;
    tell(by, 'evHit', hit.id);
  }
  // Das Boot ist verloren. ram: bei einem Zusammenstoß mit other, sonst hat other es versenkt
  function sink(arena, hit, other, ram = false) {
    hit.sunkAt = arena.time; hit.sunkBy = other.id; hit.ram = ram; hit.look = null; hit.boat.speed = 0; hit.waypoint = null;
    tell(hit, ram ? 'arcRammed' : 'arcSunk', other.id);
    for (const o of arena.players) {
      delete o.recorded[hit.id];
      delete o.contacts[hit.id];
      if (o !== other && o !== hit) tell(o, 'arcOther', hit.id);
    }
  }
  // Zusammenstöße schaden beiden Spielern und bringen niemandem Punkte. Frachter und Begleitboote stecken den Stoß weg.
  function stepRamming(arena) {
    const all = bodies(arena).filter(alive), hull = (o) => ({ ...o.boat, length: lengthOf(o) });
    for (const key of arena.rammed.keys()) { const [a, b] = key.split('/').map((id) => all.find((o) => o.id === id)); if (!a || !b || SIM.dist(a.boat, b.boat) > (lengthOf(a) + lengthOf(b)) / 2 + 40) arena.rammed.delete(key); }
    arena.players.forEach((p, i) => {
      for (const o of [...arena.players.slice(i + 1), ...arena.ships]) {
        if (!alive(p) || !alive(o)) continue;
        const a = hull(p), b = hull(o), hit = SIM.touch(a, b);
        if (!hit) continue;
        // Zwei Spieler weichen je zur Hälfte aus, ein Schiff der Karte hält seinen Weg
        const gap = o.npc ? hit.gap : hit.gap / 2;
        SIM.shove(p.boat, { ...hit, gap }); if (!o.npc) SIM.shove(o.boat, { x: -hit.x, y: -hit.y, gap });
        const key = `${p.id}/${o.id}`, points = SIM.clamp(Math.round(SIM.impact(a, b) / 3), 1, RULES.damage.ram);
        if (arena.rammed.has(key)) continue; // Derselbe Stoß zählt nur einmal
        arena.rammed.add(key);
        for (const [me, other] of [[p, o], [o, p]]) {
          if (me.npc) { me.scared = arena.time + 60; continue; }
          me.boat.speed = 0; me.boat.throttle = arena.fast ? 4 : 1; me.waypoint = null; tell(me, 'evRam', other.id);
          if (arena.endAt !== null || arena.time < p.safeUntil || arena.time < o.safeUntil) continue;
          me.boat.hull = Math.max(0, me.boat.hull - points);
          if (!me.boat.hull) sink(arena, me, other, true); else breakSystem(arena, me, points);
        }
      }
    });
  }
  // Der Ausguck warnt vor einem Zusammenstoß mit allem, was er sieht oder hört
  function stepLookout(arena) {
    const hull = (o) => ({ ...o.boat, length: lengthOf(o) });
    for (const p of arena.players) {
      const near = alive(p) && bodies(arena).find((o) => o !== p && alive(o) && SIM.dist(o.boat, p.boat) < 700 && SIM.approaching(p, o, hull(p), hull(o)));
      if (near) { p.warned = arena.time; tell(p, 'evClose'); }
    }
  }
  const open = (arena, p, owner) => arena.endAt === null && p.slot !== owner && alive(p) && arena.time >= p.safeUntil;
  const target = (p) => ({ x: p.boat.x, y: p.boat.y, heading: p.boat.heading, length: lengthOf(p) });

  function stepTorpedoes(arena, dt) {
    arena.torpedoes = arena.torpedoes.filter((t) => {
      const running = SIM.moveTorpedo(t, dt), by = player(arena, t.owner), state = SIM.fuseState(t);
      // Auf Tauchtiefe „Tief“ laufen Torpedos über das Boot hinweg
      let hit = bodies(arena).find((p) => open(arena, p, t.owner) && SIM.canLook(p) && SIM.torpedoHits(t, target(p)));
      if (hit && state === 'early') { if (!t.early) tell(by, 'evEarly', hit.id); t.early = true; hit = null; }
      if (hit) { harm(arena, hit, by, RULES.damage.torpedo); return false; }
      if (running && state !== 'spent') return true;
      if (!t.early) tell(by, running ? 'evSpent' : 'evMiss');
      return false;
    });
  }
  // Granaten treffen nur, was über Wasser ist. Kleine Schritte, damit keine durch ein Ziel hindurchspringt.
  function stepShells(arena, dt) {
    arena.shells = arena.shells.filter((q) => {
      let hit = null, flying = true;
      for (let i = 0; i < 2 && flying && !hit; i++) {
        flying = SIM.moveTorpedo(q, dt / 2, SIM.GUN);
        hit = (typeof q.owner === 'string' ? arena.players : bodies(arena)).find((p) => open(arena, p, q.owner) && SIM.isSurfaced(p) && SIM.torpedoHits(q, target(p)));
      }
      if (flying && !hit) return true;
      arena.blasts.push({ x: q.x, y: q.y, t: arena.time, kind: 'shell', owner: q.owner });
      if (hit) harm(arena, hit, shooter(arena, q.owner), RULES.damage.shell);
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
        if (ring) harm(arena, p, shooter(arena, q.owner), ring[1]);
      }
      return false;
    });
  }

  // known: schon entdeckt. Im taktischen Stil muss der Spieler selbst hinsehen, nur auf der Brücke meldet der Ausguck, was nah ist
  function sees(arena, a, b, known = true) {
    // Im schnellen Stil schaut die Besatzung auch mit, wenn der Spieler gerade auf die Karte sieht
    if (arena.fast) return SIM.canLook(a) && SIM.canLook(b) && (SIM.isSurfaced(b) || SIM.dist(a.boat, b.boat) < arena.rules.scope) && SIM.lineClear(a.boat, b.boat);
    const eye = SIM.isSurfaced(a) ? 'surface' : a.boat.scopeUp ? 'scope' : null, target = SIM.isSurfaced(b) ? 'surface' : b.boat.scopeUp ? 'scope' : null;
    if (!eye || !target) return false;
    const d = SIM.dist(a.boat, b.boat), see = RULES.sight[b.npc ? 'surface' : eye][target] * (target === 'surface' ? CRAFT.of(b.type).profile : 1);
    if (d >= see || !SIM.lineClear(a.boat, b.boat)) return false;
    return known || (eye === 'surface' && d < see * SIM.LOOKOUT.watch) || (Number.isFinite(a.look) && SIM.glimpse({ zoom: a.zoom }, SIM.angleDiff(SIM.bearing(a.boat, b.boat), a.look), d, see));
  }
  // Horchen geht getaucht oder mit einem Horchgerät an Bord, aber nur bei kleiner Fahrt. Pumpen sind weit zu hören, die E-Maschine und ein Boot hinter seinem Köder kaum.
  const loud = (b) => Math.abs(b.boat.speed) * 650 * CRAFT.of(b.type).noise * SIM.racket(b) * (SIM.canLook(b) && !SIM.onDiesel(b) ? 0.6 : 1);
  function hears(arena, a, b) {
    if (arena.fast) return SIM.dist(a.boat, b.boat) < arena.rules.near;
    return SIM.audible(a, b.boat) && SIM.dist(a.boat, b.boat) < (300 + loud(b)) * SIM.din(b) * (lure(b) ? RULES.hush : 1);
  }

  function stepSenses(arena, dt) {
    for (const p of bodies(arena)) p.noticed = 0;
    for (const e of arena.ships) if (alive(e) && e.hunt) { const p = player(arena, e.hunt.slot); if (p) p.noticed = 0.8; }
    for (const p of arena.players) {
      if (!alive(p)) continue;
      let fresh = null, who = null;
      for (const o of bodies(arena)) {
        if (o === p || !alive(o)) continue;
        const c = p.contacts[o.id], seen = sees(arena, p, o, !!c?.seen), pinged = p.pinged[o.id] > arena.time, heard = !seen && (pinged || hears(arena, p, o)), noise = arena.fast ? 'evHeard' : 'evNoise';
        if (seen) {
          if (!c || (!c.seen && arena.time - c.time > 40)) fresh = 'arcSeen', who = o.id;
          p.contacts[o.id] = { x: o.boat.x, y: o.boat.y, heading: o.boat.heading, time: arena.time, seen, heard };
        } else if (c) { if (heard && !pinged && !c.heard && !c.seen && arena.time - c.time > 40) fresh = fresh || noise; c.seen = false; c.heard = heard; } else if (heard) {
          if (!pinged) fresh = fresh || noise;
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
    for (const o of bodies(arena)) {
      if (!alive(o) || !p.contacts[o.id]?.seen) continue;
      const off = Math.abs(SIM.angleDiff(SIM.bearing(p.boat, o.boat), p.look));
      if (off < 5 && (!best || off < best.off)) best = { id: o.id, off, range: SIM.dist(p.boat, o.boat) };
    }
    if (!best) return;
    p.aim = { id: best.id, range: Math.round(best.range), close: best.range < RULES.lock };
    if (p.aim.close) p.recorded[best.id] = Math.min(1, (p.recorded[best.id] || 0) + (dt / 4) * (1 - 0.7 * (p.damage?.scope || 0)));
  }

  // --- Schiffe der Karte ---
  // Frachter folgen ihrem Weg. Begleitboote auch, bis sie ein U-Boot bemerken. Dann laufen sie hin und greifen an.
  function stepTraffic(arena, dt) {
    if (arena.fast) { for (const s of arena.ships) if (!alive(s) && arena.time - s.sunkAt > arena.rules.back) { s.sunkAt = null; s.hunt = null; s.boat.hull = s.boat.maxHull; } } // Ziele kommen wieder
    else arena.ships = arena.ships.filter((s) => alive(s) || arena.time - s.sunkAt < 60);
    for (const s of arena.ships) {
      if (!alive(s)) continue;
      const b = s.boat, path = SIM.pathOf(s.group), pace = s.group.speed * (s.scared > arena.time ? 1.35 : 1);
      s.way = path.loop ? (s.way + pace * dt) % path.length : 0;
      const at = SIM.pathPoint(path, s.way);
      if (!SIM.isEscort(s.id)) { b.heading = SIM.norm(b.heading + SIM.clamp(SIM.angleDiff(at.heading, b.heading), -3 * dt, 3 * dt)); Object.assign(b, { x: at.x, y: at.y, speed: pace }); continue; }
      hunt(arena, s);
      const to = s.hunt || at, away = SIM.dist(b, to), v = Math.min(RULES.escort.speed, away / 10);
      b.speed = 0;
      const prey = s.hunt && player(arena, s.hunt.slot);
      if (away < 15 || (prey && SIM.isSurfaced(prey) && SIM.dist(prey.boat, b) < SIM.RAM.standoff)) continue; // beschießen statt rammen
      b.heading = SIM.norm(b.heading + SIM.clamp(SIM.angleDiff(SIM.bearing(b, to), b.heading), -9 * dt, 9 * dt));
      const nx = b.x + Math.sin(b.heading * RAD) * v * dt, ny = b.y - Math.cos(b.heading * RAD) * v * dt;
      if (SIM.depthAt(nx, ny) > 4) Object.assign(b, { x: nx, y: ny, speed: v }); else b.heading = SIM.norm(b.heading + 14 * dt);
    }
  }
  function hunt(arena, s) {
    const E = RULES.escort;
    if (arena.endAt !== null) { s.hunt = null; return; }
    const range = (p) => { if (!arena.fast) return SIM.noticeRange(p, 'escort'); const c = CRAFT.of(p.type); return SIM.isSurfaced(p) ? E.notice.surface * c.profile : SIM.canLook(p) ? E.notice.scope : 90 + 30 * p.boat.speed ** 2 * c.noise; };
    const near = arena.players.filter((p) => alive(p) && !CRAFT.of(p.type).surface && arena.time >= p.safeUntil && SIM.dist(p.boat, s.boat) < range(p) && SIM.lineClear(p.boat, s.boat))
      .sort((p, q) => SIM.dist(p.boat, s.boat) - SIM.dist(q.boat, s.boat))[0];
    const spot = near && (lure(near) || near.boat);
    if (near) s.hunt = { slot: near.slot, x: spot.x, y: spot.y, until: arena.time + E.forget };
    else if (s.hunt && arena.time > s.hunt.until) s.hunt = null;
    if (near && SIM.isSurfaced(near) && SIM.dist(near.boat, s.boat) < E.gunRange && arena.time >= s.gunAt) {
      s.gunAt = arena.time + E.gunWait;
      const lead = SIM.leadBearing(s.boat, { ...target(near), v: near.boat.speed }, SIM.GUN);
      if (lead !== null) arena.shells.push({ ...SIM.launch(s.boat, lead + (arena.random() - 0.5) * 7), owner: s.id, range: SIM.dist(near.boat, s.boat) + 100 });
    }
    // Wasserbomben am letzten bekannten Ort
    if (!s.bombs && s.hunt && arena.time >= s.bombAt && SIM.dist(s.hunt, s.boat) < E.reach && !(near && SIM.isSurfaced(near))) {
      s.bombs = E.pattern; s.bombAt = arena.time;
      for (const p of arena.players) if (alive(p) && !SIM.isSurfaced(p) && SIM.dist(p.boat, s.boat) < RULES.bomb.warn) tell(p, 'arcSplash');
    }
    if (!s.bombs || arena.time < s.bombAt) return;
    arena.charges.push({ x: s.boat.x, y: s.boat.y, t: arena.time, owner: s.id });
    s.bombs--; s.bombAt = arena.time + (s.bombs ? E.gap : E.wait);
  }

  // Lässt echte Sekunden vergehen
  function step(arena, seconds) {
    WORLD.use(arena.chart);
    let left = seconds * arena.rules.pace;
    while (left > 1e-6 && !arena.over) {
      const dt = Math.min(0.25, left); left -= dt;
      arena.time += dt;
      for (const p of arena.players) { stepPlayer(arena, p, dt); if (alive(p)) stepPlane(arena, p, dt); else p.plane = null; }
      stepTraffic(arena, dt);
      stepRamming(arena);
      stepTorpedoes(arena, dt); stepShells(arena, dt); stepCharges(arena);
      stepSenses(arena, dt);
      if (!arena.fast) stepLookout(arena);
      if ((arena.endAt !== null && arena.time >= arena.endAt) || arena.time >= arena.rules.limit) arena.over = true;
    }
  }

  // --- Sicht eines Spielers, in derselben Form wie ein Spielstand aus sim.js ---
  const FAR = 1e6; // unbekannte Orte liegen weit draußen, dort zeichnet sie niemand
  const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
  function viewFor(arena, slot) {
    const p = player(arena, slot), b = p.boat, ships = [], contacts = {}, { pace, down: gone, limit } = arena.rules;
    for (const o of bodies(arena)) {
      if (o === p) continue;
      const c = p.contacts[o.id], down = !alive(o);
      if (c) contacts[o.id] = { x: r1(c.x), y: r1(c.y), heading: Math.round(c.heading), time: r1(c.time), seen: c.seen, heard: c.heard, ...(p.pinged[o.id] > arena.time ? { ping: true } : {}), ...(c.echo ? { echo: true, r: c.r } : {}) };
      if (down || (c && c.seen)) {
        const q = o.boat;
        ships.push({ id: o.id, ...(o.npc ? {} : { type: o.type }), x: r1(q.x), y: r1(q.y), heading: r1(q.heading), v: r1(q.speed), low: !SIM.isSurfaced(o), hurt: r1(1 - q.hull / q.maxHull), ...(!arena.fast && !down && !hears(arena, p, o) ? { mute: true } : {}), ...(down ? { sunkAt: r1(o.sunkAt) } : {}) });
      } else if (!arena.fast && c?.heard) {
        // Für Handrad und Kopfhörer braucht das Horchgerät den Ort. veiled: Zu sehen ist das Boot nicht
        ships.push({ id: o.id, ...(o.npc ? {} : { type: o.type }), x: Math.round(o.boat.x), y: Math.round(o.boat.y), heading: 0, v: r1(o.boat.speed), veiled: true, ...(hears(arena, p, o) ? {} : { mute: true }) });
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
      time: r3(arena.time), order: p.order, zone: arena.zone,
      boat: { ...b, color: BOATS[slot].color, x: r1(b.x), y: r1(b.y), heading: r1(b.heading), targetHeading: r1(b.targetHeading), speed: r3(b.speed), depth: r1(b.depth), battery: r3(b.battery) },
      waypoint: p.waypoint && { x: Math.round(p.waypoint.x), y: Math.round(p.waypoint.y) }, aground: p.aground,
      ships, contacts, torpedoes,
      shells: arena.shells.filter((q) => q.owner === slot || (eye && SIM.dist(q, b) < 2500)).map((q) => ({ x: r1(q.x), y: r1(q.y), heading: r1(q.heading), run: r1(q.run), range: Math.round(q.range) })),
      charges: near(arena.charges, 900).map((q) => ({ x: r1(q.x), y: r1(q.y), t: r1(q.t) })),
      // Fremde Flugzeuge sieht, wer hinausschaut
      planes: arena.players.filter((o) => o.plane && (o === p || (eye && SIM.dist(o.plane, b) < RULES.plane.seen)))
        .map((o) => ({ id: o.id, x: r1(o.plane.x), y: r1(o.plane.y), heading: r1(o.plane.heading), own: o === p })),
      ...(arena.fast ? {} : {
        bay: p.bay && { ...p.bay, rack: { ...p.bay.rack }, tubes: p.bay.tubes.map((q) => ({ ...q, fill: r3(q.fill) })) },
        machine: { ...p.machine }, damage: { ...p.damage }, repair: p.repair, decoys: p.decoys, decoy: p.decoy, decoyWait: r1(p.decoyWait), power: p.power, brief: p.brief,
        fakes: arena.players.filter((o) => o !== p && alive(o) && lure(o)).map((o) => ({ id: o.id, x: Math.round(o.decoy.x), y: Math.round(o.decoy.y) })),
      }),
      planeReady: !!CRAFT.of(p.type).plane && !p.plane && !p.planeWait, planeWait: p.plane ? -1 : Math.ceil(p.planeWait / pace),
      blasts: near(arena.blasts, 3000).map((q) => ({ x: r1(q.x), y: r1(q.y), t: r1(q.t), kind: q.kind })),
      recorded: Object.fromEntries(Object.entries(p.recorded).map(([k, v]) => [k, r3(v)])), aim: p.aim,
      suspicion: r3(p.notice), ammo: p.ammo, reload: r1(p.reload / pace), bombs: p.bombs, bombReload: r1(p.bombReload / pace), sunk: p.score,
      arcade: { style: arena.style, pace, clock: limit ? Math.ceil((limit - arena.time) / pace) : Math.floor(arena.time / pace), goal: arena.goal, points: arena.points, won: arena.endAt !== null, down: alive(p) ? 0 : Math.ceil((gone - (arena.time - p.sunkAt)) / pace), by: p.sunkBy, ram: !!p.ram, sonar: Math.ceil(p.sonar / pace), ping: p.ping && arena.time - p.ping.t < 12 ? p.ping : null, rank: 1 + arena.players.filter((o) => o.score > p.score).length, of: arena.players.length },
    };
  }
  // Meldungen seit dem letzten Abruf
  function takeEvents(arena, slot) { const p = player(arena, slot), e = p.events; p.events = []; return e; }
  const scores = (arena) => arena.players.map((p) => ({ slot: p.slot, score: p.score })).sort((a, b) => b.score - a.score);

  root.ARENA = { RULES, STYLES, isStyle, BOATS, boatId, outfit, newArena, player, order, look, fire, bomb, sonar, plane, mend, load, decoy, leave, step, viewFor, takeEvents, scores, inZone };
  if (typeof module !== 'undefined') module.exports = root.ARENA;
})(globalThis);
