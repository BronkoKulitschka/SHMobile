// Was gerade zu hören ist: leitet Klänge allein aus dem Spielzustand ab und kennt selbst kein Web Audio.
// cues() vergleicht zwei Bilder und nennt einmalige Klänge, mix() nennt die Dauergeräusche. sound.js spielt beides.
// Neues Fahrzeug: Eintrag in CRAFT. Neue Meldung mit Klang: Eintrag in NEWS.
(function (root) {
  const SIM = root.SIM || require('./sim.js');
  const { clamp } = SIM;

  // engine: Motor über Wasser (Schleife aus sound.js), pitch: Tonlage, loud: Lautstärke, gear: Drehzahl je m/s
  // screw: Schraube, wie sie andere durchs Wasser hören, turns: deren Drehzahl
  const CRAFT = {
    small: { engine: 'diesel', pitch: 1.3, loud: 0.8, gear: 0.08, screw: 'sub', turns: 1.25 },
    standard: { engine: 'diesel', pitch: 1, loud: 1, gear: 0.08, screw: 'sub', turns: 1 },
    cruiser: { engine: 'diesel', pitch: 0.78, loud: 1.2, gear: 0.07, screw: 'sub', turns: 0.75 },
    speedboat: { engine: 'petrol', pitch: 0.9, loud: 1.1, gear: 0.06, screw: 'escort', turns: 1.6 },
    corvette: { engine: 'steam', pitch: 0.9, loud: 1.1, gear: 0.12, screw: 'escort', turns: 1 },
    trawler: { engine: 'bulb', pitch: 1, loud: 1, gear: 0.16, screw: 'cargo', turns: 1.4 },
    cargo: { screw: 'cargo', turns: 1 },
    tanker: { screw: 'cargo', turns: 0.8 },
    liner: { screw: 'cargo', turns: 1.2 },
    escort: { screw: 'escort', turns: 1 },
    ore: { screw: 'cargo', turns: 0.75 },
    ferry: { screw: 'cargo', turns: 1.3 },
    reefer: { screw: 'cargo', turns: 1.1 },
    collier: { screw: 'cargo', turns: 0.95 },
    timber: { screw: 'cargo', turns: 0.9 },
    mail: { screw: 'cargo', turns: 1.35 },
    bigtanker: { screw: 'cargo', turns: 0.7 },
    destroyer: { screw: 'escort', turns: 1.2 },
  };
  const own = (game) => (CRAFT[game.boat.type]?.engine ? CRAFT[game.boat.type] : CRAFT.standard);
  function craftOf(ship) {
    const d = SIM.defs[ship.id] || {};
    return CRAFT[ship.type] || CRAFT[d.type] || CRAFT[d.kind] || CRAFT.standard;
  }

  // Welche Meldung wie klingt. Schlüssel aus i18n.js
  const NEWS = {
    evHit: 'boom', evHitWrong: 'boom', evHurtShip: 'strike', evEscape: 'away', evSplash: 'splash', evHurt: 'hurt', evRadio: 'radio', evNoise: 'hear', evGoal: 'done', evHome: 'done', evVisit: 'contact',
    evFixed_engine: 'done', evFixed_battery: 'done', evFixed_scope: 'done', evFixed_tubes: 'done',
    arcSunk: 'wreck', arcOther: 'boom', evMiss: 'miss', evEarly: 'miss', evSpent: 'miss', evSeen: 'contact', arcSeen: 'contact', evHeard: 'hear',
    evAlert: 'warn', evBattery: 'power', arcAir: 'power', evAground: 'scrape', arcAground: 'scrape', evRam: 'strike', evClose: 'warn', arcRammed: 'wreck', evEdge: 'warn', arcEdge: 'warn', evRefill: 'loaded', evWaypoint: 'done', evStep: 'done',
    arcNewBoat: 'done', arcGo: 'horn', arcEcho: 'echo', arcPinged: 'pinged', arcGone: 'away',
    arcHurt: 'hurt', arcDamage: 'strike', arcSplash: 'splash',
    arcPlaneGo: 'takeoff', arcPlaneSpot: 'radio', arcPlaneBack: 'landing', arcPlaneNear: 'warn', arcPlaneSlow: 'warn', evDecoy: 'bubbles',
    evTube: 'loaded', evHot: 'warn', evMelt: 'hurt', evDiesel: 'crank',
  };

  // Regeln der Fahrzeuge stehen in craft.js, falls vorhanden
  const weapon = (game) => root.CRAFT?.of?.(game.boat.type)?.weapon || 'torpedo';

  // --- Richtung und Entfernung ---
  // where: { station, bearing, hydro, morse } aus main.js. hydro: Peilung am Horchgerät, morse: Es läuft ein Funkspruch ein. Im Periskop zählt die Blickrichtung, sonst der Kurs.
  const facing = (game, where) => (where?.station === 'look' && Number.isFinite(where.bearing) ? where.bearing : game.boat.heading);
  const HIDDEN = 1e5; // Schiffe mit unbekannter Entfernung liegen im Arcade-Modus absichtlich weit draußen
  function place(game, where, p) {
    const range = SIM.dist(game.boat, p), side = Math.sin(SIM.angleDiff(SIM.bearing(game.boat, p), facing(game, where)) * Math.PI / 180);
    // Direkt neben dem Boot gibt es kaum eine Richtung
    return { pan: side * 0.85 * clamp(range / 150, 0, 1), range: range > HIDDEN ? 2500 : range };
  }
  const near = (range, reach) => clamp(1 - range / reach, 0, 1) ** 2;
  // Einzelne Klänge von draußen: weit weg leiser und dumpfer
  function outside(game, where, p, reach = 5000) {
    const { pan, range } = place(game, where, p), k = clamp(1 - range / reach, 0, 1);
    return { pan, gain: 0.2 + 0.8 * k * k, cut: 500 + 11000 * k ** 3 };
  }
  // Klang zu einer Meldung, ship: das betroffene Schiff
  function news(key, ship, game, where) {
    const name = NEWS[key];
    if (!name) return null;
    const s = ship && name === 'boom' && game?.ships.find((x) => x.id === ship);
    return [name, s ? outside(game, where, s) : {}];
  }

  // --- Einmalige Klänge ---
  const mark = (e) => `${e.t}|${e.x}|${e.y}`;
  function snapshot(game) {
    const b = game.boat;
    return {
      game, down: !!game.arcade?.down, ammo: game.ammo, bombs: game.bombs || 0, reload: game.reload, throttle: b.throttle, order: b.depthOrder, under: !SIM.isSurfaced(game), scope: !!b.scopeUp, drive: game.machine?.drive,
      aim: Object.fromEntries(Object.entries(game.recorded).map(([id, v]) => [id, Math.floor(v * 4 + 1e-6)])),
      charges: (game.charges || []).map(mark), blasts: (game.blasts || []).map(mark), shells: (game.shells || []).length, sonar: game.arcade?.sonar || 0,
    };
  }
  function cues(a, b, where) {
    if (!a || !b || a.game !== b.game) return [];
    const { game } = b, list = [], add = (name, opts = {}) => list.push([name, opts]);
    for (const e of game.blasts || []) if (!a.blasts.includes(mark(e))) add(e.kind === 'shell' ? 'burst' : 'depthcharge', outside(game, where, e, 3000));
    const charges = (game.charges || []).filter((e) => !a.charges.includes(mark(e)));
    for (const e of charges) add('splash', outside(game, where, e, 1500));
    const gun = b.shells > a.shells;
    if (gun) add('gun', outside(game, where, game.shells.reduce((p, q) => ((q.run || 0) < (p.run || 0) ? q : p)), 4000));
    if (a.down || b.down) return list; // Beim Sinken und mit dem neuen Boot springen alle Werte
    if (b.ammo < a.ammo && !gun) add(weapon(game) === 'gun' ? 'gun' : 'launch');
    if (b.bombs < a.bombs && !charges.length) add('splash');
    if (a.reload > 0 && b.reload <= 0 && b.ammo > 0 && !game.bay) add('loaded'); // Rohre melden sich mit evTube
    for (const id of Object.keys(b.aim)) if (b.aim[id] > (a.aim[id] || 0)) add(b.aim[id] >= 4 ? 'lock' : 'aim', { step: b.aim[id] });
    if (b.throttle !== a.throttle) add('telegraph', { step: b.throttle });
    if (b.order > a.order) { if (a.order === 0 && !a.under) add('klaxon'); add('flood'); }
    if (b.order < a.order) add('blow');
    if (b.under !== a.under) add(b.under ? 'under' : 'emerge');
    if (b.scope !== a.scope) add('hoist', { step: b.scope ? 1 : -1 });
    if (b.drive !== a.drive) add(b.drive === 'diesel' ? 'crank' : 'clutch');
    if (a.sonar > 0 && !b.sonar) add('ready');
    return list;
  }

  // --- Dauergeräusche ---
  const SILENCE = { waves: 0, wind: 0, deep: 0, wash: 0, room: 0, cut: 9000, wet: 0.12, engine: null, screws: [], torpedo: null, plane: null, ambient: [] };
  const MENU = { ...SILENCE, waves: 0.55, wind: 0.35, wet: 0.35, ambient: [{ name: 'gull', every: 16 }, { name: 'foghorn', every: 32 }] };
  function mix(game, where) {
    if (!game) return where?.menu ? MENU : SILENCE;
    const b = game.boat, up = SIM.isSurfaced(game), v = Math.abs(b.speed), down = !!game.arcade?.down, phones = where?.station === 'radio', below = where?.station === 'engine', inside = where?.station === 'control' || phones || below, type = own(game);
    const deep = clamp((b.depth - 4) / 40, 0, 1), ambient = [];
    const m = {
      ...SILENCE, ambient, screws: [],
      waves: up ? (inside ? 0.45 : 1) : 0.12 * (1 - deep), wind: up ? (inside ? 0.1 : 0.7) : 0, deep: up ? 0 : 0.5 + 0.5 * deep, wash: clamp(v / 8, 0, 1) * (up ? 1 : 0.35),
      room: inside ? 1 : up ? 0 : 0.45, cut: up ? 9000 : 2600 - 1300 * deep, wet: up ? 0.12 : 0.45,
    };
    // Bei „Stopp“ ist kein Motor zu hören, egal welcher Antrieb und welche Tiefe
    const runs = !down && SIM.turning(game);
    if (runs && up && SIM.onDiesel(game)) m.engine = { loop: type.engine, rate: clamp(type.pitch * (0.55 + v * type.gear), 0.3, 2.2), gain: type.loud * (0.35 + 0.65 * clamp(v / 6, 0, 1)) * (inside ? 1 : 0.75), cut: inside ? 1500 : 3200 };
    else if (runs && SIM.snorkeling(game)) m.engine = { loop: type.engine, rate: clamp(type.pitch * (0.5 + v * type.gear * 1.6), 0.3, 2.2), gain: type.loud * (0.25 + 0.45 * clamp(v / 3.5, 0, 1)), cut: 1100 };
    // Die E-Maschine summt nur, sie ist immer deutlich leiser als der Diesel bei gleicher Fahrt
    else if (runs) m.engine = { loop: 'electric', rate: clamp(type.pitch * (0.5 + v * 0.22), 0.3, 2.2), gain: type.loud * (0.08 + 0.28 * clamp(v / 3.5, 0, 1)), cut: 3000 };

    // Im Maschinenraum ist es am lautesten. Drehzahl und Hitze sind zu hören, Lecks zischen.
    if (m.engine && game.machine) m.engine.rate = clamp(m.engine.rate * (1 + game.machine.trim * 0.6), 0.3, 2.2);
    if (below && game.machine) {
      if (m.engine) { m.engine.gain *= 1.5; m.engine.cut = 5200; }
      if (game.damage?.engine > 0 || game.machine.heat >= SIM.MACHINE.hot) ambient.push({ name: 'steam', every: 1.1, steady: true });
      if (game.damage?.battery > 0) ambient.push({ name: 'spark', every: 1.6 });
    }
    // Im Funkraum trägt der Horcher Kopfhörer: Alles andere tritt zurück, und laut ist nur, worauf das Horchgerät zeigt
    if (phones) {
      m.room = 0.35; if (m.engine) m.engine.gain *= 0.35;
      if (where.morse) ambient.push({ name: 'morse', every: 0.85, steady: true });
      for (const q of SIM.hydrophone(game, where.hydro)) {
        const kind = craftOf(game.ships.find((x) => x.id === q.id)), gain = Math.sqrt(q.level);
        if (gain > 0.06) m.screws.push({ id: q.id, loop: kind.screw, rate: clamp(kind.turns, 0.4, 2.2), gain, pan: clamp(q.off / 30, -0.7, 0.7) });
      }
    }
    // Schrauben anderer Schiffe: nur, was das eigene Boot auch bemerkt. Ganz nah geht es durch die Bordwand.
    const ears = (up ? 0.5 : 1) * (where?.station === 'sea' || up ? 1 : 0.7);
    for (const s of game.ships) {
      const c = game.contacts[s.id];
      if (s.sunkAt !== undefined) {
        const age = game.time - s.sunkAt;
        if (age > 2 && age < SIM.SINK_SECONDS) ambient.push({ name: 'groan', id: s.id, every: 3.5, opts: outside(game, where, s, 3500) });
        continue;
      }
      const at = place(game, where, s), close = !game.arcade && at.range < 700 && SIM.lineClear(game.boat, s);
      if (phones || (!c?.seen && !c?.heard && !close)) continue;
      const kind = craftOf(s), quiet = kind.screw === 'sub' ? 0.6 : 1, gain = near(at.range, up ? 1600 : SIM.RANGE.listen) * ears * quiet;
      if (gain > 0.004) m.screws.push({ id: s.id, loop: kind.screw, rate: clamp(kind.turns * (0.8 + 0.06 * (s.v || 3)), 0.4, 2.2), gain, pan: at.pan });
      // Das suchende Wachboot horcht hörbar: je näher, desto schneller
      if (!game.arcade && !up && SIM.isEscort(s.id) && game.suspicion >= 0.4 && at.range < 3000) {
        ambient.push({ name: 'search', every: 1.4 + at.range / 700, steady: true, opts: outside(game, where, s, 3000) });
      }
    }
    m.screws.sort((p, q) => q.gain - p.gain); m.screws.length = Math.min(3, m.screws.length);

    let nearest = null;
    for (const t of game.torpedoes || []) { const at = place(game, where, t); if (!nearest || at.range < nearest.range) nearest = at; }
    if (nearest && near(nearest.range, 1600) > 0.01) m.torpedo = { gain: near(nearest.range, 1600) * (up ? 0.5 : 1), pan: nearest.pan, rate: 1.1 - 0.2 * clamp(nearest.range / 1600, 0, 1) };

    // Suchflugzeuge: das nächste zählt. Durchs Wasser dringt nur wenig, in der Tiefe nichts
    for (const p of game.planes || []) {
      const at = place(game, where, p), gain = near(at.range, 2600) * (up ? (inside ? 0.5 : 1) : 0.4 * (1 - deep));
      if (gain > 0.004 && gain > (m.plane?.gain || 0)) m.plane = { gain, pan: at.pan, rate: 1.08 - 0.16 * clamp(at.range / 2600, 0, 1), cut: up ? 700 + 3500 * near(at.range, 2600) : 600 };
    }

    if (up && !inside) ambient.push({ name: 'gull', every: SIM.depthAt(b.x, b.y) < 60 ? 9 : 26 }, { name: 'lap', every: 5 });
    if (inside) ambient.push({ name: 'gauge', every: 5 });
    if (!up) ambient.push({ name: 'drip', every: inside ? 6 : 14 }, { name: 'bubbles', every: 11 }, { name: 'creak', every: 26 - 18 * deep, opts: { gain: 0.35 + 0.65 * deep } });
    if (game.suspicion >= 0.4 && !down) ambient.push({ name: 'pulse', every: 1.3 - 0.7 * game.suspicion, steady: true, opts: { gain: 0.3 + 0.7 * game.suspicion } });
    return m;
  }

  root.SCAPE = { CRAFT, NEWS, SILENCE, MENU, craftOf, news, snapshot, cues, mix };
  if (typeof module !== 'undefined') module.exports = root.SCAPE;
})(globalThis);
