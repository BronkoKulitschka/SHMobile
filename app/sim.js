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
  const RANGE = { bridge: 4500, scope: 3000, listen: 4000, record: 1800 };
  // Reine Spielwerte, so gewählt, dass Vorhalten nötig ist und ein Schuss gut zu verfolgen bleibt
  const TORPEDO = { speed: 14, range: 2500, count: 6, reload: 12 };
  const GUN = { speed: 60, range: 1200 };
  // Sorten im Torpedoraum. alert: So viel lauter macht ein Treffer die Suche, stray: So ungenau kennen die Begleitboote danach deine Position
  const KINDS = { fast: { ...TORPEDO, alert: 0.45, stray: 0 }, quiet: { speed: 10, range: 1800, alert: 0.2, stray: 400 } };
  // Torpedoraum. gap: Abstand zwischen zwei Schüssen, flood: So lange flutet ein Rohr im Verhältnis zur Ladezeit aus craft.js,
  // din, hush: So viel weiter und so viele Sekunden lang ist ein Handgriff zu hören
  const BAY = { gap: 3, flood: 0.5, din: 1.25, hush: 4 };
  // Eingestellte Entfernung in Metern: Grenzen und Raste. Der Torpedo zündet nur um diese Entfernung herum:
  // part: Spielraum als Anteil, least: mindestens so viele Meter nach beiden Seiten
  // Entfernung messen: part: größter Fehler je 1000 m Abstand, most: Obergrenze. Jede weitere Messung am selben Schiff halbiert ihn
  const RANGING = { part: 0.1, most: 0.3 };
  const FUSE = { min: 300, max: TORPEDO.range, step: 50, start: 1000, part: 0.15, least: 150 };
  // Ausguck und Blick durchs Glas. watch: So nah, als Anteil der Sichtweite, meldet der Ausguck auf der Brücke Schiffe von selbst.
  // naked: So weit sieht man ohne Vergrößerung. half: halber Blickwinkel in Grad. hold: So viele Sekunden muss ein Schiff im Blick sein
  const LOOKOUT = { watch: 0.5, naked: 0.6, low: 0.8, full: 4, half: 21, hold: 0.8 };
  // Wasserbomben und Geschütz der Begleitboote. blast: [Abstand, Schaden], deaf: So nah hören sie vor eigenem Lärm nichts
  const ATTACK = { fuse: 7, pattern: 3, gap: 3, wait: 60, out: 600, reach: 70, deaf: 85, blast: [[28, 4], [55, 2], [90, 1]], gunRange: 1500, gunWait: 7, gunAt: 0.6, shell: 2 };
  // Zusammenstöße: Höchstens so viel Tiefenunterschied, auf „Tief“ passt das Boot unter jedem Schiff durch.
  // standoff: So weit bleiben Begleitboote von einem aufgetauchten Boot weg. warn: So viele Sekunden vorher warnt der Ausguck
  const RAM = { depth: 15, points: 5, standoff: 220, warn: 24, quiet: 45 };
  // Skizzen fürs Erkennungsbuch. far: Ab hier wird es schnell ungenau, naked: So nah reicht das bloße Auge, good: brauchbar
  const SKETCH = { far: 3000, naked: 600, good: 0.4 };
  const LOOKS = ['cargo', 'bulk', 'tanker', 'liner'];
  const DECOY = { seconds: 45, wait: 20 };
  const SYSTEMS = ['engine', 'battery', 'scope', 'tubes'];
  const FIXED = { engine: 'evFixed_engine', battery: 'evFixed_battery', scope: 'evFixed_scope', tubes: 'evFixed_tubes' };
  const REPAIR_SECONDS = 80;
  // Horchgerät, alles in Grad: Breite der lauten Mitte, Breite des schwachen Rests, erlaubter Abstand beim Notieren
  const HYDRO = { width: 4, skirt: 24, reach: 6 };
  // Maschinenraum. trim: Drehzahl gegenüber dem Befehl, pump: Kühlung, mix: 0 = alle Kraft auf die Schraube, 1 = alle Kraft in die Batterie.
  // hot: ab hier warnt die Besatzung, melt: ab hier nimmt die Maschine Schaden, lag: Trägheit der Temperatur in Sekunden.
  // work: ein Handgriff im Verhältnis zur ganzen Anlage, vier Lecks oder Sicherungen zu je drei Handgriffen
  // charge: Ladung je Sekunde aufgetaucht, snorkel: Anteil davon am Schnorchel, durch den weniger Luft kommt
  const MACHINE = { charge: 0.0015, snorkel: 0.4, trim: [-0.3, 0.2], hot: 0.8, melt: 0.92, lag: 50, max: 1.15, work: 1 / 12, load: [0.4, 0, 0.35, 0.65, 1] };
  // So fährt die Besatzung, wenn niemand eingreift. Alle Wirkungen sind hierzu neutral.
  const CREW = { drive: 'diesel', trim: 0, pump: 0.5, mix: 0.5 };
  const CREW_HEAT = 0.15; // Temperatur beim Ablegen
  const DAY = 3600; // Länge eines Tages in Bordzeit, wie in views.js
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
    let depth = WORLD.coast ? Math.min(90, WORLD.coast(x, y) / 6) : 90;
    for (const isle of WORLD.islands) {
      const dx = x - isle.x, dy = y - isle.y, d = Math.hypot(dx, dy);
      if (d - isle.r * 1.25 >= depth * 6) continue; // zu weit weg, um etwas zu ändern
      depth = Math.min(depth, (d - coastRadius(isle, Math.atan2(dy, dx))) / 6);
    }
    return depth; // negativ = Land
  }

  // Ist es zwischen den Orten in from bis to Metern Abstand von a überall mindestens min tief? Die Tiefe verrät, wie weit
  // das Ufer weg ist. So geht es im freien Wasser in großen Schritten voran, und auch schmale Landzungen rutschen nicht durch.
  function deepBetween(a, b, from, to, min) {
    const d = dist(a, b) || 1;
    for (let at = from; at < to;) {
      const free = depthAt(a.x + ((b.x - a.x) * at) / d, a.y + ((b.y - a.y) * at) / d) - min;
      if (free < 0) return false;
      at += Math.max(10, free * 3.5);
    }
    return true;
  }
  const pathClear = (a, b) => deepBetween(a, b, 20, dist(a, b), 5) && depthAt(b.x, b.y) >= 5;
  // Inseln verdecken die Sicht
  const lineClear = (a, b) => deepBetween(a, b, 20, dist(a, b) - 20, 0);

  // Weg einer Schiffsgruppe: Rundkurs (loop) oder einfache Strecke
  function makePath(points, loop = true) {
    const legs = [];
    for (let i = 0; i < points.length - (loop ? 0 : 1); i++) {
      const p = points[i], q = points[(i + 1) % points.length], a = { x: p[0], y: p[1] }, b = { x: q[0], y: q[1] };
      legs.push({ a, b, length: dist(a, b), heading: bearing(a, b) });
    }
    return { legs, loop, length: legs.reduce((n, l) => n + l.length, 0) };
  }
  function pathPoint(path, s) {
    if (path.loop) s = ((s % path.length) + path.length) % path.length;
    else if (s <= 0) { const { a, heading } = path.legs[0]; return { x: a.x + Math.sin(heading * RAD) * s, y: a.y - Math.cos(heading * RAD) * s, heading }; }
    for (const l of path.legs) {
      if (s <= l.length) {
        const t = s / l.length;
        return { x: l.a.x + (l.b.x - l.a.x) * t, y: l.a.y + (l.b.y - l.a.y) * t, heading: l.heading };
      }
      s -= l.length;
    }
    const last = path.legs[path.legs.length - 1];
    return { ...last.b, heading: last.heading };
  }
  const mainPath = makePath(WORLD.route), routeLength = mainPath.length;
  const routePoint = (s) => pathPoint(mainPath, s);
  // Der Plan ist Teil des Spielstands, die berechneten Wege nicht
  const paths = new WeakMap();
  function pathOf(group) { if (!paths.has(group)) paths.set(group, makePath(group.route, group.loop !== false)); return paths.get(group); }

  // Ohne besonderen Plan: der Geleitzug um Langskär. Aufbau eines Plans siehe missions.js.
  const classicPlan = () => ({
    groups: [{ route: WORLD.route, speed: WORLD.convoySpeed, start: WORLD.convoyStart, ships: WORLD.ships.map(({ id, offset }) => ({ id, offset })), escorts: [{ id: WORLD.escort.id }] }],
    goals: [{ type: 'sink', n: 1 }],
  });
  // Position eines Begleitboots: pendelt neben seiner Gruppe. side: 1 = außen, -1 = innen, 0 = auf dem Weg
  function escortStation(s, group = s.plan.groups[0], pos = s.convoy[0], e = group.escorts[0]) {
    const phase = e.phase || 0, side = e.side ?? 1, p = pathPoint(pathOf(group), pos + (e.ahead ?? 100) + (e.sweep ?? 550) * Math.sin(s.time / 130 + phase));
    const out = (p.heading - 90) * RAD, d = side * (380 + 150 * Math.sin(s.time / 90 + phase));
    const inside = (v) => clamp(v, 100, WORLD.size - 100); // Manche Wege führen dicht am Kartenrand entlang
    return { x: inside(p.x + Math.sin(out) * d), y: inside(p.y - Math.cos(out) * d) };
  }
  // Liegt der Platz p an Land, rückt er so weit zum Weg der Gruppe, bis genug Wasser da ist. Sonst käme das Schiff nie los
  function afloat(p, way) {
    for (let k = 0; k <= 1; k += 0.05) { const q = { x: p.x + (way.x - p.x) * k, y: p.y + (way.y - p.y) * k }; if (depthAt(q.x, q.y) > 8) return q; }
    return way;
  }
  // Wiederholbarer Zufall, der mit dem Spielstand gespeichert wird
  function random(s) { s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; return s.seed / 4294967296; }

  // Bootswerte samt Ausbauten aus der Karriere (boat.mods, Faktoren und Zuschläge)
  function craftOf(b) {
    const c = CRAFT.of(b.type), m = b.mods;
    return m ? { ...c, noise: c.noise * (m.noise || 1), battery: c.battery * (m.battery || 1), reload: c.reload * (m.reload || 1), ammo: c.ammo + (m.ammo || 0) } : c;
  }
  const hullOf = (type, mods) => CRAFT.of(type).hull * 2 + ((mods && mods.hull) || 0);
  const decoysOf = (mods) => 2 + ((mods && mods.decoys) || 0);

  // type: U-Boot-Typ aus craft.js, plan: Einsatz aus missions.js, mods: Ausbauten aus career.js
  function newGame(type = 'standard', plan = classicPlan(), mods = null) {
    WORLD.use(plan.chart);
    const from = plan.start || WORLD.start, hull = hullOf(type, mods), began = (plan.hour || 0) * DAY;
    const s = {
      version: 1, time: began, began, status: 'playing', plan, seed: plan.seed || 1,
      boat: { x: from.x, y: from.y, heading: from.heading, targetHeading: from.heading,
        speed: 0, throttle: 1, depth: 0, depthOrder: 0, battery: 1, scopeUp: false, type, hull, maxHull: hull, mods },
      setRange: FUSE.start, ranged: {}, spotting: {},
      waypoint: null, convoy: plan.groups.map((q) => q.start || 0), alarm: plan.groups.map(() => 0), ships: [], contacts: {}, recorded: {}, suspicion: 0,
      lastKnown: null, aground: false, torpedoes: [], ammo: 0, reload: 0, fired: 0, sunk: 0, lost: [], tags: {}, known: {}, sketches: {}, alerts: 0, visited: 0, lastGoal: 0,
      charges: [], blasts: [], shells: [], damage: noDamage(), repair: null, decoys: decoysOf(mods), decoy: null, decoyWait: 0, radio: [], heard: [], machine: { ...CREW, heat: CREW_HEAT },
    };
    s.bay = newBay(craftOf(s.boat)); s.ammo = fullAmmo(s);
    plan.groups.forEach((q, group) => {
      for (const d of q.ships || []) {
        const p = pathPoint(pathOf(q), s.convoy[group] + (d.offset || 0));
        s.ships.push({ id: d.id, group, offset: d.offset || 0, x: p.x, y: p.y, heading: p.heading, v: q.speed });
      }
      for (const d of q.escorts || []) {
        const e = afloat(escortStation(s, q, s.convoy[group], d), pathPoint(pathOf(q), s.convoy[group] + (d.ahead ?? 100)));
        s.ships.push({ id: d.id, group, x: e.x, y: e.y, heading: 90 });
      }
    });
    return s;
  }
  function noDamage() { return Object.fromEntries(SYSTEMS.map((k) => [k, 0])); }
  // Übung statt Einsatz: gleiche Regeln, andere Ausgangslage
  function newDrill(id) {
    const d = DRILLS[id], s = newGame();
    s.drill = { id, step: 0 }; s.plan = { groups: [], goals: [] };
    Object.assign(s.boat, { ...CENTRE, heading: 0, targetHeading: 0 }, d.start);
    s.ships = d.ships.filter((e) => !e.later).map((e) => ({ id: e.id, ...orbit(e, 0, 0) }));
    s.suspicion = d.suspicion || 0;
    if (s.suspicion) s.lastKnown = { x: s.boat.x, y: s.boat.y };
    if (d.steps[0]?.unload) unload(s);
    return s;
  }
  // Ergänzt Spielstände aus älteren Fassungen
  function upgrade(old) {
    const fresh = newGame(old.boat.type, old.plan), s = { ...fresh, ammo: TORPEDO.count, ...old, boat: { ...fresh.boat, ...old.boat } };
    if (!Array.isArray(s.convoy)) {
      s.convoy = [s.convoy]; s.began = 0;
      s.ships = s.ships.map((x) => ({ ...fresh.ships.find((f) => f.id === x.id), ...x }));
    }
    // Früher kamen auch Peilungen über Funk. Fehlt der Befehl, kommt er nach
    delete s.report; delete s.nextReport; delete s.table?.fixes?.radio;
    s.radio = Array.isArray(s.radio) ? s.radio.filter((q) => q.kind !== 'report') : [];
    if (!Array.isArray(s.heard)) s.heard = [];
    s.machine = { ...fresh.machine, ...old.machine };
    if (!soundBay(old.bay, craftOf(s.boat).tubes)) s.bay = newBay(craftOf(s.boat), s.ammo); // Früher lud die Besatzung, der Vorrat bleibt gleich
    else s.ammo = stock(s.bay);
    s.waypoint = null; // Wegpunkte gibt es nur noch in der Arcade-Runde
    return s;
  }
  const fullAmmo = (s) => craftOf(s.boat).ammo;
  // Ein beschädigter Spielstand soll den Start nicht verhindern
  const usable = (s) => !!s && s.version === 1 && s.status === 'playing' && Number.isFinite(s.time) && Number.isFinite(s.boat?.x) && Number.isFinite(s.boat?.y)
    && Array.isArray(s.ships) && s.ships.length > 0 && s.ships.every((x) => defs[x?.id]) && !!s.contacts && !!s.recorded
    && (!s.plan || (Array.isArray(s.plan.groups) && Array.isArray(s.plan.goals) && Array.isArray(s.convoy) && s.convoy.length === s.plan.groups.length));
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
    if (step.damage) Object.assign(s.damage, step.damage);
    if (step.unload) unload(s);
    if (step.machine) Object.assign(s.machine, step.machine);
    if (step.suspicion) { s.suspicion = step.suspicion; s.lastKnown = { x: s.boat.x, y: s.boat.y }; }
    step.enter?.(s);
    return true;
  }
  const defs = Object.fromEntries([...WORLD.ships, WORLD.escort, ...WORLD.more].map((d) => [d.id, d]));
  const isEscort = (id) => defs[id]?.role === 'escort';
  // --- Schiffe bestimmen ---
  // Im Einsatz weiß niemand, welches Schiff da fährt. Jedes bekommt beim Entdecken eine Nummer (tags), im Glas entsteht eine Skizze
  // (sketches), und am Kartentisch trägt der Spieler ein, wofür er es hält (known). Ob das stimmt, sagt ihm niemand. Erst ein gesunkenes Schiff ist sicher bekannt.
  const hidden = (s) => !s.arcade && (!s.drill || !!drillOf(s).unknown);
  // Im Erkennungsbuch steht jedes Handelsschiff einzeln, Begleitboote nur als Art
  const bookOf = (id) => (isEscort(id) ? (defs[id].kind === 'destroyer' ? 'luchs' : WORLD.escort.id) : id);
  const BOOK = [...new Set(Object.keys(defs).map(bookOf))].sort((a, b) => isEscort(a) - isEscort(b) || LOOKS.indexOf(defs[a].look) - LOOKS.indexOf(defs[b].look));
  // Wofür die Besatzung ein Schiff hält, null = unbestimmt
  const knownAs = (s, id) => (!hidden(s) || s.ships.some((x) => x.id === id && x.sunkAt !== undefined) ? id : s.known?.[id] || null);
  function tag(s, id) { s.tags ||= {}; return s.tags[id] ??= Object.keys(s.tags).length + 1; }
  // Skizze vom Schiff im Glas: a: Kurs relativ zum Blick, d: Entfernung, q: Güte von 0 bis 1, len: gemessene Länge. Es bleibt immer die beste.
  // Querab und nah zeigt sie am meisten, spitz von vorn oder hinten fast nichts.
  function sketch(s, ship, view) {
    const brg = bearing(s.boat, ship), d = dist(s.boat, ship), zoom = view.zoom || 4, old = s.sketches[ship.id];
    if (Math.abs(angleDiff(brg, view.bearing)) > 5 || (zoom <= 1 && d > SKETCH.naked)) return;
    const a = Math.round(angleDiff(ship.heading, brg)), q = Math.abs(Math.sin(a * RAD)) * clamp(1.2 - d / SKETCH.far, 0.15, 1) * (1 - 0.4 * (s.damage?.scope || 0));
    if (!old || q > old.q + 0.03) s.sketches[ship.id] = { ...old, a, d: Math.round(d), q };
  }
  // Trägt ein, wofür der Spieler das Schiff id hält. guess: Schiff aus BOOK oder null. Ohne Skizze geht es nicht.
  function identify(s, id, guess) {
    if (!hidden(s) || !s.sketches[id] || (guess !== null && !BOOK.includes(guess))) return false;
    if (guess && !isEscort(guess)) for (const k of Object.keys(s.known)) if (s.known[k] === guess) delete s.known[k]; // Jedes Handelsschiff gibt es nur einmal
    if (guess) s.known[id] = guess; else delete s.known[id];
    return true;
  }
  const night = (s) => { const p = (s.time % DAY) / DAY; return p > 0.2 && p < 0.62; };
  // Wie weit man selbst sieht: Nebel gilt überall, Dunkelheit stört nur den Blick von der Brücke
  const sight = (s) => (isSurfaced(s) ? RANGE.bridge * (s.plan && !s.arcade && night(s) ? 0.8 : 1) : RANGE.scope) * (s.plan?.sight || 1);
  const isSurfaced = (s) => s.boat.depth < 4;
  // Seegang: 0 ruhig, 1 bewegt, 2 stürmisch. Übungen und Arcade-Runden finden immer bei ruhiger See statt
  const swell = (s) => (!s.arcade && !s.drill && [1, 2].includes(s.plan?.swell) ? s.plan.swell : 0);
  const canLook = (s) => s.boat.depth <= 13;
  // Bis Periskoptiefe reicht der Schnorchel an die Luft: Der Diesel läuft weiter und lädt die Batterie, langsamer als oben
  const snorkeling = (s) => !isSurfaced(s) && canLook(s) && s.machine?.drive !== 'electric';

  // --- Maschinenraum ---
  // In der schnellen Arcade-Runde gibt es keinen Maschinenraum, dort gilt immer CREW
  const machineOf = (s) => s.machine || CREW;
  // Läuft der Diesel? Tief unten fehlt ihm die Luft, egal was am Hebel steht
  const onDiesel = (s) => canLook(s) && machineOf(s).drive !== 'electric';
  // Wo der Diesel läuft, kann er auch laden: aufgetaucht und am Schnorchel
  const charging = onDiesel;
  // Änderung der Batterie je Sekunde, positiv = sie lädt. power: Faktor der Arcade-Runde
  function current(s) {
    const b = s.boat, { mix } = machineOf(s), power = s.power || 1;
    if (charging(s)) return power * MACHINE.charge * (isSurfaced(s) ? 1 : MACHINE.snorkel) * (mix < 0.5 ? mix * 2 : 1 + (mix - 0.5) * 3);
    return -power * ((0.00008 + 0.000035 * b.speed * b.speed) / craftOf(b).battery) * (1 + 1.5 * (s.damage?.battery || 0));
  }
  // Was die Einstellungen aus der befohlenen Fahrt machen
  function push(s) {
    const m = machineOf(s);
    let k = (1 + m.trim) * (1 - 0.16 * (m.pump - 0.5));
    if (charging(s)) k *= m.mix < 0.5 ? 1 + (0.5 - m.mix) * 0.2 : 1 - (m.mix - 0.5) * 0.7;
    if (isSurfaced(s) && !onDiesel(s)) k *= 0.55;
    return k;
  }
  // Drehzahl von 0 bis etwa 1,2. Bei Voll und unverändertem Regler steht sie auf 1
  const revs = (s) => MACHINE.load[s.boat.throttle] * (1 + machineOf(s).trim);
  // Dreht sich der Motor? Bei „Stopp“ steht er, auch wenn das Boot noch ausläuft
  const turning = (s) => s.boat.throttle !== 1;
  // Wohin die Temperatur läuft, wenn alles so bleibt
  function heatGoal(s) {
    const m = machineOf(s), load = revs(s) + (charging(s) ? Math.max(0, m.mix - 0.5) * 0.6 : 0);
    return Math.min(MACHINE.max, 0.15 + load * (m.pump < 0.5 ? 0.6 + (0.5 - m.pump) * 3.2 : 0.6 - (m.pump - 0.5) * 0.6));
  }
  // Pumpen hört man durchs Wasser, 1 = wie immer
  const racket = (s) => 1 + 0.5 * (machineOf(s).pump - 0.5);
  function stepMachine(s, dt, events) {
    const m = s.machine;
    if (m.drive === 'electric' && s.boat.battery <= 0 && canLook(s)) { m.drive = 'diesel'; events.push({ type: 'machine', key: 'evDiesel' }); }
    m.heat = clamp(m.heat + (heatGoal(s) - m.heat) * Math.min(1, dt / MACHINE.lag), 0, MACHINE.max);
    if (m.heat >= MACHINE.hot && !m.told) { m.told = true; events.push({ type: 'machine', key: 'evHot' }); }
    if (m.heat < MACHINE.hot - 0.06) m.told = false;
    if (m.heat > MACHINE.melt && !s.drill) {
      const whole = !s.damage.engine;
      s.damage.engine = Math.min(1, s.damage.engine + (m.heat - MACHINE.melt) * 0.04 * dt);
      if (whole) events.push({ type: 'machine', key: 'evMelt' });
    }
  }
  // Stellt den Maschinenraum ein, Werte werden auf das Erlaubte begrenzt. Umkuppeln geht nur, wo der Diesel Luft bekommt.
  function setMachine(s, change) {
    const m = s.machine;
    if (!m || s.status !== 'playing') return false;
    if (change.drive && change.drive !== m.drive) {
      if (!canLook(s) || (change.drive === 'electric' && s.boat.battery <= 0.02)) return false;
      m.drive = change.drive;
    }
    if ('trim' in change) m.trim = clamp(change.trim, ...MACHINE.trim);
    if ('pump' in change) m.pump = clamp(change.pump, 0, 1);
    if ('mix' in change) m.mix = clamp(change.mix, 0, 1);
    return true;
  }
  // Selbst Hand anlegen: n Handgriffe an Motor (engine) oder Batterie (battery). true = die Anlage ist damit repariert
  function handRepair(s, k, n) {
    if (s.status !== 'playing' || !(s.damage?.[k] > 0) || (k === 'engine' && s.machine?.heat > MACHINE.melt)) return false;
    s.damage[k] = Math.max(0, s.damage[k] - n * MACHINE.work);
    if (s.damage[k] > 1e-6) return false;
    s.damage[k] = 0; if (s.repair === k) s.repair = null;
    return true;
  }

  function stepBoat(s, dt, events) {
    const b = s.boat, c = craftOf(b), hurt = s.damage || {};
    if (s.waypoint) {
      if (dist(b, s.waypoint) < 80) {
        s.waypoint = null; b.throttle = 1; b.targetHeading = b.heading;
        events.push({ type: 'waypoint', key: 'evWaypoint' });
      } else b.targetHeading = bearing(b, s.waypoint);
    }
    const surfaced = isSurfaced(s);
    let want = THROTTLE[b.throttle][surfaced ? 'surface' : 'submerged'] * (surfaced ? c.speed : c.dive) * (1 - 0.5 * (hurt.engine || 0)) * push(s);
    if (!surfaced && !snorkeling(s) && b.battery <= 0) want = clamp(want, -0.8, 0.8);
    b.speed += clamp(want - b.speed, -0.35 * dt, 0.35 * dt);
    const agility = clamp(Math.abs(b.speed) / 1.5, s.aground ? 0.35 : 0, 1); // Auf Grund dreht es sich auch im Stand frei, sonst säße es in engen Buchten fest
    b.heading = turn(b.heading, b.targetHeading, 3 * c.turn * agility * dt);

    const nx = b.x + Math.sin(b.heading * RAD) * b.speed * dt;
    const ny = b.y - Math.cos(b.heading * RAD) * b.speed * dt;
    const water = depthAt(nx, ny);
    if (water < 5 && water <= depthAt(b.x, b.y)) {
      if (!s.aground || b.throttle !== 1) events.push({ type: 'aground', key: 'evAground' });
      s.aground = true; b.speed = 0; b.throttle = 1; s.waypoint = null;
    } else {
      if (water > 8) s.aground = false;
      b.x = clamp(nx, 50, WORLD.size - 50);
      b.y = clamp(ny, 50, WORLD.size - 50);
      const rim = b.x !== nx || b.y !== ny;
      if (rim && !s.rim) events.push({ type: 'edge', key: 'evEdge' });
      if (rim || Math.min(nx, ny, WORLD.size - nx, WORLD.size - ny) > 150) s.rim = rim;
    }
    const floor = Math.max(0, depthAt(b.x, b.y) - 4);
    const target = Math.min(DEPTHS[b.depthOrder].depth, floor);
    const sink = 0.9 * (s.quick || 1) * dt; // quick: So viel schneller taucht es in der schnellen Arcade-Runde
    b.depth += clamp(target - b.depth, -sink, sink);

    if (c.surface) return;
    const before = b.battery;
    b.battery = clamp(b.battery + current(s) * dt, 0, 1);
    if (before >= 0.2 && b.battery < 0.2) events.push({ type: 'battery', key: 'evBattery' });
  }

  // --- Torpedoraum ---
  // tubes: Rohre mit step (0 leer und zu, 1 offen, 2 Torpedo liegt drin, 3 Klappe zu, 4 wird geflutet), fill (0 bis 1, bei 1 ist das Rohr bereit) und
  // kind (Sorte oder null). rack: Vorrat im Gestell, pick: Rohr, das als Nächstes feuert, loud: bis zu dieser Bordzeit ist das Laden zu hören.
  // Nur der Spieler lädt, mit work(). s.ammo zählt immer alle Torpedos an Bord.
  function newBay(craft, ammo = craft.ammo, quiet = ammo < craft.ammo ? Math.min(craft.quiet, Math.floor(ammo / 3)) : craft.quiet) {
    if (!craft.tubes) return null;
    const rack = { fast: ammo - quiet, quiet };
    // Leise Torpedos liegen im letzten Rohr und sonst im Gestell
    const tubes = Array.from({ length: craft.tubes }, (_, i) => {
      const last = i === craft.tubes - 1, kind = (last && rack.quiet) || !rack.fast ? (rack.quiet ? 'quiet' : null) : 'fast';
      if (kind) rack[kind]--;
      return kind ? { step: 4, fill: 1, kind } : { step: 0, fill: 0, kind: null };
    });
    return { tubes, rack, pick: 0, loud: -1 };
  }
  const stock = (bay) => bay.rack.fast + bay.rack.quiet + bay.tubes.filter((q) => q.kind).length;
  const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  const soundBay = (bay, n) => (n ? Array.isArray(bay?.tubes) && bay.tubes.length === n && whole(bay.pick, n - 1) && whole(bay.rack?.fast, 99) && whole(bay.rack?.quiet, 99) && Number.isFinite(bay.loud)
    && bay.tubes.every((q) => q && whole(q.step, 4) && Number.isFinite(q.fill) && (q.step > 1 ? !!KINDS[q.kind] : q.kind === null)) : bay === null);
  const tubeReady = (q) => !!q && q.step === 4 && q.fill >= 1;
  const readyTubes = (s) => (s.bay ? s.bay.tubes.filter(tubeReady).length : 0);
  // Womit der nächste Schuss läuft, auch wenn das gewählte Rohr noch nicht bereit ist
  const nextKind = (s) => (s.bay && s.bay.tubes[s.bay.pick]?.kind) || 'fast';
  // Wählt nach einem Schuss das nächste bereite Rohr, am liebsten mit derselben Sorte
  function pickNext(bay, kind) {
    const n = bay.tubes.length, order = bay.tubes.map((_, i) => (bay.pick + i) % n).filter((i) => tubeReady(bay.tubes[i]));
    bay.pick = order.find((i) => bay.tubes[i].kind === kind) ?? order[0] ?? bay.pick;
  }
  function unload(s) { if (s.bay) { s.bay.rack[s.bay.tubes[0].kind]++; Object.assign(s.bay.tubes[0], { step: 0, fill: 0, kind: null }); pickNext(s.bay); } }
  // Ein Handgriff am Rohr i: open, load (mit Sorte), shut, flood oder empty (Torpedo zurück ins Gestell). false = geht gerade nicht
  const HANDLES = { open: 0, load: 1, shut: 2, flood: 3 };
  function work(s, i, act, kind) {
    const { bay } = s, q = bay?.tubes[i];
    if (!q || s.status !== 'playing') return false;
    if (act === 'empty') {
      if (!q.kind) return false;
      bay.rack[q.kind]++; Object.assign(q, { step: 1, fill: 0, kind: null });
      if (bay.pick === i) pickNext(bay);
    } else {
      if (!Object.hasOwn(HANDLES, act) || HANDLES[act] !== q.step) return false;
      if (act === 'load') { if (!Object.hasOwn(KINDS, kind) || !bay.rack[kind]) return false; bay.rack[kind]--; q.kind = kind; }
      q.step++; q.fill = 0;
    }
    bay.loud = s.time + BAY.hush;
    return true;
  }
  function stepBay(s, dt, events) {
    if (!s.bay) return;
    const speed = (1 - 0.6 * (s.damage?.tubes || 0)) / (craftOf(s.boat).reload * BAY.flood);
    s.bay.tubes.forEach((q, i) => {
      if (q.step !== 4 || q.fill >= 1) return;
      q.fill = Math.min(1, q.fill + dt * speed);
      if (q.fill < 1) return;
      if (!tubeReady(s.bay.tubes[s.bay.pick])) s.bay.pick = i;
      events.push({ type: 'tube', key: 'evTube' });
    });
  }
  // Nimmt den Torpedo aus dem gewählten Rohr und liefert seine Sorte. null = nicht bereit
  function release(s) {
    const q = s.bay.tubes[s.bay.pick], kind = q?.kind;
    if (!tubeReady(q)) return null;
    Object.assign(q, { step: 0, fill: 0, kind: null });
    s.ammo = stock(s.bay); s.reload = BAY.gap; pickNext(s.bay, kind);
    return kind;
  }
  // Wer gerade lädt, ist weiter zu hören
  const din = (s) => (s.bay && s.time < s.bay.loud ? BAY.din : 1);

  // --- Torpedos ---
  const canShoot = (s) => canLook(s) && (!s.drill || !!drillOf(s).torpedoes);
  // Diese vier Funktionen kennen weder Spielerboot noch Geleitzug und lassen sich in anderen Modi nutzen.
  // from und target brauchen x und y, target zusätzlich heading, v (Fahrt) und length.
  const launch = (from, heading) => ({ x: from.x, y: from.y, heading: norm(heading), run: 0 });
  // Bewegt den Torpedo, false = Reichweite zu Ende oder Land erreicht. Schritte bis 0,25 s verwenden.
  function moveTorpedo(t, dt, shot = KINDS[t.kind] || TORPEDO) {
    const d = shot.speed * dt;
    t.x += Math.sin(t.heading * RAD) * d; t.y -= Math.cos(t.heading * RAD) * d; t.run += d;
    return t.run < (t.range || shot.range) && depthAt(t.x, t.y) > 3;
  }
  function torpedoHits(t, target) {
    const dx = t.x - target.x, dy = t.y - target.y, a = target.heading * RAD;
    return Math.abs(dx * Math.sin(a) - dy * Math.cos(a)) < target.length / 2 && Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < 12;
  }
  // Treffpunkt, wenn das Ziel Kurs und Fahrt hält: Richtung (bearing) und Laufstrecke (run)
  function intercept(from, target, shot) {
    const dx = target.x - from.x, dy = target.y - from.y, v = target.v || 0;
    const vx = Math.sin(target.heading * RAD) * v, vy = -Math.cos(target.heading * RAD) * v;
    const a = shot.speed ** 2 - v * v, b = dx * vx + dy * vy;
    const t = (b + Math.sqrt(b * b + a * (dx * dx + dy * dy))) / a;
    return { bearing: bearing(from, { x: target.x + vx * t, y: target.y + vy * t }), run: t * shot.speed };
  }
  // Vorhalt: Richtung zum Treffpunkt. null = nicht erreichbar.
  function leadBearing(from, target, shot = TORPEDO) {
    const to = intercept(from, target, shot);
    return to.run > shot.range ? null : to.bearing;
  }
  // Wo auf seiner Laufstrecke der Torpedo zündet. set ist die eingestellte Entfernung zum Ziel beim Abfeuern. Läuft in Schussrichtung
  // ein verfolgtes Ziel (tracked), rechnet die Besatzung ein, wie weit es bis zum Treffpunkt fährt.
  function fuseFor(from, heading, set, tracked, shot = TORPEDO) {
    let ratio = 1, best = 12;
    for (const x of tracked) {
      const to = intercept(from, x, shot), off = Math.abs(angleDiff(to.bearing, heading));
      if (off < best) { best = off; ratio = to.run / Math.max(1, dist(from, x)); }
    }
    const run = set * ratio, room = Math.max(FUSE.least, run * FUSE.part);
    return { from: run - room, to: Math.min(run + room, shot.range) };
  }
  const roundRange = (r) => clamp(Math.round(r / FUSE.step) * FUSE.step, FUSE.min, FUSE.max);
  // Stellt die Entfernung für den nächsten Torpedo ein
  function setRange(s, r) { if (Number.isFinite(r)) s.setRange = roundRange(r); return s.setRange; }

  // Vorhalt für die gezielte Waffe des eigenen Boots
  const aimBearing = (s, target) => leadBearing(s.boat, target, CRAFT.of(s.boat.type).weapon === 'gun' ? GUN : KINDS[nextKind(s)]);

  function fire(s, heading) {
    if (s.status !== 'playing' || !canShoot(s) || s.reload > 0 || s.ammo < 1) return false;
    const kind = s.bay ? release(s) : 'fast';
    if (!kind) return false;
    const tracked = s.ships.filter((x) => x.sunkAt === undefined && s.recorded[x.id] >= 1);
    s.torpedoes.push({ ...launch(s.boat, heading), kind, fuse: fuseFor(s.boat, heading, s.setRange, tracked, KINDS[kind]) });
    if (!s.bay) { s.ammo--; s.reload = craftOf(s.boat).reload; }
    s.fired++;
    return true;
  }
  // early: Der Zünder ist noch nicht scharf, live: scharf, spent: Die eingestellte Entfernung liegt hinter ihm
  const fuseState = (t) => (!t.fuse ? 'live' : t.run < t.fuse.from ? 'early' : t.run > t.fuse.to ? 'spent' : 'live');
  function stepTorpedoes(s, dt, events) {
    s.reload = Math.max(0, s.reload - dt * (s.bay ? 1 : 1 - 0.6 * s.damage.tubes));
    stepBay(s, dt, events);
    s.torpedoes = s.torpedoes.filter((t) => {
      const running = moveTorpedo(t, dt), state = fuseState(t);
      let ship = s.ships.find((x) => x.sunkAt === undefined && torpedoHits(t, { ...x, length: defs[x.id].length }));
      if (ship && state === 'early') {
        tag(s, ship.id);
        if (!t.early) events.push({ type: 'miss', key: 'evEarly', ship: ship.id });
        t.early = true; ship = null;
      }
      if (ship) {
        const hull = s.drill ? 1 : defs[ship.id].hull || 1;
        tag(s, ship.id);
        ship.hits = (ship.hits || 0) + 1; ship.hurt = Math.min(1, ship.hits / hull);
        if (ship.group !== undefined) s.alarm[ship.group] = s.time + 240;
        if (ship.hits >= hull) {
          ship.sunkAt = s.time;
          if (!isEscort(ship.id)) s.sunk++;
          if (s.contacts[ship.id]) Object.assign(s.contacts[ship.id], { seen: false, heard: false });
          events.push({ type: 'hit', key: wanted(s, ship.id) ? 'evHit' : 'evHitWrong', ship: ship.id });
        } else events.push({ type: 'hit', key: 'evHurtShip', ship: ship.id });
        // Der Knall verrät, wo das Boot liegt
        if (s.ships.some((x) => x.sunkAt === undefined && isEscort(x.id))) {
          const { alert, stray } = KINDS[t.kind] || KINDS.fast, a = stray && random(s) * 2 * Math.PI, off = stray && stray * (0.5 + 0.5 * random(s));
          s.suspicion = Math.max(s.suspicion, Math.min(0.8, s.suspicion + alert));
          s.lastKnown = { x: s.boat.x + Math.sin(a) * off, y: s.boat.y - Math.cos(a) * off };
        }
        return false;
      }
      if (running && state !== 'spent') return true;
      if (!t.early) events.push({ type: 'miss', key: running ? 'evSpent' : 'evMiss' });
      return false;
    });
    // In Übungen geht der Vorrat nie aus. Wo es ums Schießen geht, lädt die Besatzung leere Rohre mit
    if (s.drill && !s.reload && (!s.ammo || (drillOf(s).serve && s.bay.tubes.every((q) => !q.step)))) { s.bay = newBay(craftOf(s.boat)); s.ammo = stock(s.bay); }
    // Beim freien Üben tauchen versenkte Schiffe wieder auf
    if (s.drill && drillOf(s).respawn) for (const x of s.ships) if (s.time - x.sunkAt > SINK_SECONDS + 15) { delete x.sunkAt; delete x.hits; delete x.hurt; delete s.recorded[x.id]; }
  }

  function stepShips(s, dt, events) {
    s.plan.groups.forEach((q, i) => {
      // Nach einem Treffer läuft die ganze Gruppe eine Weile schneller
      s.convoy[i] += q.speed * (s.time < s.alarm[i] ? 1.35 : 1) * dt;
      if (q.loop !== false) s.convoy[i] %= pathOf(q).length;
    });
    const hunting = s.suspicion > 0.4 && s.lastKnown;
    // Das nächste Begleitboot sucht zuerst. Ein zweites kommt dazu, wenn die Lage klar ist. Die übrigen bewachen weiter den Geleitzug.
    const hunters = !hunting ? [] : s.ships.filter((x) => x.sunkAt === undefined && isEscort(x.id)).sort((a, b) => dist(a, s.lastKnown) - dist(b, s.lastKnown));
    if (hunters.length > 1) hunters.length = s.suspicion > 0.7 && hunters.length > 2 ? 2 : 1;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) { ship.v = 0; continue; }
      const round = s.drill && drillOf(s).ships.find((e) => e.id === ship.id), q = s.plan.groups[ship.group];
      if (!isEscort(ship.id)) {
        if (ship.hurt && q) ship.offset -= q.speed * 0.4 * dt; // Beschädigte Schiffe fallen zurück
        const at = q && s.convoy[ship.group] + ship.offset, p = round ? orbit(round, s.time, WORLD.convoySpeed) : pathPoint(pathOf(q), at);
        ship.v = round ? WORLD.convoySpeed : q.speed * ((s.time < s.alarm[ship.group] ? 1.35 : 1) - (ship.hurt ? 0.4 : 0));
        ship.x = p.x; ship.y = p.y;
        ship.heading = turn(ship.heading, p.heading, 2 * dt);
        if (q && q.loop === false && at >= pathOf(q).length) { s.lost.push(ship.id); delete s.contacts[ship.id]; events.push({ type: 'escape', key: 'evEscape', ship: ship.id }); }
        continue;
      }
      const n = hunters.indexOf(ship);
      const goal = n === 0 ? s.lastKnown : n > 0 ? { x: s.lastKnown.x + 160 * Math.sin(n * 2 + s.time / 30), y: s.lastKnown.y + 160 * Math.cos(n * 2 + s.time / 30) }
        : round ? orbit(round, s.time, WORLD.convoySpeed) : escortStation(s, q, s.convoy[ship.group], q.escorts.find((e) => e.id === ship.id));
      if (n >= 0 && !s.drill) attack(s, ship, events);
      if (ship.out && (n < 0 || isSurfaced(s) || s.time >= ship.bombAt)) delete ship.out;
      const to = ship.out || goal, away = dist(ship, to);
      ship.v = 0;
      if (away < 15 || (n >= 0 && isSurfaced(s) && dist(ship, s.boat) < RAM.standoff)) continue; // Ein Boot an der Oberfläche beschießen sie, statt es zu rammen
      ship.heading = turn(ship.heading, bearing(ship, to), 9 * dt);
      const v = Math.min(5.5, away / 10);
      const nx = ship.x + Math.sin(ship.heading * RAD) * v * dt;
      const ny = ship.y - Math.cos(ship.heading * RAD) * v * dt;
      if (depthAt(nx, ny) > 4) { ship.x = nx; ship.y = ny; ship.v = v; } else ship.heading = norm(ship.heading + 14 * dt);
    }
    if (s.lost.length) s.ships = s.ships.filter((x) => !s.lost.includes(x.id));
  }

  // --- Zusammenstöße ---
  // a und b brauchen x, y, heading, length und depth. null = sie berühren sich nicht,
  // sonst { x, y, gap }: Richtung, in die a ausweichen muss, und wie weit
  function touch(a, b) {
    const room = (a.length + b.length) * 0.075; // halbe Breite beider Rümpfe, wie in art.js gezeichnet
    if (Math.abs(a.depth - b.depth) >= RAM.depth || dist(a, b) > (a.length + b.length) / 2) return null;
    // Rümpfe als Strecken von Heck bis Bug mit runden Enden
    const keel = (o) => { const n = o.length * 0.425, dx = Math.sin(o.heading * RAD) * n, dy = -Math.cos(o.heading * RAD) * n; return [{ x: o.x - dx, y: o.y - dy }, { x: o.x + dx, y: o.y + dy }]; };
    const nearest = (p, [u, v]) => { const dx = v.x - u.x, dy = v.y - u.y, k = clamp(((p.x - u.x) * dx + (p.y - u.y) * dy) / (dx * dx + dy * dy), 0, 1); return { x: u.x + dx * k, y: u.y + dy * k }; };
    const side = (p, [u, v]) => (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x);
    const A = keel(a), B = keel(b);
    const pairs = [...A.map((p) => [p, nearest(p, B)]), ...B.map((p) => [nearest(p, A), p])].map(([p, q]) => ({ x: p.x - q.x, y: p.y - q.y, d: dist(p, q) })).sort((p, q) => p.d - q.d);
    const crossed = side(A[0], B) * side(A[1], B) < 0 && side(B[0], A) * side(B[1], A) < 0;
    if (!crossed && pairs[0].d >= room) return null;
    if (!crossed && pairs[0].d > 0.01) return { x: pairs[0].x / pairs[0].d, y: pairs[0].y / pairs[0].d, gap: room - pairs[0].d };
    // Die Rümpfe liegen übereinander: quer zu b hinaus, zu der Seite, auf der a schon liegt
    const s = side(a, B) >= 0 ? 1 : -1, h = b.heading * RAD;
    return { x: Math.cos(h) * s, y: Math.sin(h) * s, gap: room };
  }
  // Geschwindigkeit, mit der zwei Rümpfe aufeinandertreffen. speed: Fahrt in Richtung des Bugs
  function impact(a, b) {
    const vx = (o) => Math.sin(o.heading * RAD) * o.speed, vy = (o) => -Math.cos(o.heading * RAD) * o.speed;
    return Math.hypot(vx(a) - vx(b), vy(a) - vy(b));
  }
  // Schiebt ein Boot aus einem fremden Rumpf, aber nie auf Land
  function shove(b, hit) {
    const x = clamp(b.x + hit.x * hit.gap, 50, WORLD.size - 50), y = clamp(b.y + hit.y * hit.gap, 50, WORLD.size - 50);
    if (depthAt(x, y) >= 5) { b.x = x; b.y = y; }
  }
  const hullAt = (ship) => ({ x: ship.x, y: ship.y, heading: ship.heading, speed: ship.v || 0, length: defs[ship.id].length, depth: 0 });
  function stepRamming(s, events) {
    const b = s.boat, length = craftOf(b).length;
    s.rammed = (s.rammed || []).filter((id) => s.ships.some((x) => x.id === id && x.sunkAt === undefined && dist(x, b) < (defs[id].length + length) / 2 + 40));
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined || dist(ship, b) > 700) continue;
      const other = hullAt(ship), me = { ...b, length }, hit = touch(me, other);
      if (!hit) { if (approaching(s, ship, me, other)) { s.warned = s.time; events.push({ type: 'close', key: 'evClose' }); } continue; }
      const hard = impact(me, other);
      shove(b, hit);
      if (s.rammed.includes(ship.id)) continue; // Derselbe Stoß richtet nur einmal Schaden an
      s.rammed.push(ship.id); tag(s, ship.id);
      b.speed = 0; b.throttle = 1; s.waypoint = null;
      events.push({ type: 'ram', key: 'evRam', ship: ship.id });
      if (s.drill) continue;
      // So ein Stoß bleibt nicht unbemerkt
      if (ship.group !== undefined) s.alarm[ship.group] = s.time + 240;
      s.suspicion = Math.max(s.suspicion, 0.8); s.lastKnown = { x: b.x, y: b.y };
      harm(s, clamp(Math.round(hard / 2), 1, RAM.points), events, 'ram');
      if (s.status !== 'playing') return;
    }
  }
  // Kommt ein Schiff, das die Besatzung sieht oder hört, auf Kollisionskurs heran?
  function approaching(s, ship, me, other) {
    const c = s.contacts[ship.id];
    if (s.drill || (!c?.seen && !c?.heard) || s.rammed.includes(ship.id) || s.time - (s.warned ?? -1e6) < RAM.quiet) return false;
    const later = (o, t) => ({ ...o, x: o.x + Math.sin(o.heading * RAD) * o.speed * t, y: o.y - Math.cos(o.heading * RAD) * o.speed * t });
    for (let t = 2; t <= RAM.warn; t += 2) if (touch(later(me, t), later(other, t))) return true;
    return false;
  }

  // --- Angriff der Begleitboote, Schäden und Reparatur ---
  function attack(s, ship, events) {
    if (isSurfaced(s)) {
      const d = dist(ship, s.boat);
      if (s.suspicion < ATTACK.gunAt || d > ATTACK.gunRange || s.time < (ship.gunAt || 0) || !lineClear(ship, s.boat)) return;
      ship.gunAt = s.time + ATTACK.gunWait;
      // Sie halten auf den Punkt vor, an dem das Boot ohne Kurswechsel wäre
      const b = s.boat, way = b.speed * (d / GUN.speed), a = random(s) * 360 * RAD, off = Math.sqrt(random(s)) * (10 + d * 0.05);
      const at = { x: b.x + Math.sin(b.heading * RAD) * way + Math.sin(a) * off, y: b.y - Math.cos(b.heading * RAD) * way + Math.cos(a) * off };
      s.shells.push({ x: ship.x, y: ship.y, heading: bearing(ship, at), run: 0, range: dist(ship, at) });
      return;
    }
    if (!ship.bombs) {
      if (s.time < (ship.bombAt || 0) || dist(ship, s.lastKnown) > ATTACK.reach) return;
      ship.bombs = ATTACK.pattern; ship.bombAt = s.time;
      if (dist(ship, s.boat) < 500) events.push({ type: 'splash', key: 'evSplash' });
    }
    if (s.time < ship.bombAt) return;
    s.charges.push({ x: ship.x + (random(s) - 0.5) * 60, y: ship.y + (random(s) - 0.5) * 60, t: s.time });
    ship.bombs--; ship.bombAt = s.time + (ship.bombs ? ATTACK.gap : ATTACK.wait);
    // Nach dem Wurf läuft es ab, um wieder horchen zu können. Das ist die Gelegenheit zum Wegschleichen.
    if (!ship.bombs) ship.out = { x: ship.x + Math.sin(ship.heading * RAD) * ATTACK.out, y: ship.y - Math.cos(ship.heading * RAD) * ATTACK.out };
  }
  function stepAttacks(s, dt, events) {
    s.blasts = s.blasts.filter((q) => s.time - q.t < 12);
    s.charges = s.charges.filter((q) => {
      if (s.time - q.t < ATTACK.fuse) return true;
      s.blasts.push({ x: q.x, y: q.y, t: s.time, kind: 'depth' });
      const ring = !isSurfaced(s) && ATTACK.blast.find(([r]) => dist(q, s.boat) < r);
      if (ring) harm(s, ring[1], events);
      return false;
    });
    s.shells = s.shells.filter((q) => {
      const d = Math.min(GUN.speed * dt, q.range - q.run);
      q.x += Math.sin(q.heading * RAD) * d; q.y -= Math.cos(q.heading * RAD) * d; q.run += d;
      if (q.run < q.range) return true;
      s.blasts.push({ x: q.x, y: q.y, t: s.time, kind: 'shell' });
      if (isSurfaced(s) && dist(q, s.boat) < 25) harm(s, ATTACK.shell, events);
      return false;
    });
  }
  function harm(s, n, events, reason = 'hull') {
    if (s.status !== 'playing') return;
    s.boat.hull = Math.max(0, s.boat.hull - n);
    if (!s.boat.hull) { s.status = 'lost'; s.reason = reason; events.push({ type: 'end' }); return; }
    if (n > 1 || random(s) < 0.4) {
      const k = SYSTEMS[Math.floor(random(s) * SYSTEMS.length)];
      s.damage[k] = Math.min(1, s.damage[k] + 0.25 * n);
    }
    if (reason !== 'ram') events.push({ type: 'hurt', key: 'evHurt' }); // den Zusammenstoß meldet evRam schon
  }
  // Die Besatzung repariert immer eine Anlage zur Zeit: die gewählte, sonst die am schwersten beschädigte
  const repairing = (s) => (s.damage[s.repair] > 0 ? s.repair : SYSTEMS.reduce((best, k) => (s.damage[k] > (best ? s.damage[best] : 0) ? k : best), null));
  function stepRepair(s, dt, events) {
    s.decoyWait = Math.max(0, s.decoyWait - dt);
    if (s.decoy && s.time > s.decoy.until) s.decoy = null;
    const k = repairing(s);
    if (!k) { s.repair = null; return; }
    if (k === 'engine' && s.machine.heat > MACHINE.melt) return; // Am glühenden Motor kann niemand arbeiten
    s.damage[k] = Math.max(0, s.damage[k] - (dt / REPAIR_SECONDS) * (s.boat.mods?.crew || 1));
    if (!s.damage[k]) { s.repair = null; events.push({ type: 'fixed', key: FIXED[k] }); }
  }
  // Täuschkörper: lenkt die Suche eine Weile auf die Stelle, an der er ausgesetzt wurde
  function dropDecoy(s) {
    if (s.status !== 'playing' || s.drill || !s.decoys || s.decoyWait > 0 || isSurfaced(s)) return false;
    s.decoys--; s.decoyWait = DECOY.wait; s.decoy = { x: s.boat.x, y: s.boat.y, until: s.time + DECOY.seconds };
    s.lastKnown = { x: s.boat.x, y: s.boat.y };
    return true;
  }

  // Wie weit das Boot bemerkt werden kann
  function noticeRange(s, watcherKind) {
    const b = s.boat, c = craftOf(b), still = canLook(s) && !onDiesel(s), noise = Math.abs(b.speed) * c.noise * racket(s);
    if (isSurfaced(s)) return (watcherKind === 'escort' ? 1600 : 1000) * c.profile * (s.plan && night(s) ? 0.75 : 1) * Math.max(0.6, s.plan?.sight || 1) * (still ? 0.7 : 1);
    if (watcherKind !== 'escort') return 0;
    // Ohne Diesel fehlt der größte Lärm an Bord, im Stand wie in Fahrt. Ganz unten ist es trotzdem noch leiser
    if (canLook(s)) return (still ? 160 + noise * 90 : 300 + noise * 120) * din(s) + (b.scopeUp ? 250 : 0);
    return (90 + 30 * b.speed * b.speed * c.noise * racket(s)) * din(s); // Schleichfahrt zahlt sich aus, volle Fahrt hört man weit
  }
  function stepSuspicion(s, dt, events) {
    const before = s.suspicion;
    let rise = 0;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) continue;
      const r = noticeRange(s, isEscort(ship.id) ? 'escort' : 'ship'), d = dist(ship, s.boat);
      if (!s.drill && !canLook(s) && d < ATTACK.deaf) continue;
      if (d < r && (rise < 0.012 + 0.06 * (1 - d / r)) && (!canLook(s) || lineClear(ship, s.boat))) rise = Math.max(rise, 0.012 + 0.06 * (1 - d / r));
    }
    const fooled = s.decoy && !isSurfaced(s);
    if (fooled) rise = 0;
    s.suspicion = clamp(s.suspicion + (rise || -0.01) * dt, 0, s.drill && drillOf(s).safe ? 0.99 : 1);
    if (rise) s.lastKnown = { x: s.boat.x, y: s.boat.y };
    // Schwankt der Wert um die Schwelle, ist das ein und derselbe Alarm
    const fresh = before < 0.4 && s.suspicion >= 0.4 && !(s.time - s.alertAt < 90);
    if (s.suspicion >= 0.4) s.alertAt = s.time;
    if (fresh) s.alerts = (s.alerts || 0) + 1;
    if (fresh && s.ships.some((x) => x.sunkAt === undefined && isEscort(x.id))) events.push({ type: 'alert', key: 'evAlert' });
    if (s.drill && s.suspicion >= 1) { s.status = 'lost'; events.push({ type: 'end' }); }
  }

  // --- Horchgerät ---
  // Es braucht Wasser um sich, und die eigene Schraube darf nicht lauter sein als alles andere.
  // Einige Überwasserschiffe haben ihr Horchgerät am Kiel und horchen immer.
  const hasEars = (s) => !isSurfaced(s) || !!CRAFT.of(s.boat.type).listen;
  // Ein Gerät am Kiel hört auch noch bei „Klein“ über Wasser.
  const listening = (s) => hasEars(s) && Math.abs(s.boat.speed) < (isSurfaced(s) ? 3 : 2);
  // Schall reicht nur so weit wie RANGE.listen, und Land zwischen Boot und Schiff schluckt ihn ganz
  const audible = (s, ship) => listening(s) && dist(ship, s.boat) < RANGE.listen && lineClear(s.boat, ship);
  // Was in Richtung a zu hören ist, das Lauteste zuerst. off: Abstand zur genauen Peilung in Grad, power: Stärke in Peilrichtung, level: Stärke jetzt.
  // Genau in der Peilung ist es am lautesten, ein schwacher Rest verrät schon aus einigem Abstand, dass dort etwas ist.
  // In der Arcade-Runde: mute = für dieses Boot nicht zu hören, fakes = Köder anderer Boote.
  function hydrophone(s, a) {
    return [...s.ships, ...(s.fakes || [])].filter((x) => x.sunkAt === undefined && !x.mute && audible(s, x)).map((x) => {
      const off = angleDiff(bearing(s.boat, x), a), power = 0.35 + 0.65 * (1 - dist(x, s.boat) / RANGE.listen);
      return { id: x.id, off, power, level: power * (0.85 * Math.exp(-((off / HYDRO.width) ** 2)) + 0.15 * Math.exp(-((off / HYDRO.skirt) ** 2))) };
    }).sort((p, q) => q.level - p.level);
  }
  // Das Geräusch, auf das das Gerät gerade zeigt, oder null
  const onTarget = (s, a) => hydrophone(s, a).find((q) => Math.abs(q.off) <= HYDRO.reach) || null;
  // Schreibt die eingestellte Peilung auf, so genau oder ungenau, wie der Spieler sie getroffen hat
  function noteBearing(s, a) {
    const hit = onTarget(s, a);
    if (!hit) return null;
    const note = { a: Math.round(norm(a)) % 360, t: s.time, x: s.boat.x, y: s.boat.y, fast: isEscort(hit.id) };
    s.heard.push(note);
    if (s.heard.length > 6) s.heard.shift();
    return note;
  }

  // Reicht der Blick, um ein Schiff zu entdecken? off: Abstand zur Blickmitte in Grad, see: Sichtweite bei voller Vergrößerung.
  // Durch das Glas sieht man weiter, aber nur einen schmalen Ausschnitt. Ab LOOKOUT.full reicht der Blick bis zur Sichtweite.
  function glimpse(view, off, d, see) {
    const zoom = view.zoom || 4;
    return Math.abs(off) < Math.atan(Math.tan(LOOKOUT.half * RAD) / zoom) / RAD && d < see * (zoom >= LOOKOUT.full ? 1 : zoom > 1 ? LOOKOUT.low : LOOKOUT.naked);
  }
  // Schiffe entdeckt der Spieler selbst mit Periskop oder Fernglas. Auf der Brücke meldet der Ausguck nur, was schon nah ist.
  // Ein entdecktes Schiff behält die Besatzung im Auge, solange es in Sicht bleibt.
  function stepContacts(s, dt, view, events) {
    const b = s.boat;
    const see = isSurfaced(s) || (canLook(s) && b.scopeUp) ? sight(s) : 0;
    let fresh = null;
    for (const ship of s.ships) {
      if (ship.sunkAt !== undefined) continue;
      const d = dist(ship, b), c = s.contacts[ship.id];
      let seen = d < see && lineClear(b, ship);
      if (seen && !c?.seen && !(isSurfaced(s) && d < see * LOOKOUT.watch)) {
        const held = view && glimpse(view, angleDiff(bearing(b, ship), view.bearing), d, see) ? (s.spotting[ship.id] || 0) + dt : 0;
        s.spotting[ship.id] = held; seen = held >= LOOKOUT.hold;
      }
      const heard = !seen && audible(s, ship);
      if (seen) {
        if (!c || s.time - c.time > 240) fresh = 'evSeen';
        s.contacts[ship.id] = { x: ship.x, y: ship.y, heading: ship.heading, time: s.time, seen, heard: false };
        tag(s, ship.id); if (view) sketch(s, ship, view);
      } else if (heard && !c) {
        fresh ||= 'evNoise';
        s.contacts[ship.id] = { time: -1e9, seen: false, heard: true, x: 0, y: 0, heading: 0 };
      } else if (c) { c.seen = false; c.heard = heard; }
    }
    if (fresh) events.push({ type: 'contact', key: fresh });
  }

  // view: { bearing, zoom } bei Blick durch Periskop oder von der Brücke, sonst null
  function stepRecording(s, dt, view, events) {
    s.aim = null;
    if (!view || !canLook(s)) return;
    let best = null;
    for (const ship of s.ships) {
      if (isEscort(ship.id) || ship.sunkAt !== undefined || !s.contacts[ship.id]?.seen) continue; // erst entdecken, dann verfolgen
      const off = Math.abs(angleDiff(bearing(s.boat, ship), view.bearing)), range = dist(ship, s.boat);
      const see = sight(s);
      if (off < RECORD_ANGLE && range < see && (!best || off < best.off) && lineClear(s.boat, ship)) best = { id: ship.id, off, range };
    }
    if (!best) return;
    s.aim = { id: best.id, range: best.range, close: best.range < RANGE.record };
    const have = s.recorded[best.id] || 0;
    if (!s.aim.close || have >= 1) return;
    s.recorded[best.id] = Math.min(1, have + (dt / RECORD_SECONDS) * (1 - 0.7 * s.damage.scope));
    if (s.recorded[best.id] >= 1) {
      events.push({ type: 'recorded', key: canShoot(s) ? 'evRecorded' : 'evDrillRecorded', ship: best.id });
    }
  }
  // Das entdeckte Schiff, das dem Fadenkreuz am nächsten liegt, oder null
  function targetAt(s, a) {
    const off = (x) => Math.abs(angleDiff(bearing(s.boat, x), a));
    return s.ships.filter((x) => x.sunkAt === undefined && !x.veiled && s.contacts[x.id]?.seen && off(x) < 5).sort((p, q) => off(p) - off(q))[0] || null;
  }
  // Schreibt eine gemessene Entfernung auf, so genau, wie der Spieler gemessen hat. x, y: eigener Ort dabei
  function noteRange(s, id, r) {
    const ship = s.ships.find((x) => x.id === id);
    if (!ship || !(r > 0)) return null;
    return s.ranged[id] = { r: Math.round(r / 10) * 10, a: Math.round(bearing(s.boat, ship)) % 360, t: s.time, x: s.boat.x, y: s.boat.y };
  }
  // Misst das Schiff am Fadenkreuz a, schreibt es auf und stellt den Torpedo darauf ein. Weit weg, bei Seegang und mit beschädigtem Sehrohr ist es ungenauer.
  // luck: -1 bis 1, Richtung und Größe des Fehlers. rough: Der Fehler kann größer sein als der Spielraum des Zünders. null = kein Schiff
  function measure(s, a, luck = Math.random() * 2 - 1) {
    const ship = canLook(s) ? targetAt(s, a) : null;
    if (!ship) return null;
    const old = rangeTo(s, ship.id), n = (old?.n || 0) + 1, off = old?.n ? old.off : luck, d = dist(s.boat, ship);
    const error = Math.min(RANGING.most, (RANGING.part * d / 1000) * (1 + (s.damage?.scope || 0)) * (1 + swell(s) * (isSurfaced(s) ? 0.4 : 0.2))) / 2 ** (n - 1);
    const q = Object.assign(noteRange(s, ship.id, d * (1 + off * error)), { n, off });
    if (canShoot(s)) setRange(s, q.r);
    // Aus Entfernung und Größe im Glas ergibt sich die Länge, von vorn oder hinten nicht
    if (s.sketches?.[ship.id] && Math.abs(Math.sin(angleDiff(ship.heading, bearing(s.boat, ship)) * RAD)) > 0.5) s.sketches[ship.id].len = Math.round((defs[ship.id].length * q.r) / d / 5) * 5;
    return { id: ship.id, r: q.r, n, rough: error * d > Math.max(FUSE.least, d * FUSE.part) };
  }
  // Die letzte Messung zu einem Schiff, solange sie noch etwas taugt
  const rangeTo = (s, id) => { const q = s.ranged?.[id]; return q && s.time - q.t < 300 ? q : null; };
  const targetCount = (s) => s.ships.filter((x) => !isEscort(x.id)).length;

  // --- Aufträge ---
  // identify: die in ids am Kartentisch richtig bestimmen. Sind alle eingetragen und eines ist falsch, fehlt am Stand eins
  // sink: n beliebige Schiffe oder die in ids versenken, scan: die in ids erfassen, visit: im Umkreis von r einige Sekunden (hold) aufgetaucht liegen
  function goalState(s, goal) {
    const down = (id) => s.ships.some((x) => x.id === id && x.sunkAt !== undefined);
    if (goal.type === 'sink') return goal.ids ? { have: goal.ids.filter(down).length, need: goal.ids.length } : { have: Math.min(s.sunk, goal.n), need: goal.n };
    if (goal.type === 'identify') {
      const have = goal.ids.filter((id) => s.known?.[id]).length, need = goal.ids.length;
      return { have: have === need && !goal.ids.every((id) => s.known[id] === id) ? need - 1 : have, need };
    }
    if (goal.type === 'scan') return { have: goal.ids.filter((id) => s.recorded[id] >= 1).length, need: goal.ids.length };
    return { have: Math.min(goal.hold, Math.floor(s.visited)), need: goal.hold };
  }
  // Gehört das Schiff zum Auftrag? Bei Aufträgen ohne bestimmtes Ziel zählt jedes, Begleitboote sind nie falsch
  function wanted(s, id) {
    const hunts = [...(s.plan?.goals || []), ...(s.plan?.bonus ? [s.plan.bonus] : [])].filter((q) => q.type === 'sink');
    return !hidden(s) || isEscort(id) || !hunts.some((q) => q.ids) || hunts.some((q) => !q.ids || q.ids.includes(id));
  }
  const met = (s, goal) => { const g = goalState(s, goal); return g.have >= g.need; };
  const goalsMet = (s) => s.plan.goals.every((q) => met(s, q));
  // Ist der Auftrag noch zu schaffen?
  function possible(s) {
    const left = s.ships.filter((x) => x.sunkAt === undefined && !isEscort(x.id));
    return s.plan.goals.every((q) => {
      if (met(s, q) || q.type === 'visit') return true;
      if (q.ids) return q.ids.every((id) => (q.type === 'scan' && s.recorded[id] >= 1) || (q.type === 'identify' && s.known?.[id] === id) || s.ships.some((x) => x.id === id && (q.type === 'sink' || x.sunkAt === undefined)));
      return s.sunk + left.length >= q.n;
    });
  }
  // Zusatzziel, erst bei der Rückkehr abgerechnet
  function bonusMet(s) {
    const q = s.plan.bonus;
    if (!q) return false;
    if (q.type === 'quiet') return !s.alerts;
    if (q.type === 'shots') return s.fired <= q.n;
    if (q.type === 'time') return s.time - s.began <= q.minutes * 60;
    return met(s, q);
  }
  function stepOrders(s, dt, events) {
    const spot = s.plan.goals.find((q) => q.type === 'visit' && !met(s, q));
    if (spot && isSurfaced(s) && dist(s.boat, spot) < spot.r && Math.abs(s.boat.speed) < 1.5) {
      if (!s.visited) events.push({ type: 'visit', key: 'evVisit' });
      s.visited += dt;
    }
    const done = s.plan.goals.filter((q) => met(s, q)).length;
    if (done > s.lastGoal) events.push({ type: 'goal', key: goalsMet(s) ? 'evHome' : 'evGoal' });
    s.lastGoal = done;
    stepRadio(s, events);
    if (!possible(s)) { s.status = 'lost'; s.reason = 'escaped'; events.push({ type: 'end' }); }
  }
  // --- Funk ---
  // Über Funk kommen nur Befehle. Wo die Schiffe genau sind, verrät allein das Horchgerät.
  // kind: orders = Auftrag zu Beginn, home = Rückruf. got: 0 bis 1, so viel davon ist aufgenommen (radio.js).
  // Die Antenne reicht bis Periskoptiefe. Tiefer kommt nichts an, der Spruch wird dann nach dem Auftauchen gesendet.
  function stepRadio(s, events) {
    if (!canLook(s)) return;
    const send = (kind) => { s.radio.push({ kind, t: s.time, got: 0 }); events.push({ type: 'radio', key: 'evRadio', kind }); };
    const has = (kind) => s.radio.some((q) => q.kind === kind);
    if (!has('orders')) { if (s.time - s.began >= 3) send('orders'); return; }
    if (!goalsMet(s)) return;
    s.doneAt ??= s.time;
    if (!has('home') && s.time - s.doneAt >= 8) send('home');
  }
  // Die Seekarte ist in 5 × 5 Sektoren zu 2 km geteilt: A bis E von West nach Ost, 1 bis 5 von Nord nach Süd
  const SECTOR = 2000;
  const sectorOf = (p) => { const n = (v) => clamp(Math.floor(v / SECTOR), 0, WORLD.size / SECTOR - 1); return 'ABCDE'[n(p.x)] + (n(p.y) + 1); };
  // Was der Befehl verrät: die Sektoren der Treffpunkte (visit) und die, in denen die gesuchten Schiffe beim Ablegen stehen (ships)
  function sectors(plan) {
    const hunt = plan.goals.filter((q) => q.type !== 'visit'), once = (list) => [...new Set(list.map(sectorOf))];
    const ships = plan.groups.flatMap((group) => (group.ships || []).filter((x) => hunt.some((q) => !q.ids || q.ids.includes(x.id))).map((x) => pathPoint(pathOf(group), (group.start || 0) + (x.offset || 0))));
    return { visit: once(plan.goals.filter((q) => q.type === 'visit')), ships: once(ships) };
  }
  function stepHarbour(s, events) {
    const h = WORLD.harbour, b = s.boat;
    if (dist(b, h) >= h.r) return;
    if (goalsMet(s)) { s.status = 'won'; events.push({ type: 'end' }); return; }
    const full = decoysOf(b.mods);
    if (s.ammo >= fullAmmo(s) && b.hull >= b.maxHull && s.decoys >= full && !repairing(s)) return;
    s.bay = newBay(craftOf(b)); s.ammo = fullAmmo(s); b.hull = b.maxHull; s.decoys = full; s.damage = noDamage(); s.repair = null; s.machine.heat = Math.min(s.machine.heat, 0.5);
    events.push({ type: 'refill', key: 'evRefill' });
  }

  function step(s, dt, view) {
    const events = [];
    if (s.status !== 'playing') return events;
    WORLD.use(s.plan?.chart);
    s.time += dt;
    stepBoat(s, dt, events);
    if (s.machine) stepMachine(s, dt, events);
    stepShips(s, dt, events);
    stepRamming(s, events);
    if (s.status !== 'playing') return events;
    stepTorpedoes(s, dt, events);
    stepContacts(s, dt, view, events);
    stepRecording(s, dt, view, events);
    stepSuspicion(s, dt, events);
    if (s.drill) { if (s.status === 'playing') stepDrill(s, events); return events; }
    stepAttacks(s, dt, events);
    stepRepair(s, dt, events);
    if (s.status === 'playing') stepOrders(s, dt, events);
    if (s.status === 'playing') stepHarbour(s, events);
    return events;
  }

  const SIM = { hidden, BOOK, bookOf, knownAs, identify, wanted, SKETCH, MACHINE, CREW, onDiesel, charging, current, revs, turning, heatGoal, racket, setMachine, handRepair, stepMachine, stepRepair, noDamage, CREW_HEAT, approaching, audible, hasEars, THROTTLE, DEPTHS, RANGE, TORPEDO, KINDS, BAY, GUN, FUSE, RANGING, LOOKOUT, fuseFor, fuseState, setRange, targetAt, measure, noteRange, rangeTo, glimpse, newBay, stock, tubeReady, readyTubes, nextKind, work, stepBay, release, din, SINK_SECONDS, SYSTEMS, ATTACK, RAM, DECOY, DAY, defs, isEscort, night, sight, routeLength, makePath, pathPoint, pathOf, classicPlan, clamp, norm, angleDiff, dist, bearing, coastRadius, depthAt, pathClear, lineClear, usable,
    routePoint, escortStation, goalState, met, goalsMet, bonusMet, repairing, dropDecoy, hullOf, newGame, newDrill, drillOf, nextStep, targetCount, upgrade, canShoot, fire, launch, moveTorpedo, torpedoHits, leadBearing, aimBearing, step, stepBoat, touch, impact, shove, isSurfaced, swell, canLook, snorkeling, noticeRange, listening, hydrophone, onTarget, noteBearing, SECTOR, sectorOf, sectors };
  root.SIM = SIM;
  if (typeof module !== 'undefined') module.exports = SIM;
})(globalThis);
