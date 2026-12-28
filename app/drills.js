// Übungen für den Übungsplatz. Reihenfolge = Reihenfolge im Menü.
// Neue Übung: Eintrag hier, Texte drill_<id> und drill_<id>_<Schritt> in i18n.js. Mehr ist nicht nötig.
// start: Abweichungen vom normalen Startzustand, ships: Kreisbahnen um die Mitte (angle in Grad),
// steps: Bedingungen, die nacheinander erfüllt werden. Statt einer Funktion geht auch ein Objekt:
//   done: Bedingung (fehlt sie, geht es mit dem Knopf „Weiter“ voran), mark: hervorgehobenes Element,
//   view: Ansicht, in der er stattfindet. Ist eine andere offen, wird der Weg dorthin hervorgehoben,
//   order: Der Maschinentelegraf im Maschinenraum blinkt, nur dort wird die Fahrt eingestellt,
//   damage, machine: neue Werte für Schäden und Maschinenraum, unload: Rohr 1 ist leer,
//   spawn: Schiffe, die mit diesem Schritt erscheinen, remove: Schiffe, die verschwinden, suspicion: neuer Wert
// safe: Man kann nicht gestellt werden,
// torpedoes: Schießen erlaubt, der Vorrat geht nie aus. serve: Sind alle Rohre leer, lädt ausnahmsweise die Besatzung,
// respawn: versenkte Schiffe tauchen wieder auf.
(function (root) {
  const CENTRE = { x: 2600, y: 4100 };
  const near = (s, p, r = 90) => Math.hypot(s.boat.x - p.x, s.boat.y - p.y) < r;
  const aims = (s, p) => turned(s.boat.targetHeading, Math.atan2(p.x - s.boat.x, s.boat.y - p.y) * 180 / Math.PI) <= 6;
  const BUOYS = [{ x: 2600, y: 3750, step: 1 }, { x: 2950, y: 3500, step: 2 }, { x: 3250, y: 3900, step: 3 }];
  const MARK = { x: 3200, y: 3900, step: 6 };
  // Tanker gemessen, höchstens ein Viertel daneben
  const measured = (s) => { const q = s.ranged.tanker, ship = s.ships.find((x) => x.id === 'tanker'); return !!q && !!ship && Math.abs(q.r / Math.hypot(ship.x - s.boat.x, ship.y - s.boat.y) - 1) < 0.25; };
  const adjusted = (s) => Math.abs(s.setRange - s.ranged.tanker.r) <= 100;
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
      (s) => s.recorded.tanker >= 1, (s) => measured(s), (s) => adjusted(s), (s) => s.fired > 0, (s) => s.sunk > 0,
    ] },
    range: { view: 'look', torpedoes: true, zoom: 1, start: { depth: 12, depthOrder: 1 }, ships: [{ id: 'tanker', angle: 40, radius: 1200 }], steps: [
      { view: 'look', done: (s) => !!s.contacts.tanker?.seen },
      { view: 'look', mark: '#tools button[data-value=measure]', done: (s) => measured(s) },
      { view: 'sea', mark: '#tools button[data-value=pencil]', done: (s) => s.table?.lines.some((l) => turned(l.a, s.ranged.tanker.a) <= 5) },
      { view: 'sea', mark: '#tools button[data-value=span]', done: (s) => s.table?.crosses.some((q) => q.t !== undefined && plotted(s, q)) },
      { view: 'look', done: (s) => adjusted(s) },
    ] },
    load: { view: 'torpedo', start: { depth: 12, depthOrder: 1 }, ships: [], steps: [
      { view: 'torpedo', unload: true, done: (s) => s.bay.tubes[0].step >= 1 },
      { view: 'torpedo', done: (s) => s.bay.tubes[0].step >= 2 },
      { view: 'torpedo', done: (s) => s.bay.tubes[0].step >= 3 },
      { view: 'torpedo', done: (s) => s.bay.tubes[0].fill >= 1 },
      { view: 'torpedo', damage: { tubes: 0.25 }, done: (s) => !s.damage.tubes },
    ] },
    evade: { view: 'sea', zoom: 2, start: { depth: 12, depthOrder: 1, throttle: 3 }, suspicion: 0.65,
      ships: [{ id: 'wachboot', angle: 90, radius: 600 }],
      steps: [(s) => s.boat.depth >= 40, (s) => s.suspicion <= 0] },
    free: { view: 'control', safe: true, respawn: true, torpedoes: true, start: { depth: 12, depthOrder: 1 },
      ships: [{ id: 'frachter', angle: 20, radius: 900 }, { id: 'tanker', angle: 140, radius: 1100 }, { id: 'dampfer', angle: 260, radius: 1000 }, { id: 'wachboot', angle: 320, radius: 1150 }],
      steps: [] },
  };
  // Das Tutorial führt einmal durch alles, was man für einen Einsatz braucht
  DRILLS.tutorial = { view: 'control', zoom: 1, safe: true, torpedoes: true, serve: true, start: {}, buoys: [MARK],
    ships: [{ id: 'tanker', angle: 20, radius: 1000, later: true }, { id: 'wachboot', angle: 200, radius: 700, later: true }],
    steps: [
      {},
      { mark: '#battery' },
      { mark: '#alert' },
      { view: 'engine', order: true, done: (s) => s.boat.throttle === 3 && s.boat.speed > 1.5 },
      { mark: '#dial', done: (s) => turned(s.boat.targetHeading, 90) <= 20 && turned(s.boat.heading, 90) <= 25 },
      { view: 'sea', done: (s) => s.drill.view === 'sea' },
      { view: 'sea', mark: '#tools button[data-value=angle]', done: (s) => near(s, MARK, 160) || aims(s, MARK) },
      { mark: '#time', done: (s) => near(s, MARK, 160) },
      { mark: '#depth button:nth-child(2)', done: (s) => s.boat.depth >= 11.5 && s.boat.depth <= 13 },
      { view: 'engine', order: true, done: (s) => s.boat.throttle === 2 && s.boat.speed < 2 },
      { view: 'radio', spawn: ['tanker'], done: (s) => s.drill.view === 'radio' },
      { view: 'radio', mark: '#tools button[data-value=note]', done: (s) => s.heard.length > 0 },
      { view: 'control', done: (s) => s.drill.view === 'control' },
      { mark: '#readout' },
      { view: 'look', mark: '#depth button:nth-child(2)', done: (s) => s.drill.view === 'look' && s.boat.depth <= 13 },
      { view: 'look', mark: '#tools button[data-value=zoom]', done: (s) => s.drill.zoom > 1 },
      { view: 'look', mark: '#tools button[data-value=target]', done: (s) => s.recorded.tanker >= 1 },
      { view: 'look', mark: '#tools button[data-value=measure]', done: (s) => measured(s) },
      { view: 'look', done: (s) => adjusted(s) },
      { view: 'look', mark: '#tools button[data-value=fire]', done: (s) => s.fired > 0 },
      { view: 'look', mark: '#tools button[data-value=fire]', done: (s) => s.sunk > 0 },
      { mark: '#depth button:nth-child(3)', spawn: ['wachboot'], suspicion: 0.7, done: (s) => s.boat.depth >= 40 },
      { mark: '#dial', done: (s) => s.suspicion <= 0 },
      { mark: '#depth button:nth-child(1)', remove: ['wachboot'], done: (s) => s.boat.depth < 0.5 },
      {},
    ] };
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
