// Eingabe, Anzeige und Spielschleife
(function () {
  const found = {};
  const $ = (id) => (found[id] ||= document.getElementById(id));
  // Schreibt nur, was sich geändert hat: Sonst rechnet der Browser Aussehen und Anordnung in jedem Bild neu
  const styled = new WeakMap();
  function style(el, name, value) {
    let q = styled.get(el); if (!q) styled.set(el, q = {});
    if (q[name] !== value) el.style[name] = q[name] = value;
  }
  function flag(el, name, on) { if (el[name] !== !!on) el[name] = !!on; }
  function attr(el, name, value) { if (el.getAttribute(name) !== value) el.setAttribute(name, value); }
  const view = $('view'), g = view.getContext('2d'), dialG = $('dial').getContext('2d');
  const SAVE = 'nebelsund-spielstand-1', LOG = 'nebelsund-logbuch-1', LANG = 'nebelsund-sprache', DONE = 'nebelsund-uebungen', BOAT = 'nebelsund-boot', PATH = 'nebelsund-karriere', LEVEL = 'nebelsund-stufe', TEXT = 'nebelsund-schrift';
  const { T } = I18N;
  const deg = (a) => String(Math.round(SIM.norm(a)) % 360).padStart(3, '0') + '°';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let game = SIM.newGame(), running = false, station = 'control', rate = 1, scale = 1, W = 360, H = 360, clock = 0;
  let messageUntil = 0;
  const fast = () => game.arcade?.style === 'fast'; // schnelle Arcade-Runde: nur Karte und Periskop

  // Speichern ist nur Komfort: Ohne Speicher läuft das Spiel trotzdem.
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kein Speicher */ } }
  function readLog() {
    try { return { trips: 0, wins: 0, best: 0, sunk: 0, ...JSON.parse(localStorage.getItem(LOG)) }; } catch { return { trips: 0, wins: 0, best: 0, sunk: 0 }; }
  }
  function readCareer() { try { return CAREER.read(JSON.parse(localStorage.getItem(PATH))); } catch { return CAREER.fresh(); } }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE));
      if (!SIM.usable(s)) return null;
      const trip = SIM.upgrade(s);
      SIM.step(JSON.parse(JSON.stringify(trip)), 0.25, null); // Probelauf an einer Kopie: Ein Stand mit Lücken fällt hier auf statt mitten im Spiel
      return trip;
    } catch { return null; }
  }
  function save() {
    if (game.drill || game.arcade) return; // Übungen und Arcade lassen die gespeicherte Fahrt unberührt
    if (game.status === 'playing' && game.time > 0) return write(SAVE, game);
    try { localStorage.removeItem(SAVE); } catch { /* kein Speicher */ }
  }
  function say(text) { $('message').textContent = text; messageUntil = performance.now() + (game.drill ? 1800 : 5000); }

  // --- Knöpfe ---
  function buttons(host, items, act) {
    host.replaceChildren(...items.map(([label, value, aria]) => {
      const el = document.createElement('button');
      el.type = 'button'; el.textContent = label; el.dataset.value = value;
      if (aria) el.setAttribute('aria-label', aria);
      el.addEventListener('click', () => { act(value); refresh(); });
      return el;
    }));
  }
  const press = (host, value) => { for (const el of host.children) attr(el, 'aria-pressed', String(el.dataset.value === String(value))); };

  buttons($('time'), [['1×', 1], ['5×', 5], ['20×', 20]], (v) => { rate = v; });

  // --- Sprache ---
  // Setzt alle festen Texte neu. Wechselnde Texte holen sich refresh(), tools() und die Menüs selbst.
  function setLanguage(lang) {
    I18N.lang = lang;
    document.documentElement.lang = lang;
    for (const el of document.querySelectorAll('[data-text]')) el.textContent = T(el.dataset.text);
    for (const el of document.querySelectorAll('[data-aria]')) el.setAttribute('aria-label', T(el.dataset.aria));
    buttons($('doors'), STATIONS.LIST.map((q) => [T(q.name(game)), q.id]), open);
    ordersFor = null;
    press($('language'), lang);
    $('sound').textContent = soundText();
    messageUntil = 0;
    tools();
  }
  // Unten: Tiefe für U-Boote, Wasserbomben für Überwasserschiffe
  let ordersFor = null;
  const onSurface = () => CRAFT.of(game.boat.type).surface;
  function depthOrders() {
    if (ordersFor === onSurface()) return;
    ordersFor = onSurface();
    if (ordersFor) buttons($('depth'), [[T('bomb'), 'bomb']], ARCADE.bomb);
    else buttons($('depth'), SIM.DEPTHS.map((_, i) => [T('depth' + i), i]), (v) => { game.boat.depthOrder = v; });
    $('depth').setAttribute('aria-label', T(ordersFor ? 'bombs' : 'ariaDepth'));
    set('batteryName', T(ordersFor ? 'hull' : 'battery'));
  }
  const soundText = () => T(SOUND.on ? 'soundOn' : 'soundOff');
  $('sound').addEventListener('click', () => { SOUND.toggle(); $('sound').textContent = soundText(); });
  buttons($('language'), I18N.LANGUAGES.map(([id, label]) => [label, id]), (id) => { write(LANG, id); setLanguage(id); showMenu(); });
  for (const el of $('language').children) el.lang = el.dataset.value;
  function savedBig() { try { return JSON.parse(localStorage.getItem(TEXT)) === true; } catch { return false; } }
  function savedLanguage() { try { return JSON.parse(localStorage.getItem(LANG)); } catch { return null; } }

  function open(name) {
    if (name === 'look' && station !== 'look') VIEWS.scope.bearing = nearestContact() ?? game.boat.heading;
    station = name; $('game').dataset.station = name;
    if (atRadio()) messageUntil = 0; // „Nimm ihn im Funkraum auf“ hat sich damit erledigt
    if (name === 'sea') TABLE.icons();
    $('overview').hidden = station === 'control'; $('doors').hidden = station !== 'control';
    resize(); tools();
  }
  $('overview').addEventListener('click', () => { open(!fast() ? 'control' : station === 'sea' ? 'look' : 'sea'); refresh(); });
  // Räume im Boot und ihre Schilder, für jedes Bild neu, weil das Boot steigt, sinkt und schaukelt
  const rooms = () => STATIONS.doors(VIEWS.planOf(game.boat.type), VIEWS.berth.x, VIEWS.berth.y);
  function drawDoors() {
    const plan = VIEWS.planOf(game.boat.type), list = rooms(), calm = VIEWS.berth.calm + plan.cy, host = $('doors'), sizes = {};
    const px = (el, dx = 0, dy = 0) => ({ x: (el.offsetLeft + dx) / scale, y: (el.offsetTop + dy) / scale, w: el.offsetWidth / scale, h: el.offsetHeight / scale });
    for (const el of host.children) { flag(el, 'hidden', !list.some((d) => d.id === el.dataset.value)); sizes[el.dataset.value] = { w: Math.ceil(el.offsetWidth / scale), h: Math.ceil(el.offsetHeight / scale) }; }
    const taken = [$('readout'), $('help'), $('pause'), ...[...$('bottom').children].map((el) => [el, $('bottom')]), ...[...$('tools').children].map((el) => [el, $('tools')])]
      .map((q) => (Array.isArray(q) ? px(q[0], q[1].offsetLeft, q[1].offsetTop) : px(q))).filter((q) => q.w);
    const signs = STATIONS.arrange(list.map((d) => ({ ...d, y: d.y - VIEWS.berth.y + VIEWS.berth.calm })), sizes, { left: 4, right: W - 4, top: 4, bottom: H - 4 }, taken, calm + (plan.surface ? plan.deck : -plan.r), calm + (plan.surface ? plan.keel : plan.r));
    VIEWS.doors(g, list, signs);
    for (const el of host.children) { const i = list.findIndex((d) => d.id === el.dataset.value); if (i >= 0) { style(el, 'left', signs[i].x * scale + 'px'); style(el, 'top', signs[i].y * scale + 'px'); } }
  }
  // Beim Öffnen gleich zum nächsten lohnenden Schiff schauen
  function nearestContact() {
    // Allein zählt nur, was in Sicht ist, oder die letzte selbst notierte Horchpeilung, in der Arcade-Runde auch ein frisches Sonar-Echo.
    const known = game.ships.filter((x) => { const c = game.contacts[x.id]; return c && x.sunkAt === undefined && (c.seen || (c.echo && game.time - c.time < ARENA.RULES.sonar.fresh)); });
    if (SIM.hidden(game) && known.length) return SIM.bearing(game.boat, nextTarget(known));
    const done = (x) => Number(SIM.isEscort(x.id) || ((!SIM.canShoot(game) || scouting()) && game.recorded[x.id] >= 1));
    known.sort((a, b) => done(a) - done(b) || SIM.dist(a, game.boat) - SIM.dist(b, game.boat));
    const heard = game.heard?.at(-1);
    return known.length ? SIM.bearing(game.boat, known[0]) : heard && game.time - heard.t < 300 ? heard.a : null;
  }
  // Im Einsatz: erst, was der Spieler für das gesuchte Schiff hält, dann Unbestimmtes, dann der Rest. Nochmal Tippen geht zum nächsten
  function nextTarget(known) {
    const hunted = game.plan.goals.filter((q) => q.type === 'sink' && !SIM.met(game, q)).flatMap((q) => q.ids || []);
    const order = (x) => { const as = SIM.knownAs(game, x.id); return !as ? 1 : hunted.includes(as) ? 0 : 2; };
    const list = [...known].sort((a, b) => order(a) - order(b) || SIM.dist(a, game.boat) - SIM.dist(b, game.boat));
    const now = station === 'look' ? list.findIndex((x) => Math.abs(SIM.angleDiff(SIM.bearing(game.boat, x), VIEWS.scope.bearing)) < 1.5) : -1;
    return list[(now + 1) % list.length];
  }
  const scouting = () => !!game.plan?.goals.some((q) => q.type === 'scan' && !SIM.met(game, q));
  let planeAim = false; // das nächste Tippen auf die Karte schickt das Flugzeug los
  let toolsFor = '';
  // Ändert sich davon etwas, bekommt die Ansicht neue Knöpfe
  const toolState = () => (game.damage ? SIM.SYSTEMS.filter((k) => game.damage[k] > 0).join() : '') + (station === 'look' ? '/' + VIEWS.scope.zoom + (SIM.isSurfaced(game) ? '/bridge' : '') : '') + (station === 'look' && game.bay && SIM.canShoot(game) ? '/tubes' : '');
  function tools() {
    const { map, scope } = VIEWS;
    const sets = {
      control: [],
      sea: fast() ? [['+', 'in', T('zoomIn')], ['−', 'out', T('zoomOut')], [T('boat'), 'boat']]
        : [...['angle', 'span', 'pencil', 'eraser'].map((k) => [T('tool_' + k), k, T('tool_' + k + '_aria')]), [T('tool_out'), 'out', T('zoomOut')], [T('tool_in'), 'in', T('zoomIn')], [T('boat'), 'boat', T('tool_boat_aria')], ...(SIM.hidden(game) ? [[T('tool_book'), 'book', T('bookTitle')]] : [])],
      radio: [['−1°', 'less', T('hydroLess')], [T('noteTake'), 'note'], ['+1°', 'more', T('hydroMore')]],
      torpedo: [[T('bayFast'), 'load_fast', T('bayLoadFast')], [T('bayQuiet'), 'load_quiet', T('bayLoadQuiet')], [T('bayTakeOut'), 'takeOut', T('bayTakeOutHint')]].filter((q) => !game.arcade || q[1] !== 'load_quiet'),
      engine: [['−5%', 'slower', T('engLess')], [T('engRelax'), 'relax', T('engRelaxHint')], ['+5%', 'faster', T('engMore')]],
      look: fast() ? [[T('fire'), 'fire']] : [...(!SIM.isSurfaced(game) ? [['−', 'wider', T('zoomOut')], [scope.zoom + '×', 'zoom', T(scope.zoom > 1 ? 'zoomOff' : 'zoomOn', { n: scope.zoom })], ['+', 'closer', T('zoomIn')]] : scope.zoom > 1 ? [[T('glassesDown'), 'lower', T('glassesDownHint')]] : [])].concat(!game.drill || SIM.drillOf(game).torpedoes ? [[T('fire'), 'fire']] : []),
    };
    if (!fast() && !game.drill) {
      sets.control = [...SIM.SYSTEMS.filter((k) => game.damage[k] > 0).map((k) => [T('sys_' + k), 'fix_' + k, T('repairHint', { name: T('sys_' + k) })]), ...(onSurface() ? [] : [[T('decoy'), 'decoy']])];
    }
    if (game.arcade && !fast()) {
      sets.control.push([T('sonar'), 'sonar'], ...(CRAFT.of(game.boat.type).plane ? [[T('plane'), 'plane']] : []));
      sets.look.push([T('sonar'), 'sonar']);
    }
    // Rohrwahl gleich über „Feuer“
    if (game.bay && SIM.canShoot(game)) sets.look = sets.look.flatMap((q) => (q[1] === 'fire' ? [...game.bay.tubes.map((_, i) => [String(i + 1), 'tube' + i]), q] : [q]));
    toolsFor = toolState();
    if (station !== 'sea') planeAim = false;
    buttons($('tools'), sets[station], (v) => {
      if (v === 'less' || v === 'more') return RADIO.turn(v === 'less' ? -1 : 1);
      if (v === 'slower' || v === 'faster') { ENGINE.nudge(game, 'trim', v === 'slower' ? -1 : 1); return roomSays(null); }
      if (v.startsWith('load_')) return roomSays(TUBES.load(game, v.slice(5)));
      if (v === 'takeOut') return roomSays(TUBES.empty(game));
      if (/^tube\d$/.test(v)) { game.bay.pick = Number(v[4]); if (game.arcade) ARCADE.load(game.bay.pick, 'pick'); return; }
      if (v === 'relax') return say(T(ENGINE.relax(game) ? 'engRelaxed' : 'engDeep'));
      if (v === 'note') { const n = SIM.noteBearing(game, RADIO.hand.a); if (n) SOUND.play('lock'); return say(n ? T('noteDone', { a: deg(n.a) }) : T(SIM.listening(game) ? 'noteFail' : RADIO.status(game))); }
      if (v === 'sonar') return ARCADE.sonar();
      if (v === 'plane') { open('sea'); planeAim = true; return say(T('planeAim')); } // das Ziel tippt man auf dem Kartentisch an
      if (v === 'decoy') { if (game.arcade) return ARCADE.decoy(); if (SIM.dropDecoy(game)) { SOUND.news('evDecoy'); say(T('evDecoy')); } return; }
      if (v.startsWith('fix_')) { game.repair = v.slice(4); return; }
      if (['angle', 'span', 'pencil', 'eraser'].includes(v)) { const hint = TABLE.take(game, v, W, deskHeight()); if (hint) say(T(hint)); return; }
      if (v === 'book') return BOOK.open();
      if (v === 'in') map.zoom = Math.min(2, map.zoom + 1);
      if (v === 'out') { map.zoom = Math.max(0, map.zoom - 1); if (!map.zoom && !fast()) map.follow = true; }
      if (v === 'boat') map.follow = true;
      if (v === 'zoom') return setZoom(scope.zoom > 1 ? 1 : lastZoom);
      if (v === 'lower') return setZoom(1);
      if (v === 'closer' || v === 'wider') return setZoom(OPTICS.closer(scope.zoom, v === 'closer' ? 1 : -1, SIM.isSurfaced(game)));
      if (v === 'fire') return shoot();
      tools();
    });
    const inRow = (name, list) => { if (!list.length) return; const row = Object.assign(document.createElement('div'), { className: name }); list[0].before(row); row.append(...list); };
    inRow('tubes', $('tools').querySelectorAll('[data-value^=tube]'));
    const lens = $('tools').querySelectorAll('[data-value=wider], [data-value=zoom], [data-value=closer]');
    inRow('lens', lens);
    for (const el of lens) if (el.dataset.value !== 'zoom') el.disabled = OPTICS.closer(scope.zoom, el.dataset.value === 'closer' ? 1 : -1, SIM.isSurfaced(game)) === scope.zoom;
  }
  // Der mittlere Knopf wechselt zwischen dem Blick ohne Vergrößerung und der zuletzt benutzten Stufe
  let lastZoom = 4;
  function setZoom(zoom) {
    const to = OPTICS.fit(zoom, SIM.isSurfaced(game));
    if (to > 1) lastZoom = to;
    if (to === VIEWS.scope.zoom) return false;
    VIEWS.scope.zoom = to; tools(); return true;
  }

  // Unsichtbarer Knopf über Fernglas und Drehrad, für Vorlesehilfen, Tabulatortaste und die Marke im Tutorial. Finger und Maus gehen hindurch zum Bild.
  // Am Rad stellt er reihum die nächste Vergrößerung ein.
  $('glasses').addEventListener('click', () => { const { zoom } = VIEWS.scope, list = OPTICS.zooms(true); setZoom(zoom > 1 ? list[list.indexOf(zoom) + 1] || list[1] : lastZoom); refresh(); });
  function placeGlasses() {
    const el = $('glasses'), { zoom, bearing } = VIEWS.scope; flag(el, 'hidden', station !== 'look' || !BRIDGE.ready(game)); if (el.hidden) return;
    const q = zoom > 1 ? BRIDGE.wheelAt(W, H) : BRIDGE.takeAt(W, H, game, bearing), name = T(zoom > 1 ? 'glassesZoom' : 'glassesTake', { n: zoom });
    for (const [side, v] of [['left', q.x], ['top', q.y], ['width', q.w], ['height', q.h]]) style(el, side, v * scale + 'px');
    attr(el, 'aria-label', name);
  }

  // Kurs auf eine Peilung, gesetzt von Brücke oder Periskop aus. In der schnellen Arcade-Runde fährt das Boot immer mit voller Kraft.
  function courseTo(brg) {
    if (SIM.canLook(game) && !game.arcade?.down) setCourse(brg);
  }
  function setCourse(brg) {
    const b = game.boat, a = SIM.norm(brg), ahead = { x: b.x + Math.sin(a / 57.2958) * 1200, y: b.y - Math.cos(a / 57.2958) * 1200 };
    if (fast()) b.throttle = 4;
    steer(a);
    if (b.throttle === 1) return say(T('courseStopped', { a: deg(a) })); // Fahrt gibt es nur im Maschinenraum
    say(T(SIM.pathClear(b, ahead) ? 'courseTo' : 'courseLand', { a: deg(a) }));
  }

  // Kartentisch: Der am Lineal gemessene Winkel wird zum Kurs, auf ganze Grad wie am Kompass
  $('takeCourse').addEventListener('click', () => { if (running && measuring()) setCourse(Math.round(TABLE.reading().value)); });

  // Entfernung messen: Der Spieler dreht die Trommel, bis die obere Linie auf der Mastspitze liegt. Beim Loslassen steht die Entfernung
  // auf dem Zettel am Kartentisch. Ob sie stimmt, sagt ihm niemand. id: das Schiff, an dem die Linien lagen
  let reported = 0;
  function takeRange(id) {
    const q = id && SIM.measure(game, id), far = game.setRange > SIM.TORPEDO.range;
    const key = !q ? 'rangeOnly' : !SIM.canShoot(game) || CRAFT.of(game.boat.type).weapon === 'gun' ? 'rangeNoted' : far ? 'rangeFar' : 'rangeTaken';
    if (q) SOUND.play('lock');
    say(T(key, { ship: q ? SHIPBOOK.nameOf(game, q.id, true) : '', r: I18N.number(game.setRange) })); reported = performance.now() + 500;
    refresh();
  }
  // Dorthin zeigt das Fadenkreuz gerade, mitsamt dem Schwanken im Seegang
  const aimed = () => VIEWS.bearingAt(W / 2, W);
  function shoot() { if (station === 'look') game.arcade ? ARCADE.fire(aimed()) : SIM.fire(game, aimed()); }

  // --- Wischen und Tippen in der Ansicht ---
  let drag = null;
  // Kartentisch: Unten liegt die Werkzeugablage, die Karte bekommt den Rest
  const TRAY = 62, atRadio = () => station === 'radio', atEngine = () => station === 'engine', atTubes = () => station === 'torpedo', atTable = () => station === 'sea' && !fast(), deskHeight = () => (atTable() || atRadio() || desk() ? Math.max(1, H - Math.round(TRAY / scale)) : H);
  // Räume zum Anfassen mit derselben Schnittstelle: down, move, up, tap, heard, report
  const desk = () => (atEngine() ? ENGINE : atTubes() ? TUBES : null);
  // Jede Raste an Werkzeugen, Rädern und Hebeln ist kurz zu spüren, wo das Handy es kann
  let clicked = 0;
  function click(time) { if (time - clicked < 45) return; clicked = time; try { navigator.vibrate?.(10); } catch { /* nicht erlaubt */ } }
  const feel = (e) => { if (DETENT.felt()) click(e.timeStamp); };
  // Handgriffe in Maschinen- und Torpedoraum sind zu hören. key: Meldung dazu oder null
  function roomSays(key) {
    for (const name of (desk() || ENGINE).heard()) SOUND.play(name);
    if (key) { if (key.startsWith('ev')) SOUND.news(key); say(T(key)); }
    refresh();
  }
  const measuring = () => atTable() && TABLE.hand.tool === 'angle';
  const spot = (e) => { const box = SCREEN.box(view), p = SCREEN.at(e); return { x: (p.x - box.left) / scale, y: (p.y - box.top) / scale }; };
  // Zwei Finger auseinander oder zusammen: Zoomstufe an Periskop und Fernglas
  let pinch = null;
  const spread = () => Math.max(20, Math.hypot(pinch.a.x - pinch.b.x, pinch.a.y - pinch.b.y));
  function startPinch(e) {
    if (pinch || station !== 'look' || fast() || !SIM.canLook(game)) return;
    OPTICS.up(); BRIDGE.up(); drag.tool = false; // Der erste Finger kann auf der Trommel gelandet sein
    pinch = { a: { id: drag.id, x: drag.x, y: drag.y }, b: { id: e.pointerId, ...SCREEN.at(e) }, zoom: VIEWS.scope.zoom };
    pinch.from = spread(); drag.moved = 99; view.setPointerCapture(e.pointerId);
  }
  function movePinch(e) {
    const f = [pinch.a, pinch.b].find((q) => q.id === e.pointerId);
    if (!f) return;
    Object.assign(f, SCREEN.at(e));
    if (setZoom(OPTICS.pinch(VIEWS.scope.zoom, pinch.zoom * spread() / pinch.from, SIM.isSurfaced(game)))) { click(e.timeStamp); refresh(); }
  }
  // Hebt ein Finger ab, ist die Geste vorbei. Der andere dreht den Blick danach nicht weiter
  const endPinch = (e) => { if (!pinch || ![pinch.a.id, pinch.b.id].includes(e.pointerId)) return false; pinch = null; drag = null; return true; };
  view.addEventListener('wheel', (e) => {
    if (!running || !(station === 'sea' || (station === 'look' && !fast() && SIM.canLook(game)))) return;
    e.preventDefault();
    if (e.timeStamp - wheeled < 160 || !e.deltaY) return;
    wheeled = e.timeStamp;
    if (station === 'sea') return tool(e.deltaY < 0 ? 'in' : 'out');
    setZoom(OPTICS.closer(VIEWS.scope.zoom, e.deltaY < 0 ? 1 : -1, SIM.isSurfaced(game))); refresh();
  }, { passive: false });
  let wheeled = 0;
  view.addEventListener('pointerdown', (e) => { if (drag) return startPinch(e); DETENT.felt(); view.setPointerCapture(e.pointerId); drag = { id: e.pointerId, ...SCREEN.at(e), moved: 0, tool: atTable() ? TABLE.down(game, spot(e), W, deskHeight(), e.timeStamp) : atRadio() ? RADIO.down(game, spot(e), W, deskHeight()) : station === 'look' ? !fast() && (OPTICS.down(game, spot(e), H, aimed()) || BRIDGE.down(game, spot(e), W, H, VIEWS.scope.zoom)) : !!desk()?.down(game, spot(e), W, deskHeight()) }; });
  view.addEventListener('pointermove', (e) => {
    if (pinch) return movePinch(e);
    if (!drag || e.pointerId !== drag.id) return;
    const at = SCREEN.at(e), dx = at.x - drag.x, dy = at.y - drag.y;
    drag.moved += Math.hypot(dx, dy); drag.x = at.x; drag.y = at.y;
    if (station === 'look' && drag.tool) { OPTICS.move(game, spot(e)); if (BRIDGE.holds()) setZoom(BRIDGE.move(spot(e), VIEWS.scope.zoom)); feel(e); }
    if (station === 'look' && !OPTICS.holds() && !BRIDGE.holds()) VIEWS.scope.bearing = SIM.norm(VIEWS.scope.bearing - (dx / scale / VIEWS.focal(W)) * 57.3);
    if (atRadio() && drag.tool && drag.moved > 8) { RADIO.move(game, spot(e), W, deskHeight()); feel(e); }
    if (desk() && drag.tool && drag.moved > 8) { const key = desk().move(game, spot(e), W, deskHeight()); feel(e); return roomSays(key); }
    if (station === 'sea' && drag.moved > 8) {
      if (drag.tool) {
        const held = TABLE.caught(), hint = TABLE.move(game, spot(e), W, deskHeight(), e.timeStamp);
        if (hint) say(T(hint));
        if (TABLE.caught() && !held) SOUND.play('tick'); // An einem Punkt oder einer Linie ist das Einrasten auch zu hören
        feel(e);
        return;
      }
      const k = VIEWS.mapScale(W, deskHeight()) * scale;
      VIEWS.map.follow = false; VIEWS.map.x -= dx / k; VIEWS.map.y -= dy / k;
    }
  });
  view.addEventListener('pointerup', (e) => {
    if (endPinch(e)) return;
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved <= 8, ranging = station === 'look' && OPTICS.holds(), sighted = ranging && OPTICS.target(game, aimed())?.id; drag = null; TABLE.up(); RADIO.up(); ENGINE.up(); OPTICS.up(); BRIDGE.up();
    const put = TUBES.up(game, tap || !atTubes() ? null : spot(e), W, deskHeight());
    if (ranging) { if (tap) OPTICS.tap(game, spot(e), H); return takeRange(sighted); }
    if (!tap) return atTubes() ? roomSays(put) : undefined;
    if (station === 'look' && !fast()) { // Fernglas auf dem Turmrand oder Drehrad am Fernglas
      const hit = BRIDGE.tap(game, spot(e), W, H, VIEWS.scope.zoom, VIEWS.scope.bearing);
      if (hit !== null) { if (setZoom(hit === 'take' ? lastZoom : hit)) click(e.timeStamp); return refresh(); }
    }
    if (station === 'control') { const p = spot(e), id = STATIONS.hit(rooms(), p.x, p.y, 10 / scale); if (id) { open(id); refresh(); } return; }
    if (desk()) return roomSays(desk().tap(game, spot(e), W, deskHeight()));
    if (atRadio()) return RADIO.tap(game, spot(e), W, deskHeight());
    const at = spot(e);
    if (station === 'look') return courseTo(VIEWS.bearingAt(at.x, W));
    const p = VIEWS.unproject(at.x, at.y, W, deskHeight());
    if (planeAim) { planeAim = false; ARCADE.plane(p); return refresh(); }
    if (!fast()) { const hint = TABLE.tap(game, spot(e), W, deskHeight()); return hint && say(T(hint)); }
    if (game.zone) Object.assign(p, ARENA.inZone(p, game.zone, 60));
    p.x = SIM.clamp(p.x, 60, WORLD.size - 60); p.y = SIM.clamp(p.y, 60, WORLD.size - 60);
    if (SIM.depthAt(p.x, p.y) < 6) return say(T('noWater'));
    game.waypoint = p; game.boat.throttle = 4;
    say(SIM.pathClear(game.boat, p) ? T('courseSet') : T('courseBlocked'));
    tools(); refresh();
  });
  view.addEventListener('pointercancel', () => { pinch = null; drag = null; TABLE.up(); RADIO.up(); ENGINE.up(); TUBES.up(); OPTICS.up(); BRIDGE.up(); });

  function steer(a) { const had = game.waypoint; game.waypoint = null; game.boat.targetHeading = SIM.norm(a); if (had) tools(); refresh(); }
  // Der erste Druck stellt den Kurs dorthin, Ziehen rastet wie am Lineal bei jedem Grad
  let dialGrab = null;
  function turnDial(e, first) {
    const box = SCREEN.box($('dial')), at = SCREEN.at(e), dx = at.x - box.left - box.width / 2, dy = at.y - box.top - box.height / 2;
    if (Math.hypot(dx, dy) <= 8) return;
    const finger = SIM.norm(Math.atan2(dx, -dy) * 57.2958);
    if (first || !dialGrab) { dialGrab = { finger, free: finger, time: e.timeStamp }; return steer(Math.round(finger)); }
    const now = game.boat.targetHeading, a = DETENT.rotate(dialGrab, now, finger, e.timeStamp);
    if (a !== now) steer(a);
    feel(e);
  }
  $('dial').addEventListener('pointerdown', (e) => { $('dial').setPointerCapture(e.pointerId); dialGrab = null; DETENT.felt(); turnDial(e, true); });
  $('dial').addEventListener('pointermove', (e) => { if ($('dial').hasPointerCapture(e.pointerId)) turnDial(e); });
  // Drückt den Knopf der Ansicht, falls es ihn gerade gibt und er nicht gesperrt ist
  function tool(value) { const el = $('tools').querySelector(`[data-value=${value}]`); el?.click(); return !!el; }
  // Tasten, die überall gelten. Beschrieben in der Hilfe, Thema „Tastatur und Maus“
  const depthKey = (n) => { const list = [...$('depth').children]; if (onSurface()) return; list[SIM.clamp(game.boat.depthOrder + n, 0, list.length - 1)].click(); };
  const KEYS = {
    a: () => steer(game.boat.targetHeading - 5), d: () => steer(game.boat.targetHeading + 5),
    w: () => depthKey(-1), s: () => depthKey(1),
    t: () => { if (station !== 'look') return; const n = nearestContact(); if (n === null) say(T('noShip')); else VIEWS.scope.bearing = n; },
    b: () => onSurface() && $('depth').firstChild.click(),
    r: () => { if (!game.arcade) { const list = [...$('time').children]; list[(list.findIndex((el) => el.dataset.value === String(rate)) + 1) % list.length].click(); } },
    h: () => $('help').click(),
  };
  const ROOMS = ['control', 'sea', 'look', 'radio', 'engine', 'torpedo'];
  function enter(name) {
    if (!name || name === station || (fast() ? !['sea', 'look'].includes(name) : name !== 'control' && !rooms().some((d) => d.id === name))) return;
    open(name); refresh();
  }
  // Nach einem Klick mit der Maus gehört die Tastatur wieder dem Spiel, sonst drückt die Leertaste den Knopf noch einmal
  $('game').addEventListener('click', (e) => { if (running && e.detail && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { if (!e.repeat && goBack()) e.preventDefault(); return; }
    if (!running) return;
    const b = game.boat, key = e.key.toLowerCase();
    if (KEYS[key]) { if (!e.repeat || key === 'a' || key === 'd') KEYS[key](); }
    else if (/^[1-6]$/.test(key)) enter(ROOMS[key - 1]);
    else if (station === 'sea' && /^[+-]$/.test(key)) tool(key === '+' ? 'in' : 'out');
    else if (atRadio() && /^Arrow(Left|Right)$/.test(e.key)) RADIO.turn(e.key === 'ArrowLeft' ? -1 : 1);
    else if (atTubes() && /^Arrow/.test(e.key)) roomSays(TUBES.key(game, e.key));
    else if (atEngine() && /^Arrow(Left|Right)$/.test(e.key)) ENGINE.nudge(game, 'trim', e.key === 'ArrowLeft' ? -1 : 1);
    else if (e.key === 'ArrowLeft') station === 'look' ? (VIEWS.scope.bearing -= 2 / Math.max(1, VIEWS.scope.zoom / 2)) : steer(b.targetHeading - 5);
    else if (e.key === 'ArrowRight') station === 'look' ? (VIEWS.scope.bearing += 2 / Math.max(1, VIEWS.scope.zoom / 2)) : steer(b.targetHeading + 5);
    else if (station === 'look' && !fast() && /^Arrow(Up|Down)$/.test(e.key)) { const n = e.key === 'ArrowUp' ? 1 : -1; if (OPTICS.hasDrum(game)) { OPTICS.nudge(game, n); takeRange(OPTICS.target(game, aimed())?.id); } }
    else if (fast() && !onSurface() && /^Arrow(Up|Down)$/.test(e.key)) b.depthOrder = SIM.clamp(b.depthOrder + (e.key === 'ArrowUp' ? -1 : 1), 0, 2);
    else if (atEngine() && /^Arrow(Up|Down)$/.test(e.key)) ENGINE.ring(game, e.key === 'ArrowUp' ? 1 : -1);
    else if (station === 'look' && !fast() && /^[+-]$/.test(e.key)) setZoom(OPTICS.closer(VIEWS.scope.zoom, e.key === '+' ? 1 : -1, SIM.isSurfaced(game)));
    else if (e.key === ' ' && station === 'look' && e.target.tagName !== 'BUTTON') shoot();
    else return;
    e.preventDefault(); refresh();
  });

  // --- Tafeln ---
  // „Zurück“ am Handy drückt in jeder Tafel den letzten Knopf, im Pausenmenü den ersten (back = 0)
  let backButton = 0;
  function sheet(title, lines, actions, back = actions.length - 1, kind = '') {
    running = false; backButton = back; $('sheet').className = kind;
    $('sheetTitle').textContent = title;
    $('sheetText').replaceChildren(...lines.map((l) => (l instanceof Node ? l : Object.assign(document.createElement('p'), { textContent: l }))));
    buttons($('sheetButtons'), actions.map(([text], i) => [text, i]), (i) => { $('sheet').hidden = true; actions[i][1](); });
    $('sheet').hidden = false; $('sheet').firstElementChild.scrollTop = 0;
    $('sheetButtons').firstChild.focus({ preventScroll: true });
  }
  function resume() { $('menu').hidden = true; running = true; }
  // Vor jeder Fahrt: Womit geht es raus?
  function chooseBoat(plan, back) {
    let type = savedBoat();
    const career = !!MISSIONS.find(plan.id);
    sheet(T('craftTitle'), [PICKER.create(CRAFT.submarines, type, ART.C.red, (v) => { type = v; })], [[T('castOff'), () => { write(BOAT, type); start(plan, type, career ? CAREER.mods(readCareer()) : null); }], [T('back'), back]]);
  }
  // Eine laufende Fahrt wird nur nach Rückfrage ersetzt
  const guarded = (go, back) => (load() ? sheet(T('replaceTitle'), [T('replaceText')], [[T('replaceOk'), go], [T('cancel'), back]]) : go());
  function savedBoat() { try { const v = JSON.parse(localStorage.getItem(BOAT)); return CRAFT.submarines.includes(v) ? v : 'standard'; } catch { return 'standard'; } }
  function start(plan, type, mods) {
    game = SIM.newGame(type, plan, mods); rate = 1; VIEWS.map.follow = true; VIEWS.map.zoom = 0;
    open('control'); say(T('missionHint')); save(); resume();
  }
  // --- Hilfe ---
  let big = false;
  function setBig(on) { big = on; write(TEXT, on); $('game').classList.toggle('big', on); }
  const HELPDESK = HELP.create({ sheet, big: () => big, setBig });
  const helpButton = (label, back) => [T('help'), () => HELPDESK.list([label, back])];
  // Das Fragezeichen erklärt den Raum, in dem man gerade ist, im Tutorial das Thema des Kapitels
  $('help').addEventListener('click', () => {
    if (!running) return;
    save();
    const topic = fast() ? 'arcade' : (SIM.drillOf(game)?.chapter && station === SIM.drillOf(game).view && SIM.drillOf(game).help) || HELP.forStation(station);
    HELPDESK.topic(topic, [T('continue'), resume]);
  });

  // --- Übungsplatz ---
  const chapter = (id) => !!DRILLS.DRILLS[id].chapter, drillIds = Object.keys(DRILLS.DRILLS).filter((id) => !chapter(id)), chapters = Object.keys(DRILLS.DRILLS).filter(chapter), drillName = (id) => T('drill_' + id);
  function drillsDone() { try { const d = JSON.parse(localStorage.getItem(DONE)); return Array.isArray(d) ? d : []; } catch { return []; } }
  function startDrill(id) {
    game = SIM.newDrill(id); rate = 1; messageUntil = 0; TABLE.hand.tool = null; waited = 0; waitedAt = -1;
    const d = SIM.drillOf(game);
    VIEWS.map.follow = true; VIEWS.map.zoom = d.zoom ?? 1; VIEWS.scope.zoom = 1;
    open(d.view); resume();
  }
  function drillMenu() {
    const done = drillsDone();
    sheet(T('drills'), [T('drillsText')], [...drillIds.map((id) => [done.includes(id) ? T('drillDone', { name: drillName(id) }) : drillName(id), () => startDrill(id)]), [T('back'), showMenu]]);
  }
  function finishDrill() {
    const id = game.drill.id, name = drillName(id), next = drillIds[drillIds.indexOf(id) + 1];
    if (chapter(id)) return finishChapter(id);
    const again = [T('drillAgain'), () => startDrill(id)], back = [T('drills'), drillMenu];
    if (game.status !== 'won') return sheet(T('lostTitle'), [T('drillLost')], [again, back]);
    write(DONE, [...new Set([...drillsDone(), id])]);
    sheet(T('wonTitle'), [T('drillWon', { name })], [...(next ? [[T('drillNext', { name: drillName(next) }), () => startDrill(next)]] : []), again, back]);
  }
  // --- Tutorial: Kapitel nacheinander oder einzeln ---
  const chapterText = (key, id) => T(key, { n: chapters.indexOf(id) + 1, name: drillName(id) });
  const tutorialDone = () => { const d = drillsDone(); return d.includes('tutorial') || chapters.every((id) => d.includes(id)); }; // 'tutorial': aus Fassungen ohne Kapitel
  function tutorialMenu() {
    const done = drillsDone(), next = chapters.find((id) => !done.includes(id));
    sheet(T('drill_tutorial'), [T('tutText')], [...(next ? [[T(next === chapters[0] ? 'tutStart' : 'tutNext', { n: chapters.indexOf(next) + 1, name: drillName(next) }), () => startDrill(next)]] : []),
      ...chapters.filter((id) => id !== next).map((id) => [(done.includes(id) ? '✓ ' : '') + chapterText('tutChapter', id), () => startDrill(id)]), [T('back'), showMenu]]);
  }
  function finishChapter(id) {
    write(DONE, [...new Set([...drillsDone(), id])]);
    const next = chapters[chapters.indexOf(id) + 1];
    sheet(T('wonTitle'), [T(`drill_${id}_done`)], [next ? [chapterText('tutNext', next), () => startDrill(next)] : [T('career'), BOARD.career], [T('tutAgain'), () => startDrill(id)], [T('tutAll'), tutorialMenu], ...(next ? [] : [[T('mainMenu'), showMenu]])]);
  }
  // Wer einen Schritt eine Weile nicht schafft, bekommt „Zeig es mir“ angeboten
  const PATIENCE = 12;
  let waited = 0, waitedAt = -1;
  const stepOf = () => (game.drill && game.status === 'playing' ? SIM.drillOf(game).steps[game.drill.step] : null);
  // Bei reinen Erklärungen im Tutorial steht das Spiel still
  const reading = () => { const step = stepOf(); return !!step && !step.done && !!SIM.drillOf(game).chapter; };
  function showStep() {
    const step = stepOf();
    if (!running || !step?.show) return;
    const q = step.show(game);
    waited = 0; messageUntil = 0;
    if (q.view && q.view !== station) open(q.view);
    if (q.zoom) setZoom(q.zoom);
    if (q.bearing !== undefined) VIEWS.scope.bearing = SIM.norm(q.bearing);
    if (q.hydro !== undefined) { RADIO.follow(game); RADIO.hand.a = Math.round(q.hydro) % 360; }
    if (q.tool && TABLE.hand.tool !== q.tool) TABLE.take(game, q.tool, W, deskHeight());
    if (q.rate) rate = q.rate;
    tools(); refresh();
  }
  $('show').addEventListener('click', showStep);
  // Der gelbe Pfeil zeigt auf das hervorgehobene Element. Er steht dort, wo er nichts anderes verdeckt, sonst reicht der blinkende Rahmen
  const ARROW = 28, BLOCKS = '#doors button, #tools button, #bottom > *, #pause, #help, #readout, #overview, #depth button';
  function point() {
    const arrow = $('pointer'), box = marked?.offsetWidth && running ? SCREEN.box(marked) : null;
    if (!box) return flag(arrow, 'hidden', true);
    const home = SCREEN.box($('game')), x = box.left + box.width / 2 - ARROW / 2, y = box.top + box.height / 2 - ARROW / 2;
    const spots = [['down', x, box.top - ARROW - 14], ['right', box.left - ARROW - 14, y], ['left', box.right + 14, y], ['up', x, box.bottom + 14]];
    const blocks = [...document.querySelectorAll(BLOCKS)].filter((el) => el !== marked && el.offsetWidth).map(SCREEN.box);
    const free = ([, l, t]) => l >= home.left && l + ARROW <= home.right && t >= home.top && t + ARROW <= home.bottom && !blocks.some((q) => l < q.right && l + ARROW > q.left && t < q.bottom && t + ARROW > q.top);
    const spot = marked.closest('header') ? spots[3] : spots.find(free);
    flag(arrow, 'hidden', !spot);
    if (!spot) return;
    if (arrow.className !== spot[0]) arrow.className = spot[0];
    style(arrow, 'left', Math.round(spot[1] - home.left) + 'px'); style(arrow, 'top', Math.round(spot[2] - home.top) + 'px');
  }
  // Aktueller Schritt: hervorheben und bei reinen Erklärungen den Knopf „Weiter“ zeigen
  let marked = null;
  function guideStep() {
    const step = running ? stepOf() : null;
    flag($('next'), 'hidden', !step || !!step.done); flag($('show'), 'hidden', !step?.show || waited < PATIENCE);
    $('game').classList.toggle('low', !!step?.low);
    const away = step?.view && step.view !== station, path = away ? (station === 'control' ? `#doors [data-value=${step.view}]` : '#overview') : step?.view === 'look' && !SIM.canLook(game) ? '#depth button:nth-child(2)' : step?.mark?.includes('closer') && SIM.isSurfaced(game) ? '#glasses' : step?.mark; // zu tief zum Hinausschauen
    let el = path ? document.querySelector(path) : null;
    if (el && el.closest('.stat')) el = el.closest('.stat');
    if (el !== marked) { marked?.classList.remove('mark'); el?.classList.add('mark'); marked = el; }
    point();
  }
  $('next').addEventListener('click', () => { if (running && game.drill && !SIM.nextStep(game)) finish(); messageUntil = 0; refresh(); });
  function finish() {
    if (game.status !== 'playing') SOUND.play(game.status === 'won' ? 'win' : 'lose');
    if (game.drill) return finishDrill();
    save();
    const min = Math.round((game.time - (game.began || 0)) / 60), won = game.status === 'won', log = readLog();
    // Fahrten auf eigenen Karten zählen nicht, sonst wäre jede Bestzeit gebaut statt gefahren
    if (game.plan.id !== 'chart') {
      log.trips++; log.sunk += game.sunk;
      if (won) { log.wins++; log.best = log.best ? Math.min(log.best, min) : min; }
      write(LOG, log);
    }
    BOARD.result(game, min);
  }

  // --- Haupt- und Pausenmenü ---
  let installPrompt = null;
  const inApp = navigator.userAgent.match(/NebelsundApp\/([\d.]+)/); // Android-App, siehe android/
  const PRIVACY = 'https://bronkokulitschka.github.io/SHMobile/datenschutz.html';
  // iOS kennt keinen Installationsdialog für Webseiten, dort hilft nur eine Anleitung.
  // iPads melden sich als Mac, haben aber einen Touchscreen.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const embedded = window.top !== window;
  const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const iosGuide = () => sheet(T('install'), ['iosText', 'ios1', 'ios2', 'ios3', 'iosNote'].map((k) => T(k)), [[T('back'), showMenu]]);
  // Fortlaufende Nummer und Datum dieser Fassung, vergeben von tools/stamp.js
  function buildText() {
    const { build, date } = document.documentElement.dataset;
    return `${build} · ${I18N.date(date)}`;
  }
  function showMenu() {
    running = false;
    const old = load();
    $('menuTitle').textContent = WORLD.title;
    $('sound').textContent = soundText();
    $('version').textContent = T('aboutVersion', { v: buildText() });
    const items = [[T('career'), BOARD.career], [T('freeTrip'), BOARD.freeTrip]];
    if (old) items.unshift([T('resume'), () => { game = old; rate = 1; VIEWS.map.follow = true; open('control'); resume(); }]);
    // Wer noch nie gespielt hat, bekommt das Tutorial zuerst angeboten
    const isNew = !old && !readLog().trips && !tutorialDone();
    items[isNew ? 'unshift' : 'push']([T('drill_tutorial'), tutorialMenu]);
    items.push([T('arcade'), ARCADE.open], [T('editor'), MAPS.workshop], [T('drills'), drillMenu], helpButton(T('back'), showMenu), [T('log'), () => {
      const log = readLog();
      sheet(T('log'), log.trips
        ? [T('logTrips', { n: log.trips }), T('logWins', { n: log.wins }), T('logSunk', { n: log.sunk }), log.best ? T('logBest', { n: log.best }) : T('logNoWin')]
        : [T('logEmpty')], [[T('back'), showMenu]]);
    }], [T('about'), about]);
    if (installPrompt) items.push([T('install'), async () => { const p = installPrompt; installPrompt = null; try { await p.prompt(); } catch { /* Der Browser hat abgelehnt */ } showMenu(); }]);
    else if (isIOS && !embedded && !installed()) items.push([T('install'), iosGuide]);
    buttons($('menuButtons'), items.map(([text], i) => [text, i]), (i) => items[i][1]());
    $('menu').hidden = false;
  }
  function pause() {
    // Die anderen spielen weiter, deshalb hält hier nichts an
    if (game.arcade) return sheet(T('arcade'), [T('arcNoPause')], [[T('continue'), resume], [soundText(), () => { SOUND.toggle(); pause(); }], ...(ARCADE.room?.host ? [[T('arcEnd'), ARCADE.endNow]] : []), [T('arcLeave'), ARCADE.quit]], 0);
    if (game.drill) {
      const id = game.drill.id, back = chapter(id) ? [T('tutAll'), tutorialMenu] : [T('drills'), drillMenu];
      return sheet(T('pause'), [chapter(id) ? chapterText('tutPause', id) : T('drillPause', { name: drillName(id) })], [[T('continue'), resume], [soundText(), () => { SOUND.toggle(); pause(); }], helpButton(T('back'), pause), [T('restartDrill'), () => startDrill(id)], back, [T('mainMenu'), showMenu]], 0);
    }
    save();
    sheet(T('pause'), [...BOARD.orders(game), T('pauseText')], [[T('continue'), resume], [soundText(), () => { SOUND.toggle(); pause(); }], helpButton(T('back'), pause), [T('mainMenu'), showMenu]], 0);
  }
  $('pause').addEventListener('click', pause);
  // Zurück-Taste der Android-App. Gibt false zurück, wenn es nichts zu schließen gibt.
  function goBack() {
    if (MAPS.open) { MAPS.done(); return true; }
    const host = !$('arcade').hidden ? $('arcade').querySelector('.actions') : !$('sheet').hidden ? $('sheetButtons') : null;
    if (host) (host.id === 'sheetButtons' ? host.children[backButton] : host.lastElementChild)?.click();
    else if (!$('menu').hidden) return false;
    else pause();
    return true;
  }
  const about = () => {
    const link = Object.assign(document.createElement('a'), { href: PRIVACY, target: '_blank', rel: 'noopener', textContent: T('privacy') });
    const version = `${buildText()} (${inApp ? `App ${inApp[1]}, ` : ''}${document.documentElement.dataset.version})`;
    sheet(T('about'), [T('aboutText'), T('aboutData'), link, T('aboutCredits'), T('aboutVersion', { v: version })], [[T('back'), showMenu]]);
  };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (!$('menu').hidden && $('sheet').hidden) showMenu(); });
  addEventListener('appinstalled', () => { installPrompt = null; if (!$('menu').hidden && $('sheet').hidden) showMenu(); });

  // --- Anzeige ---
  const menuView = $('menuView'), menuG = menuView.getContext('2d');
  let menuW = 360, menuH = 640;
  function resizeMenu() {
    const box = SCREEN.box($('game')), k = SCREEN.menuSize(box, 320);
    menuW = Math.max(1, Math.ceil(box.width / k)); menuH = Math.max(1, Math.ceil(box.height / k));
    menuView.width = menuW; menuView.height = menuH; menuView.style.width = menuW * k + 'px'; menuView.style.height = menuH * k + 'px';
  }
  function resize() {
    const box = SCREEN.measure($('stage'), 180); scale = box.scale;
    W = Math.max(1, Math.ceil(box.width / scale)); H = Math.max(1, Math.ceil(box.height / scale));
    if (view.width === W && view.height === H && view.style.width === W * scale + 'px') return; // sonst würde das Bild kurz leer
    view.width = W; view.height = H; view.style.width = W * scale + 'px'; view.style.height = H * scale + 'px';
  }
  const labelPool = []; let labelCount = 0;
  function label(x, y, text, cls) {
    let el = labelPool[labelCount];
    if (!el) { el = document.createElement('span'); $('labels').append(el); labelPool.push(el); }
    labelCount++;
    if (el.textContent !== text) el.textContent = text;
    if (el.className !== cls) el.className = cls;
    flag(el, 'hidden', false);
    style(el, 'left', Math.round(x * scale) + 'px'); style(el, 'top', Math.round(y * scale) + 'px');
  }
  const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  function refresh() {
    const b = game.boat;
    press($('time'), rate); depthOrders(); if (!ordersFor) press($('depth'), b.depthOrder);
    STATIONS.LIST.forEach((q, i) => { const el = $('doors').children[i], text = T(q.name(game)); if (el.textContent !== text) el.textContent = text; el.classList.toggle('news', !!q.news?.(game)); });
    const wide = atRadio() && RADIO.layout(W, deskHeight()).wide;
    $('game').classList.toggle('radio', atRadio()); $('game').classList.toggle('wide', wide); $('game').classList.toggle('engine', !!desk()); $('game').classList.toggle('bay', atTubes());
    $('game').classList.toggle('arcade', !!game.arcade); $('game').classList.toggle('fast', fast());
    set('overview', T(!fast() ? 'toOverview' : station === 'look' ? 'fastMap' : SIM.isSurfaced(game) ? 'bridge' : 'periscope'));
    $('game').classList.toggle('table', atTable()); flag($('takeCourse'), 'hidden', !measuring() || reading());
    $('game').classList.toggle('aiming', atTable() && !!TABLE.aim());
    if (atTable()) for (const el of $('tools').children) if (['angle', 'span', 'pencil', 'eraser'].includes(el.dataset.value)) attr(el, 'aria-pressed', String(TABLE.hand.tool === el.dataset.value));
    $('game').classList.toggle('glass', station === 'look' && VIEWS.scope.zoom > 1 && SIM.isSurfaced(game));
    if (game.arcade) { const n = game.arcade.clock; set('leftTime', `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`); set('rank', T('arcRank', { n: game.arcade.rank, of: game.arcade.of })); }
    const steps = game.drill && SIM.drillOf(game).steps.length;
    if (station === 'look') setZoom(VIEWS.scope.zoom); // Beim Auftauchen wird aus dem Periskop das Fernglas mit eigenen Stufen
    if (toolsFor !== toolState()) tools();
    const task = !steps && !game.arcade && !game.drill ? BOARD.task(game) : null;
    set('goalName', task ? task.name : T(steps ? (chapter(game.drill.id) ? 'step' : 'drill') : game.arcade?.points ? 'points' : 'sunk'));
    set('goal', task ? task.value : steps ? `${Math.min(game.drill.step + 1, steps)}/${steps}` : fast() ? String(game.sunk) : game.arcade ? `${game.sunk}/${game.arcade.goal}` : game.drill ? String(game.sunk) : `${game.sunk}/${SIM.targetCount(game)}`);
    const fire = $('tools').querySelector('[data-value=fire]');
    if (fire) {
      const armed = !game.bay || SIM.tubeReady(game.bay.tubes[game.bay.pick]);
      const text = !game.ammo ? T('noTorpedo') : game.bay ? T(SIM.readyTubes(game) ? 'fire' : 'tubesEmpty') : game.reload > 0 ? T('reload', { n: Math.ceil(game.reload) }) : `${T('fire')} ${game.ammo}`;
      if (fire.textContent !== text) fire.textContent = text;
      flag(fire, 'disabled', game.reload > 0 || !game.ammo || !armed || !SIM.canShoot(game) || !!game.arcade?.down);
    }
    for (const el of $('tools').querySelectorAll('[data-value^=tube]')) {
      const i = Number(el.dataset.value[4]), q = game.bay?.tubes[i], ready = SIM.tubeReady(q);
      const look = `${q?.kind || ''} ${ready ? 'ready' : q?.step ? 'busy' : ''}`; if (el.className !== look) el.className = look; attr(el, 'aria-pressed', String(game.bay?.pick === i));
      const text = T('tubeAria', { n: i + 1, state: T(ready ? (q.kind === 'quiet' ? 'bayQuiet' : 'bayFast') : 'tubeNotReady') }); attr(el, 'aria-label', text);
    }
    if (atTubes()) for (const el of $('tools').children) { const k = el.dataset.value, q = game.bay.tubes[TUBES.selected ?? 0]; flag(el, 'disabled', k === 'takeOut' ? !q?.kind : q?.step !== 1 || !game.bay.rack[k.slice(5)]); }
    const course = $('tools').querySelector('[data-value=course]');
    if (course) flag(course, 'disabled', !SIM.canLook(game) || !!game.arcade?.down);
    const bait = $('tools').querySelector('[data-value=decoy]');
    if (bait) {
      const text = `${T('decoy')} ${game.decoys}`;
      if (bait.textContent !== text) bait.textContent = text;
      flag(bait, 'disabled', !game.decoys || game.decoyWait > 0 || SIM.isSurfaced(game));
    }
    const fixing = game.damage && !game.drill ? SIM.repairing(game) : null;
    for (const el of $('tools').querySelectorAll('[data-value^=fix_]')) {
      const k = el.dataset.value.slice(4), text = `${T('sys_' + k)} ${Math.round((1 - game.damage[k]) * 100)} %`;
      if (el.textContent !== text) el.textContent = text;
      attr(el, 'aria-pressed', String(k === fixing));
    }
    const sonar = $('tools').querySelector('[data-value=sonar]');
    if (sonar && game.arcade) {
      const wait = game.arcade.sonar, text = wait ? T('sonarWait', { n: wait }) : T('sonar');
      if (sonar.textContent !== text) sonar.textContent = text;
      flag(sonar, 'disabled', !!wait || !!game.arcade.down);
    }
    const plane = $('tools').querySelector('[data-value=plane]');
    if (plane && game.arcade) {
      const wait = game.planeWait, text = wait < 0 ? T('planeOut') : wait ? T('planeWait', { n: wait }) : T('plane');
      if (plane.textContent !== text) plane.textContent = text;
      flag(plane, 'disabled', !game.planeReady || !!game.arcade.down);
    }
    if (ordersFor) {
      const wait = Math.ceil(game.bombReload), el = $('depth').firstChild, text = wait ? T('reload', { n: wait }) : game.bombs ? T('bomb') : T('noTorpedo');
      if (el.textContent !== text) el.textContent = text;
      flag(el, 'disabled', !!wait || !game.bombs || !!game.arcade?.down);
    }
    const part = (v) => Math.round(v * 200) / 2 + '%'; // halbe Prozent sind feiner als ein Bildpunkt
    style($('battery'), 'width', part(ordersFor ? b.hull / b.maxHull : b.battery)); style($('alert'), 'width', part(game.suspicion)); $('alert').classList.toggle('hot', game.suspicion >= 0.4);
    set('course', T('course', { a: deg(b.targetHeading) })); attr($('dial'), 'aria-valuenow', String(Math.round(b.targetHeading) % 360));
    set('speedText', T('speed', { order: T('throttle' + b.throttle), v: I18N.number(Math.abs(b.speed), 1) }));
    set('depthText', ordersFor ? `${T('bombs')}: ${game.bombs}` : T('depth', { d: Math.round(b.depth) }) + (b.maxHull ? `, ${T('hull')} ${b.hull}/${b.maxHull}` : ''));
    let text = '';
    if (station === 'control') text = fixing ? T('fixing', { name: T('sys_' + fixing) }) : (SIM.snorkeling(game) ? T('snorkel') + '. ' : '') + T('underKeel', { d: Math.max(0, Math.round(SIM.depthAt(b.x, b.y) - b.depth)) }) + (game.arcade || game.drill ? '' : '. ' + T('swell', { text: T('swell' + SIM.swell(game)) }));
    if (atTable()) text = TABLE.notes(game).slice(0, H < 260 ? 2 : 5).join('\n') || T(game.drill ? 'noteNone' : 'tableHint');
    else if (station === 'sea' && !game.waypoint) text = T('tapHint');
    if (atRadio()) text = game.drill && wide ? '' : RADIO.form(game); // Im schmalen Feld braucht die Übung den Platz
    if (desk()) text = game.drill || performance.now() <= messageUntil ? '' : desk().report(game); // oben ist nur Platz für eines von beiden
    if (station === 'look' && SIM.canLook(game)) {
      text = T('bearing', { a: deg(VIEWS.scope.bearing) });
      const aim = game.aim;
      if (!fast()) {
        const ship = SIM.targetAt(game, VIEWS.scope.bearing), far = ship && SIM.rangeTo(game, ship.id);
        if (ship) text += `, ${SIM.hidden(game) || VIEWS.scope.zoom > 1 || far || game.recorded[ship.id] >= 1 ? SHIPBOOK.nameOf(game, ship.id, !!far) : T('ship')}` + (SIM.isEscort(ship.id) && !SIM.knownAs(game, ship.id) && SIM.dist(ship, game.boat) < SIM.RANGE.record ? `, ${T('warship')}` : '') + (far ? `, ${T('rangeAge', { r: I18N.number(far.r), n: Math.floor((game.time - far.t) / 60) })}` : '') + (game.recorded[ship.id] >= 1 ? `, ${T('done')}` : aim && !aim.close ? `, ${T('tooFar')}` : '');
      } else if (aim) text += `, ${aim.close ? I18N.pickText(SIM.defs[aim.id].name) : T('ship')}, ${I18N.number(Math.round(aim.range / 50) * 50)}\u00a0m` + (game.recorded[aim.id] >= 1 ? `, ${T('done')}` : aim.close ? '' : `, ${T('tooFar')}`);
    }
    set('readout', text);
    // In Übungen steht unten die aktuelle Aufgabe, kurz überdeckt von Meldungen
    guideStep();
    if (performance.now() > messageUntil) set('message', game.drill && game.status === 'playing' ? T(`drill_${game.drill.id}_${game.drill.step}`) : ARCADE.note());
  }
  let dialShown = ''; // Der Kompass steht meist still
  function draw() {
    const t = reduced.matches ? 0 : clock;
    if (MAPS.open) return MAPS.frame();
    WORLD.use(game.plan?.chart || game.chart);
    if (!$('menu').hidden) {
      const panel = $('menuPanel'), top = panel.offsetHeight ? panel.offsetTop / $('menu').clientHeight * menuH : menuH;
      return VIEWS.menu(menuG, menuW, menuH, t, top);
    }
    labelCount = 0;
    if (station === 'look') { // Trommel links und Drehrad rechts beginnen unter den Knöpfen auf ihrer Seite
      const host = $('tools'), low = (on) => [...host.children].reduce((n, el) => (el.offsetWidth && on(host.offsetLeft + el.offsetLeft, el.offsetWidth) ? Math.max(n, (host.offsetTop + el.offsetTop + el.offsetHeight) / scale + 6) : n), 0);
      OPTICS.room.top = low((x) => x < 68 * scale); const wx = BRIDGE.wheelAt(W, H); BRIDGE.room.top = low((x, w) => x < (wx.x + wx.w) * scale && x + w > wx.x * scale);
    }
    placeGlasses();
    VIEWS[station](g, W, deskHeight(), game, t, label, 56 / scale);
    if (station === 'control') drawDoors();
    for (let i = labelCount; i < labelPool.length; i++) flag(labelPool[i], 'hidden', true);
    const b = game.boat, turned = [I18N.lang, Math.round(b.heading * 4), Math.round(b.targetHeading * 4)].join();
    if (turned !== dialShown) { dialShown = turned; VIEWS.dial(dialG, game); }
  }
  // Was man in diesem Raum schon vor sich hat, muss niemand mehr melden
  // Die gemessene Entfernung soll in Übungen nicht gleich vom Lob verdeckt werden
  // Im Tutorial lenken Meldungen über Schiffe nur von der Aufgabe ab
  const hides = (key) => (game.drill && chapter(game.drill.id) && ['evNoise', 'evSeen', 'evAlert', 'evTube'].includes(key)) || (key === 'evStep' && performance.now() < reported) || (atRadio() && ['evRadio', 'evNoise'].includes(key)) || (atEngine() && key === 'evHot') || (atTubes() && key === 'evTube');
  let receiving = false; // läuft im Funkraum gerade ein Spruch ein?
  function advance(real) {
    clock += real;
    VIEWS.scope.sway = reduced.matches ? SWELL.STILL : SWELL.at(SIM.swell(game), SIM.isSurfaced(game), VIEWS.scope.zoom, clock);
    if (!running && !game.arcade) return;
    const looking = station === 'look' && SIM.canLook(game);
    game.boat.scopeUp = looking && !SIM.isSurfaced(game);
    receiving = atRadio() && RADIO.receive(game, real);
    if (game.arcade) { ARCADE.tick(real, looking ? aimed() : null, VIEWS.scope.zoom); return WAKE.record(game); }
    // Mit Schiffen in Sicht läuft der Blick durchs Periskop immer in Echtzeit
    if (looking && rate > 1 && game.ships.some((x) => game.contacts[x.id]?.seen)) rate = 1;
    if (game.drill) { game.drill.view = station; game.drill.zoom = VIEWS.scope.zoom; game.drill.bearing = VIEWS.scope.bearing; game.drill.hydro = RADIO.hand.a; game.drill.tool = TABLE.hand.tool; }
    if (reading()) return;
    if (game.drill) { if (waitedAt !== game.drill.step) { waitedAt = game.drill.step; waited = 0; } waited += real; }
    let left = real * rate;
    const told = new Set(); // Meldungen aus demselben Augenblick überschreiben sich nicht gegenseitig
    while (left > 0 && running) {
      const dt = Math.min(0.25, left); left -= dt;
      const hadWaypoint = !!game.waypoint;
      for (const ev of SIM.step(game, dt, looking ? { bearing: aimed(), zoom: VIEWS.scope.zoom } : null)) {
        if (ev.type === 'end') { finish(); break; }
        SOUND.news(ev.key, ev.ship);
        if (!hides(ev.key)) told.add(T(ev.key, { ship: ev.ship && SHIPBOOK.nameOf(game, ev.ship), harbour: WORLD.harbour.name }));
        if (rate > 1 && ev.type !== 'tube') { rate = 1; left = 0; }
      }
      WAKE.record(game);
      if (hadWaypoint && !game.waypoint) tools();
    }
    if (told.size) say([...told].slice(-2).join(' '));
  }
  // Sucht beim Start und bei jeder Rückkehr in die App nach einer neuen Fassung. Ist sie fertig geladen, meldet das Hauptmenü sie.
  // Erst der Knopf dort lädt neu, sonst gilt sie ab dem nächsten Start. Eine Fahrt oder Arcade-Runde wird nie unterbrochen.
  function keepFresh() {
    const sw = navigator.serviceWorker;
    let had = !!sw.controller; // Beim allerersten Besuch ist die geladene Fassung schon die neueste
    sw.addEventListener('controllerchange', () => { if (had) $('update').hidden = false; had = true; });
    sw.register('sw.js').then((r) => {
      const look = () => r.update().catch(() => { /* Ohne Netz beim nächsten Mal */ });
      if (had) look();
      addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    }).catch(() => {});
  }
  $('updateNow').addEventListener('click', () => location.reload());
  // So viele Millisekunden liegen mindestens zwischen zwei Bildern. Im Spiel nimmt das nur sehr schnellen Bildschirmen (120 Hz und mehr)
  // jedes zweite Bild. Im Menü und hinter einer offenen Tafel bewegt sich nur Kulisse, da schonen weniger Bilder Akku und Wärme.
  function spacing() {
    if (game.arcade || MAPS.open) return 10;
    return !$('sheet').hidden ? 60 : !$('menu').hidden ? 30 : 10;
  }
  let last = 0, seen = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    SCREEN.pace((now - seen) / 1000); seen = now;
    const rest = spacing(); if (now - last < rest) return;
    const real = Math.min(0.1, (now - last) / 1000); if (rest < 30) BEAMS.frame((now - last) / 1000); last = now;
    advance(real); SOUND.follow(running || game.arcade ? game : null, { station, bearing: VIEWS.scope.bearing, hydro: RADIO.hand.a, morse: receiving, menu: !$('menu').hidden });
    // Erkennungsbuch und Arcade-Tafeln verdecken das Spiel. Ohne Neuzeichnen bleibt das Scrollen flüssig und in der Lobby der Akku geschont
    const covered = ($('arcade') && !$('arcade').hidden) || (!$('sheet').hidden && $('sheet').className === 'book');
    if (!covered) { refresh(); draw(); }
  }

  new ResizeObserver(resize).observe($('stage'));
  new ResizeObserver(resizeMenu).observe($('game'));
  SCREEN.onChange(() => { resize(); resizeMenu(); });
  setInterval(() => { if (running) save(); }, 5000);
  // Anruf, gesperrter Bildschirm oder andere App: Die Fahrt hält an und wartet im Pausenmenü
  addEventListener('visibilitychange', () => { if (document.hidden && running && !game.arcade) pause(); });
  const arcadeHooks = {
    say, menu: showMenu, refreshTools: tools,
    play(next) { game = next; rate = 1; messageUntil = 0; VIEWS.map.follow = true; VIEWS.map.zoom = 1; VIEWS.scope.zoom = 1; $('sheet').hidden = true; open(fast() ? 'sea' : 'control'); resume(); },
    hides,
    stop() { running = false; $('sheet').hidden = true; if (game.arcade) game = SIM.newGame(); },
  };
  const MAPS = EDITOR.create({ sheet, showMenu, guarded, chooseBoat });
  const BOOK = SHIPBOOK.create({ sheet, resume, say, game: () => game });
  const BOARD = MISSIONBOARD.create({ sheet, afterChart: MAPS.after, chooseBoat, guarded, showMenu, readCareer, writeCareer: (c) => write(PATH, c), readLevel: () => { try { return JSON.parse(localStorage.getItem(LEVEL)); } catch { return null; } }, writeLevel: (n) => write(LEVEL, n) });
  $('sheet').hidden = true; resize(); resizeMenu(); open('control'); setLanguage(I18N.pick(savedLanguage(), navigator.language)); setBig(savedBig()); showMenu(); ARCADE.init(arcadeHooks); refresh();
  requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(frame))); // Erst die Knöpfe zeigen, dann das erste Bild berechnen
  (window.requestIdleCallback || setTimeout)(TABLE.icons, { timeout: 4000 });
  // Nur auf einer eigenen Adresse, nicht eingebettet, als lokale Datei oder in der Android-App (die bringt alles mit)
  if ('serviceWorker' in navigator && !embedded && !inApp && location.protocol.startsWith('http')) keepFresh();
  window.NEBELSUND = { get game() { return game; }, open, advance, startDrill, back: goBack };
})();
