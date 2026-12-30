// Übungen für den Übungsplatz. Reihenfolge = Reihenfolge im Menü.
// Neue Übung: Eintrag hier, Texte drill_<id> und drill_<id>_<Schritt> in i18n.js. Mehr ist nicht nötig.
// start: Abweichungen vom normalen Startzustand, ships: Kreisbahnen um die Mitte (angle in Grad),
// steps: Bedingungen, die nacheinander erfüllt werden. Statt einer Funktion geht auch ein Objekt:
//   done: Bedingung (fehlt sie, geht es mit dem Knopf „Weiter“ voran), mark: hervorgehobenes Element,
//   view: Ansicht, in der er stattfindet. Ist eine andere offen, wird der Weg dorthin hervorgehoben,
//   order: Der Maschinentelegraf im Maschinenraum blinkt, nur dort wird die Fahrt eingestellt,
//   drum: Die Trommel für die Entfernung blinkt,
//   low: Der Hinweis im Torpedoraum steht unten, damit die Rohre frei bleiben,
//   damage, machine: neue Werte für Schäden und Maschinenraum, unload: Rohr 1 ist leer,
//   spawn: Schiffe, die mit diesem Schritt erscheinen, remove: Schiffe, die verschwinden, suspicion: neuer Wert, enter: Funktion beim Beginn des Schritts
// safe: Man kann nicht gestellt werden,
// torpedoes: Schießen erlaubt, der Vorrat geht nie aus. serve: Sind alle Rohre leer, lädt ausnahmsweise die Besatzung,
// respawn: versenkte Schiffe tauchen wieder auf.
(function (root) {
  const CENTRE = { x: 2600, y: 4100 };
  const near = (s, p, r = 90) => Math.hypot(s.boat.x - p.x, s.boat.y - p.y) < r;
  const aims = (s, p) => turned(s.boat.targetHeading, Math.atan2(p.x - s.boat.x, s.boat.y - p.y) * 180 / Math.PI) <= 6;
  const BUOYS = [{ x: 2600, y: 3750, step: 1 }, { x: 2950, y: 3500, step: 2 }, { x: 3250, y: 3900, step: 3 }];
  const MARK = { x: 3200, y: 3900, step: 6 }; // Boje im Tutorial
  // Tanker gemessen, höchstens um den Anteil part daneben. Der Torpedo verzeiht 15 %
  const measured = (s, part = 0.15) => { const q = s.ranged.tanker, ship = s.ships.find((x) => x.id === 'tanker'); return !!q && !!ship && Math.abs(q.r / Math.hypot(ship.x - s.boat.x, ship.y - s.boat.y) - 1) < part; };
  // Liegt das Kreuz ungefähr dort, wo Peilung und Entfernung hinzeigen?
  const plotted = (s, p) => { const q = s.ranged.tanker, a = q.a * Math.PI / 180; return Math.hypot(p.x - q.x - Math.sin(a) * q.r, p.y - q.y + Math.cos(a) * q.r) < 200; };
  const turned = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);

  const DRILLS = {
    steer: { view: 'control', zoom: 2, start: {}, ships: [], buoys: BUOYS, steps: [{ view: 'engine', order: true, done: (s) => s.boat.throttle >= 3 }, ...BUOYS.map((p) => ({ view: p.step === 3 ? 'sea' : undefined, done: (s) => near(s, p) }))] },
    dive: { view: 'control', start: { throttle: 3 }, ships: [], steps: [
      (s) => s.boat.depth >= 11.5 && s.boat.depth <= 13,
      (s) => s.boat.depth >= 44,
      { view: 'engine', order: true, done: (s) => s.boat.depth >= 40 && Math.abs(s.boat.speed) < 0.2 },
      (s) => s.boat.depth < 0.5,
    ] },
    engine: { view: 'engine', start: { throttle: 4 }, ships: [], steps: [
      { view: 'engine', done: (s) => s.machine.trim >= 0.1 },
      { view: 'engine', machine: { heat: 0.86 }, done: (s) => s.machine.pump > 0.5 && s.machine.heat < 0.8 },
      { view: 'engine', done: (s) => s.machine.mix >= 0.9 },
      { view: 'engine', mark: '#depth button:nth-child(2)', done: (s) => s.boat.depth > 4 && s.machine.drive === 'electric' },
      { view: 'engine', damage: { engine: 0.25 }, done: (s) => !s.damage.engine },
      { view: 'engine', mark: '#tools button[data-value=relax]', done: (s) => s.machine.drive === 'diesel' && !s.machine.trim && s.machine.pump === 0.5 && s.machine.mix === 0.5 },
    ] },
    scope: { view: 'control', start: { depth: 12, depthOrder: 1 },
      ships: [{ id: 'tanker', angle: 60, radius: 800 }, { id: 'frachter', angle: 250, radius: 1100 }],
      steps: [(s) => s.recorded.tanker >= 1 || s.recorded.frachter >= 1, (s) => s.recorded.tanker >= 1 && s.recorded.frachter >= 1] },
    listen: { view: 'radio', start: { depth: 12, depthOrder: 1 },
      ships: [{ id: 'tanker', angle: 70, radius: 1100 }, { id: 'wachboot', angle: 230, radius: 1100 }], safe: true,
      steps: [{ view: 'radio', done: (s) => s.heard.some((q) => !q.fast) }, { view: 'radio', done: (s) => s.heard.some((q) => q.fast) }] },
    shoot: { view: 'control', torpedoes: true, serve: true, start: { depth: 12, depthOrder: 1 }, ships: [{ id: 'tanker', angle: 60, radius: 800 }], steps: [
      (s) => s.recorded.tanker >= 1, { drum: true, done: (s) => measured(s) }, (s) => s.fired > 0, (s) => s.sunk > 0,
    ] },
    range: { view: 'look', torpedoes: true, zoom: 1, start: { depth: 12, depthOrder: 1 }, ships: [{ id: 'tanker', angle: 40, radius: 1200 }], steps: [
      { view: 'look', done: (s) => !!s.contacts.tanker?.seen },
      { view: 'look', drum: true, done: (s) => measured(s) },
      { view: 'look', mark: '#tools button[data-value=closer]', drum: true, done: (s) => s.drill.zoom >= 7 && measured(s, 0.06) },
      { view: 'sea', mark: '#tools button[data-value=pencil]', done: (s) => s.table?.lines.some((l) => turned(l.a, s.ranged.tanker.a) <= 5) },
      { view: 'sea', mark: '#tools button[data-value=span]', done: (s) => s.table?.crosses.some((q) => q.t !== undefined && plotted(s, q)) },
    ] },
    load: { view: 'torpedo', start: { depth: 12, depthOrder: 1 }, ships: [], steps: [
      { view: 'torpedo', unload: true, low: true, done: (s) => s.bay.tubes[0].step >= 1 },
      { view: 'torpedo', low: true, done: (s) => s.bay.tubes[0].step >= 2 },
      { view: 'torpedo', done: (s) => s.bay.tubes[0].step >= 3 },
      { view: 'torpedo', done: (s) => s.bay.tubes[0].fill >= 1 },
      { view: 'torpedo', damage: { tubes: 0.25 }, done: (s) => !s.damage.tubes },
    ] },
    // unknown: Schiffe heißen wie im Einsatz nur „Kontakt“, bis man sie bestimmt
    identify: { view: 'look', unknown: true, start: { depth: 12, depthOrder: 1 }, ships: [{ id: 'tanker', angle: 40, radius: 900 }, { id: 'grosstanker', angle: 130, radius: 1000 }], steps: [
      { view: 'look', mark: '#tools button[data-value=closer]', done: (s) => ['tanker', 'grosstanker'].every((id) => s.sketches[id]?.q >= 0.4) },
      { view: 'sea', mark: '#tools button[data-value=book]', done: (s) => ['tanker', 'grosstanker'].every((id) => s.known[id] === id) },
    ] },
    evade: { view: 'sea', zoom: 2, start: { depth: 12, depthOrder: 1, throttle: 3 }, suspicion: 0.65,
      ships: [{ id: 'wachboot', angle: 90, radius: 600 }],
      steps: [(s) => s.boat.depth >= 40, (s) => s.suspicion <= 0] },
    free: { view: 'control', safe: true, respawn: true, torpedoes: true, start: { depth: 12, depthOrder: 1 },
      ships: [{ id: 'frachter', angle: 20, radius: 900 }, { id: 'tanker', angle: 140, radius: 1100 }, { id: 'dampfer', angle: 260, radius: 1000 }, { id: 'wachboot', angle: 320, radius: 1150 }],
      steps: [] },
  };
  // --- Tutorial ---
  // Jedes Kapitel ist eine Übung mit chapter: true. Texte: drill_<id>, drill_<id>_<Schritt> und drill_<id>_done (was man danach kann).
  // Bei Schritten ohne done steht das Spiel still, damit man in Ruhe lesen kann. Jeder andere Schritt braucht show: Die Mannschaft macht
  // ihn vor, wenn man nicht weiterkommt. show ändert den Spielzustand und liefert, was die Oberfläche einstellen soll:
  // view, zoom, bearing (Blick), hydro (Rad am Horchgerät), tool (Werkzeug am Kartentisch), rate (Zeitraffer).
  const TANKER = { id: 'tanker', angle: 60, radius: 800 }, PATROL = { id: 'wachboot', angle: 180, radius: 700 };
  const DOOR = (id) => `#doors [data-value=${id}]`, TOOL = (id) => `#tools button[data-value=${id}]`, DEEP = (n) => `#depth button:nth-child(${n})`;
  const tanker = (s) => s.ships.find((x) => x.id === 'tanker'), toTanker = (s) => root.SIM.bearing(s.boat, tanker(s));
  const visit = (view) => ({ view, done: (s) => s.drill.view === view, show: () => ({ view }) });
  const throttle = (n) => ({ view: 'engine', order: true, done: (s) => s.boat.throttle === n, show: (s) => { s.boat.throttle = n; return { view: 'engine' }; } });
  const dive = (i, done) => ({ mark: DEEP(i + 1), done, show: (s) => { s.boat.depthOrder = i; return { rate: 5 }; } });
  const steer = (a) => ({ mark: '#dial', done: (s) => turned(s.boat.targetHeading, a) <= 25 && turned(s.boat.heading, a) <= 30, show: (s) => { s.boat.targetHeading = a; if (s.boat.throttle === 1) s.boat.throttle = 3; return { rate: 5 }; } });
  // Wer beim Üben weggefahren ist, wird für das Vormachen zurückgeholt
  const ready = (s) => { if (Math.hypot(s.boat.x - CENTRE.x, s.boat.y - CENTRE.y) > 300) Object.assign(s.boat, CENTRE); if (s.boat.depth > 13) s.boat.depth = 12; s.boat.depthOrder = 1; };
  const look = (s, bearing) => { ready(s); return { view: 'look', zoom: 4, bearing: bearing ?? toTanker(s) }; };
  function shot(s) {
    const { SIM } = root;
    ready(s); s.recorded.tanker = 1; s.reload = 0;
    SIM.setRange(s, SIM.noteRange(s, 'tanker', SIM.dist(s.boat, tanker(s))).r);
    const lead = SIM.aimBearing(s, tanker(s));
    SIM.fire(s, lead);
    return look(s, lead);
  }
  const hand = (act, kind) => ({ view: 'torpedo', show: (s) => { root.SIM.work(s, 0, act, kind); return { view: 'torpedo', rate: act === 'flood' ? 5 : 1 }; } });
  const CHAPTERS = {
    tut_boat: { view: 'control', help: 'screen', start: {}, ships: [], steps: [
      {}, {}, {},
      { mark: '#battery' }, { mark: '#alert' }, { mark: '#time' }, { mark: '#help' },
      visit('engine'), throttle(3), { view: 'engine' }, visit('control'),
      { mark: '#dial' }, steer(90), { view: 'control', mark: '#readout' },
    ] },
    tut_chart: { view: 'control', help: 'sea', zoom: 1, start: { heading: 90, targetHeading: 0 }, ships: [], buoys: [MARK], steps: [
      visit('sea'), { view: 'sea' }, { view: 'sea', mark: TOOL('out') },
      { view: 'sea', mark: TOOL('angle'), done: (s) => s.drill.tool === 'angle', show: () => ({ view: 'sea', tool: 'angle' }) },
      { view: 'sea', done: (s) => aims(s, MARK), show: (s) => { s.boat.targetHeading = root.SIM.bearing(s.boat, MARK); return { view: 'sea' }; } },
      throttle(3),
      { mark: '#time', done: (s) => near(s, MARK, 160), show: (s) => { s.boat.targetHeading = root.SIM.bearing(s.boat, MARK); s.boat.throttle = 3; return { rate: 20 }; } },
      visit('sea'), { view: 'sea' }, { view: 'sea' },
    ] },
    tut_dive: { view: 'control', help: 'depth', start: { throttle: 3 }, ships: [], steps: [
      { mark: '#depth' }, dive(1, (s) => s.boat.depth >= 11.5 && s.boat.depth <= 13), {}, { mark: '#battery' },
      dive(2, (s) => s.boat.depth >= 40), { mark: '#battery' }, throttle(2), dive(0, (s) => s.boat.depth < 0.5), {},
    ] },
    tut_listen: { view: 'control', help: 'radio', start: { depth: 12, depthOrder: 1, throttle: 1 }, ships: [{ id: 'tanker', angle: 70, radius: 1100 }], steps: [
      {}, visit('radio'), { view: 'radio' },
      { view: 'radio', done: (s) => root.SIM.listening(s) && turned(s.drill.hydro, toTanker(s)) <= 3, show: (s) => { ready(s); s.boat.throttle = 1; s.boat.speed = 0; return { view: 'radio', hydro: toTanker(s) }; } },
      { view: 'radio', mark: TOOL('note'), done: (s) => s.heard.length > 0, show: (s) => { ready(s); s.boat.throttle = 1; s.boat.speed = 0; root.SIM.noteBearing(s, toTanker(s)); return { view: 'radio', hydro: toTanker(s) }; } },
      { view: 'radio' }, { view: 'radio' }, { view: 'radio' }, visit('sea'), { view: 'sea', mark: '#readout' }, visit('control'), { view: 'control', mark: DOOR('radio') },
    ] },
    tut_shoot: { view: 'control', help: 'shoot', torpedoes: true, serve: true, start: { depth: 12, depthOrder: 1 }, ships: [TANKER], steps: [
      { view: 'look', done: (s) => s.drill.view === 'look' && s.boat.depth <= 13, show: (s) => { ready(s); return { view: 'look' }; } },
      { view: 'look', done: (s) => s.drill.view === 'look' && turned(s.drill.bearing, s.drill.from ??= s.drill.bearing) >= 20, show: (s) => { ready(s); return { view: 'look', bearing: s.drill.bearing + 30 }; } },
      { view: 'look', mark: TOOL('closer'), done: (s) => s.drill.view === 'look' && s.drill.zoom > 1, show: (s) => { ready(s); return { view: 'look', zoom: 4 }; } },
      // Die Mannschaft hat das Schiff gehört, darum kennt das Periskop beim Öffnen die Richtung
      { view: 'look', enter: (s) => s.heard.push({ a: Math.round(toTanker(s)), t: s.time, x: s.boat.x, y: s.boat.y, fast: false }), done: (s) => !!s.contacts.tanker?.seen, show: (s) => look(s) },
      { view: 'look', done: (s) => s.recorded.tanker >= 1, show: (s) => look(s) },
      { view: 'look', drum: true, done: (s) => measured(s), show: (s) => { const q = look(s); root.SIM.setRange(s, root.SIM.noteRange(s, 'tanker', root.SIM.dist(s.boat, tanker(s))).r); return q; } },
      { view: 'look' }, { view: 'look' },
      { view: 'look', mark: TOOL('fire'), done: (s) => s.fired > 0, show: shot },
      { view: 'look', mark: TOOL('fire'), done: (s) => s.sunk > 0, show: shot },
      { view: 'look', mark: '#tools .tubes' },
    ] },
    tut_load: { view: 'control', help: 'torpedo', start: { depth: 12, depthOrder: 1 }, ships: [], steps: [
      { ...visit('torpedo'), unload: true },
      { ...hand('open'), low: true, done: (s) => s.bay.tubes[0].step >= 1 },
      { ...hand('load', 'fast'), low: true, done: (s) => s.bay.tubes[0].step >= 2 },
      { ...hand('shut'), done: (s) => s.bay.tubes[0].step >= 3 },
      { ...hand('flood'), done: (s) => s.bay.tubes[0].fill >= 1 },
      { view: 'torpedo' }, { view: 'torpedo' }, { view: 'torpedo' },
    ] },
    tut_evade: { view: 'control', help: 'escape', start: { depth: 12, depthOrder: 1, throttle: 3, heading: 90, targetHeading: 90 }, suspicion: 0.7, ships: [PATROL], steps: [
      { mark: '#alert' }, dive(2, (s) => s.boat.depth >= 40), throttle(2), steer(0),
      { mark: '#alert', done: (s) => s.suspicion <= 0, show: (s) => { s.boat.depthOrder = 2; s.boat.throttle = 2; s.boat.targetHeading = 0; return { rate: 20 }; } },
      {}, {}, { ...dive(0, (s) => s.boat.depth < 0.5), remove: ['wachboot'] },
    ] },
    tut_mission: { view: 'control', help: 'start', start: {}, ships: [], steps: [
      { view: 'control', mark: DOOR('radio') }, { view: 'control', mark: DOOR('sea') }, { view: 'control', mark: DOOR('radio') }, { view: 'control', mark: DOOR('look') },
      { mark: DEEP(3) }, { view: 'control' }, { view: 'control', mark: DOOR('torpedo') }, { mark: '#help' },
    ] },
  };
  for (const [id, d] of Object.entries(CHAPTERS)) DRILLS[id] = { zoom: 1, safe: true, chapter: true, ...d };
  // Einheitliche Form für alle Schritte
  for (const d of Object.values(DRILLS)) d.steps = d.steps.map((x) => (typeof x === 'function' ? { done: x } : x));

  // Position auf der Kreisbahn, im Uhrzeigersinn mit normaler Fahrt
  function orbit(entry, time, speed) {
    const a = entry.angle * Math.PI / 180 + (time * speed) / entry.radius;
    return { x: CENTRE.x + Math.sin(a) * entry.radius, y: CENTRE.y - Math.cos(a) * entry.radius, heading: ((a * 180 / Math.PI + 90) % 360 + 360) % 360 };
  }
  root.DRILLS = { DRILLS, CENTRE, orbit };
  if (typeof module !== 'undefined') module.exports = root.DRILLS;
})(globalThis);
