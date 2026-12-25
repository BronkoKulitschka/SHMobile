// Eingabe, Anzeige und Spielschleife
(function () {
  const $ = (id) => document.getElementById(id);
  const view = $('view'), g = view.getContext('2d'), dialG = $('dial').getContext('2d');
  const SAVE = 'nebelsund-spielstand-1', LOG = 'nebelsund-logbuch-1';
  const deg = (a) => String(Math.round(SIM.norm(a)) % 360).padStart(3, '0') + '°';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let game = SIM.newGame(), running = false, station = 'control', rate = 1, scale = 2, W = 180, H = 180, clock = 0;
  let messageUntil = 0;

  // Speichern ist nur Komfort: Ohne Speicher läuft das Spiel trotzdem.
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* kein Speicher */ } }
  function readLog() {
    try { return { trips: 0, wins: 0, best: 0, ...JSON.parse(localStorage.getItem(LOG)) }; } catch { return { trips: 0, wins: 0, best: 0 }; }
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.version === 1 && s.status === 'playing' ? s : null; } catch { return null; }
  }
  function save() {
    if (game.status === 'playing' && game.time > 0) return write(SAVE, game);
    try { localStorage.removeItem(SAVE); } catch { /* kein Speicher */ }
  }
  function say(text) { $('message').textContent = text; messageUntil = performance.now() + 5000; }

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
  const press = (host, value) => { for (const el of host.children) el.setAttribute('aria-pressed', String(el.dataset.value === String(value))); };

  buttons($('time'), [['1×', 1], ['5×', 5], ['20×', 20]], (v) => { rate = v; });
  buttons($('tabs'), [['Zentrale', 'control'], ['Karte', 'sea'], ['Periskop', 'look']], open);
  buttons($('throttle'), SIM.THROTTLE.map((t, i) => [['−', '0', '1', '2', '3'][i], i, t.label]), (v) => { game.boat.throttle = v; });
  buttons($('depth'), SIM.DEPTHS.map((d, i) => [d.label, i]), (v) => { game.boat.depthOrder = v; });

  function open(name) {
    if (name === 'look' && station !== 'look') VIEWS.scope.bearing = nearestContact() ?? game.boat.heading;
    station = name;
    tools();
  }
  // Beim Öffnen gleich zum nächsten noch nicht erfassten Schiff schauen
  function nearestContact() {
    const known = game.ships.filter((x) => { const c = game.contacts[x.id]; return c && (c.seen || c.heard); });
    const done = (x) => Number(x.id === WORLD.escort.id || game.recorded[x.id] >= 1);
    known.sort((a, b) => done(a) - done(b) || SIM.dist(a, game.boat) - SIM.dist(b, game.boat));
    return known.length ? SIM.bearing(game.boat, known[0]) : null;
  }
  function tools() {
    const { map, scope } = VIEWS;
    const sets = {
      control: [],
      sea: [['+', 'in', 'Näher heran'], ['−', 'out', 'Weiter weg'], ['Boot', 'boat']].concat(game.waypoint ? [['Ziel löschen', 'clear']] : []),
      look: [[scope.zoom > 1 ? '1×' : '4×', 'zoom', 'Vergrößerung'], ['Zum Ziel', 'target'], ['Bug', 'bow']],
    };
    buttons($('tools'), sets[station], (v) => {
      if (v === 'in') map.zoom = Math.min(2, map.zoom + 1);
      if (v === 'out') map.zoom = Math.max(0, map.zoom - 1);
      if (v === 'boat') map.follow = true;
      if (v === 'clear') { game.waypoint = null; game.boat.targetHeading = game.boat.heading; }
      if (v === 'zoom') scope.zoom = scope.zoom > 1 ? 1 : 4;
      if (v === 'bow') scope.bearing = game.boat.heading;
      if (v === 'target') { const n = nearestContact(); if (n === null) say('Noch kein Schiff bekannt.'); else scope.bearing = n; }
      tools();
    });
  }

  // --- Wischen und Tippen in der Ansicht ---
  let drag = null;
  view.addEventListener('pointerdown', (e) => { if (drag) return; view.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; });
  view.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    if (station === 'look') VIEWS.scope.bearing = SIM.norm(VIEWS.scope.bearing - (dx / scale / VIEWS.focal(W)) * 57.3);
    if (station === 'sea' && drag.moved > 8) {
      const k = VIEWS.mapScale(W, H) * scale;
      VIEWS.map.follow = false; VIEWS.map.x -= dx / k; VIEWS.map.y -= dy / k;
    }
  });
  view.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = drag.moved <= 8; drag = null;
    if (!tap || station !== 'sea') return;
    const box = view.getBoundingClientRect();
    const p = VIEWS.unproject((e.clientX - box.left) / scale, (e.clientY - box.top) / scale, W, H);
    p.x = SIM.clamp(p.x, 60, WORLD.size - 60); p.y = SIM.clamp(p.y, 60, WORLD.size - 60);
    if (SIM.depthAt(p.x, p.y) < 6) return say('Da ist Land oder es ist zu flach.');
    game.waypoint = p;
    if (game.boat.throttle < 2) game.boat.throttle = 3;
    say(SIM.pathClear(game.boat, p) ? 'Kurs auf den Wegpunkt.' : 'Achtung, der direkte Weg führt über Land!');
    tools(); refresh();
  });
  view.addEventListener('pointercancel', () => { drag = null; });

  function steer(a) { const had = game.waypoint; game.waypoint = null; game.boat.targetHeading = SIM.norm(a); if (had) tools(); refresh(); }
  function turnDial(e) {
    const box = $('dial').getBoundingClientRect(), dx = e.clientX - box.left - box.width / 2, dy = e.clientY - box.top - box.height / 2;
    if (Math.hypot(dx, dy) > 8) steer(Math.round(Math.atan2(dx, -dy) * 57.2958));
  }
  $('dial').addEventListener('pointerdown', (e) => { $('dial').setPointerCapture(e.pointerId); turnDial(e); });
  $('dial').addEventListener('pointermove', (e) => { if ($('dial').hasPointerCapture(e.pointerId)) turnDial(e); });
  addEventListener('keydown', (e) => {
    if (!running) return;
    const b = game.boat;
    if (e.key === 'ArrowLeft') station === 'look' ? (VIEWS.scope.bearing -= 2) : steer(b.targetHeading - 5);
    else if (e.key === 'ArrowRight') station === 'look' ? (VIEWS.scope.bearing += 2) : steer(b.targetHeading + 5);
    else if (e.key === 'ArrowUp') b.throttle = Math.min(4, b.throttle + 1);
    else if (e.key === 'ArrowDown') b.throttle = Math.max(0, b.throttle - 1);
    else return;
    e.preventDefault(); refresh();
  });

  // --- Tafeln ---
  function sheet(title, lines, actions) {
    running = false;
    $('sheetTitle').textContent = title;
    $('sheetText').replaceChildren(...lines.map((l) => Object.assign(document.createElement('p'), { textContent: l })));
    buttons($('sheetButtons'), actions.map(([text], i) => [text, i]), (i) => { $('sheet').hidden = true; actions[i][1](); });
    $('sheet').hidden = false;
    $('sheetButtons').firstChild.focus({ preventScroll: true });
  }
  function resume() { $('menu').hidden = true; running = true; }
  function restart() {
    game = SIM.newGame(); rate = 1; VIEWS.map.follow = true; VIEWS.map.zoom = 0;
    open('sea'); say(`Tippe auf die Karte und fahr Richtung ${WORLD.islands[3].name}.`); save(); resume();
  }
  const guide = (back) => sheet('Anleitung', [
    `Ein Geleitzug umrundet ${WORLD.islands[3].name}. Erfasse seine ${WORLD.ships.length} Schiffe und kehr nach ${WORLD.harbour.name} zurück.`,
    'Karte: Tippen setzt einen Wegpunkt, Wischen verschiebt sie. Der Zeitraffer oben verkürzt lange Wege.',
    'Periskop: Wischen dreht den Blick. Halte das Fadenkreuz aus höchstens 1.800 m auf ein Schiff, bis der Balken voll ist.',
    'Das Wachboot darf dich nicht stellen. Tauche rechtzeitig, fahr langsam und zeig das Periskop nur kurz.',
    'Getaucht leert sich die Batterie, aufgetaucht lädt sie wieder.',
  ], [['Zurück', back]]);
  function finish() {
    save();
    const min = Math.round(game.time / 60), won = game.status === 'won', log = readLog();
    log.trips++;
    if (won) { log.wins++; log.best = log.best ? Math.min(log.best, min) : min; }
    write(LOG, log);
    const after = [[won ? 'Noch eine Fahrt' : 'Neu versuchen', restart], ['Hauptmenü', showMenu]];
    if (won) sheet('Geschafft!', [`Alle ${WORLD.ships.length} Schiffe erfasst und nach ${min} Minuten Bordzeit wieder in ${WORLD.harbour.name}.`], after);
    else sheet('Gestellt', [game.reason, `Erfasst: ${SIM.recordedCount(game)} von ${WORLD.ships.length}. Tipp: Bleib auf Periskoptiefe, warte gestoppt neben der Route und fahr das Periskop nur kurz aus.`], after);
  }

  // --- Haupt- und Pausenmenü ---
  let installPrompt = null;
  function showMenu() {
    running = false;
    const old = load();
    $('menuTitle').textContent = WORLD.title;
    const items = [['Neue Fahrt', () => (old
      ? sheet('Neue Fahrt?', ['Deine laufende Fahrt wird dabei ersetzt.'], [['Neu beginnen', restart], ['Abbrechen', showMenu]])
      : restart())]];
    if (old) items.unshift(['Weiterfahren', () => { game = old; rate = 1; VIEWS.map.follow = true; open('control'); resume(); }]);
    items.push(['Anleitung', () => guide(showMenu)], ['Logbuch', () => {
      const log = readLog();
      sheet('Logbuch', log.trips
        ? [`Beendete Fahrten: ${log.trips}`, `Davon geschafft: ${log.wins}`, log.best ? `Schnellste Fahrt: ${log.best} Minuten Bordzeit` : 'Noch keine Fahrt geschafft.']
        : ['Hier stehen deine Fahrten, sobald du die erste beendet hast.'], [['Zurück', showMenu]]);
    }]);
    if (installPrompt) items.push(['App installieren', async () => { const p = installPrompt; installPrompt = null; try { await p.prompt(); } catch { /* Der Browser hat abgelehnt */ } showMenu(); }]);
    buttons($('menuButtons'), items.map(([text], i) => [text, i]), (i) => items[i][1]());
    $('menu').hidden = false;
  }
  function pause() {
    save();
    sheet('Pause', ['Deine Fahrt ist gespeichert.'], [['Weiter', resume], ['Anleitung', () => guide(pause)], ['Hauptmenü', showMenu]]);
  }
  $('pause').addEventListener('click', pause);
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (!$('menu').hidden && $('sheet').hidden) showMenu(); });
  addEventListener('appinstalled', () => { installPrompt = null; if (!$('menu').hidden && $('sheet').hidden) showMenu(); });

  // --- Anzeige ---
  const menuView = $('menuView'), menuG = menuView.getContext('2d');
  let menuW = 180, menuH = 320;
  function resizeMenu() {
    const box = $('game').getBoundingClientRect(), k = Math.max(1, Math.min(Math.round(box.width / 180), Math.floor(box.height / 160)));
    menuW = Math.max(1, Math.ceil(box.width / k)); menuH = Math.max(1, Math.ceil(box.height / k));
    menuView.width = menuW; menuView.height = menuH; menuView.style.width = menuW * k + 'px'; menuView.style.height = menuH * k + 'px';
  }
  function resize() {
    const box = $('stage').getBoundingClientRect();
    scale = Math.max(1, Math.min(Math.round(box.width / 180), Math.floor(box.height / 90))) || 2;
    W = Math.max(1, Math.ceil(box.width / scale)); H = Math.max(1, Math.ceil(box.height / scale));
    view.width = W; view.height = H; view.style.width = W * scale + 'px'; view.style.height = H * scale + 'px';
  }
  const labelPool = []; let labelCount = 0;
  function label(x, y, text, cls) {
    let el = labelPool[labelCount];
    if (!el) { el = document.createElement('span'); $('labels').append(el); labelPool.push(el); }
    labelCount++;
    if (el.textContent !== text) el.textContent = text;
    el.className = cls; el.hidden = false; el.style.left = Math.round(x * scale) + 'px'; el.style.top = Math.round(y * scale) + 'px';
  }
  const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  function refresh() {
    const b = game.boat;
    press($('time'), rate); press($('tabs'), station); press($('throttle'), b.throttle); press($('depth'), b.depthOrder);
    $('tabs').children[2].textContent = SIM.isSurfaced(game) ? 'Brücke' : 'Periskop';
    set('goal', `${SIM.recordedCount(game)}/${WORLD.ships.length}`);
    $('battery').style.width = b.battery * 100 + '%';
    $('alert').style.width = game.suspicion * 100 + '%'; $('alert').className = game.suspicion >= 0.4 ? 'hot' : '';
    set('course', `Kurs ${deg(b.targetHeading)}`); $('dial').setAttribute('aria-valuenow', Math.round(b.targetHeading) % 360);
    set('speedText', `Fahrt: ${SIM.THROTTLE[b.throttle].label}, ${Math.abs(b.speed).toFixed(1).replace('.', ',')} m/s`);
    set('depthText', `Tiefe: ${Math.round(b.depth)} m`);
    let text = '';
    if (station === 'control') text = `Wasser unter dem Kiel: ${Math.max(0, Math.round(SIM.depthAt(b.x, b.y) - b.depth))} m`;
    if (station === 'sea' && !game.waypoint) text = 'Tippen setzt einen Wegpunkt';
    if (station === 'look' && SIM.canLook(game)) {
      text = `Peilung ${deg(VIEWS.scope.bearing)}`;
      const aim = game.aim;
      if (aim) text += `, ${aim.close ? SIM.defs[aim.id].name : 'Schiff'}, ${(Math.round(aim.range / 50) * 50).toLocaleString('de-DE')} m` + (game.recorded[aim.id] >= 1 ? ', erfasst' : aim.close ? '' : ', zu weit');
    }
    set('readout', text);
    if (performance.now() > messageUntil) set('message', '');
  }
  function draw() {
    const t = reduced.matches ? 0 : clock;
    if (!$('menu').hidden) return VIEWS.menu(menuG, menuW, menuH, t);
    labelCount = 0;
    VIEWS[station](g, W, H, game, t, label);
    for (let i = labelCount; i < labelPool.length; i++) labelPool[i].hidden = true;
    VIEWS.dial(dialG, game);
  }
  function advance(real) {
    clock += real;
    if (!running) return;
    const looking = station === 'look' && SIM.canLook(game);
    game.boat.scopeUp = looking && !SIM.isSurfaced(game);
    // Mit Schiffen in Sicht läuft der Blick durchs Periskop immer in Echtzeit
    if (looking && rate > 1 && game.ships.some((x) => game.contacts[x.id]?.seen)) rate = 1;
    let left = real * rate;
    while (left > 0 && running) {
      const dt = Math.min(0.25, left); left -= dt;
      const hadWaypoint = !!game.waypoint;
      for (const ev of SIM.step(game, dt, looking ? { bearing: VIEWS.scope.bearing } : null)) {
        if (ev.type === 'end') { finish(); break; }
        say(ev.text);
        if (rate > 1) { rate = 1; left = 0; }
      }
      if (hadWaypoint && !game.waypoint) tools();
    }
  }
  let last = 0;
  function frame(now) {
    const real = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    advance(real); refresh(); draw();
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe($('stage'));
  new ResizeObserver(resizeMenu).observe($('game'));
  setInterval(() => { if (running) save(); }, 5000);
  addEventListener('visibilitychange', () => { if (document.hidden && running) save(); });
  $('sheet').hidden = true; resize(); resizeMenu(); open('control'); showMenu(); refresh();
  requestAnimationFrame(frame);
  // Nur auf einer eigenen Adresse, nicht eingebettet oder als lokale Datei
  if ('serviceWorker' in navigator && window.top === window && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.NEBELSUND = { get game() { return game; }, open, advance };
})();
