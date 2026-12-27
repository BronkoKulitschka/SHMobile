// Karteneditor: eigene Karten verwalten, Land und Schiffe setzen, Karten solo starten.
// Aufbau und Prüfung einer Karte stehen in charts.js. main.js übergibt in create(), was der Editor vom Spiel braucht.
(function (root) {
  const { T, pickText } = I18N, { C } = ART;
  const STORE = 'nebelsund-karten', UNDO = 60, TOUCH = 24; // TOUCH: so nah (CSS-Pixel) muss ein Tippen an einem Schiff sein
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const button = (text, act, props = {}) => { const b = el('button', { type: 'button', textContent: text, ...props }); b.addEventListener('click', act); return b; };

  // --- Speicher ---
  let charts = null;
  function list() {
    if (!charts) { try { charts = CHARTS.readAll(JSON.parse(localStorage.getItem(STORE))); } catch { charts = []; } }
    return charts;
  }
  function store() { try { localStorage.setItem(STORE, JSON.stringify(list())); return true; } catch { return false; } }
  const nameOf = (chart) => chart.name || (chart.coast ? pickText(REGIONS[chart.coast].name) : T('chUnnamed'));

  // Kleines Bild der Karte
  function thumb(chart, size = 72) {
    const c = el('canvas', { width: size, height: size, className: 'chartThumb' }), g = c.getContext('2d'), k = size / WORLD.size;
    c.setAttribute('aria-hidden', 'true');
    const dot = (p, color, w = 3) => { g.fillStyle = color; g.fillRect(Math.round(p.x * k - w / 2), Math.round(p.y * k - w / 2), w, w); };
    // Reine Seegebiete zeichnet die Umrisslinie. Das spart in langen Listen das Tiefenraster.
    const plain = !!chart?.coast && !chart.islands.length;
    if (plain) {
      const land = new Path2D(); for (const ring of COAST.outline(chart.coast)) { ring.forEach(([x, y], i) => land[i ? 'lineTo' : 'moveTo'](x * k, y * k)); land.closePath(); }
      g.fillStyle = C.paper; g.fillRect(0, 0, size, size); g.strokeStyle = C.paper2; g.lineWidth = 170 * k; g.stroke(land); g.fillStyle = C.land; g.fill(land, 'evenodd');
      dot(chart.harbour, C.red, 5); dot(chart.harbour, C.paper, 1);
      for (const s of chart.ships) dot(s, SIM.isEscort(s.id) ? C.red : C.sea2);
      return c;
    }
    CHARTS.on(chart, () => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const d = SIM.depthAt((x + 0.5) / k, (y + 0.5) / k); g.fillStyle = d < 0 ? C.land : d < 14 ? C.paper2 : C.paper; g.fillRect(x, y, 1, 1); }
      dot(WORLD.harbour, C.red, 5); dot(WORLD.harbour, C.paper, 1);
      for (const s of chart ? chart.ships : []) dot(s, SIM.isEscort(s.id) ? C.red : C.sea2);
    });
    return c;
  }
  // Knopf mit Bild, Name und Zusatz, auch für die Arcade-Lobby
  function row(chart, title, note, act) {
    const b = button('', act); b.className = 'chartRow';
    b.append(thumb(chart, 48), el('span', { textContent: title }, el('small', { textContent: note })));
    return b;
  }
  const facts = (chart) => T(chart.coast ? 'chFactsCoast' : 'chFacts', { land: chart.islands.length, ships: chart.ships.length });

  function create(ui) {
    const { sheet, showMenu } = ui;

    // --- Tafeln ---
    function workshop() {
      const all = list(), box = el('div', { className: 'missionList' }, ...all.map((c) => row(c, nameOf(c), facts(c), () => detail(c))));
      sheet(T('editor'), [T('chIntro'), box], [...(all.length < CHARTS.LIMITS.charts ? [[T('chNew'), newChart]] : []), [T('mainMenu'), showMenu]]);
    }
    function newChart() {
      const add = (make) => () => { const c = make(T('chNumber', { n: list().length + 1 })); list().unshift(c); store(); edit(c); };
      sheet(T('chNew'), [T('chNewText')], [[T('chRandom'), add(CHARTS.random)], [T('chCoast'), pickCoast], [T('chBlank'), add(CHARTS.blank)], [T('chClassic', { name: WORLD.title }), add(CHARTS.classic)], [T('back'), workshop]]);
    }
    // Echte Küste als Vorlage
    function pickCoast() {
      const rows = Object.keys(REGIONS).map((id) => { const c = CHARTS.region(id); return row(c, nameOf(c), REGIONS[id].harbour.name, () => { const made = CHARTS.template(id, nameOf(c)); list().unshift(made); store(); edit(made); }); });
      sheet(T('chCoast'), [T('chCoastText'), el('div', { className: 'missionList' }, ...rows)], [[T('back'), newChart]]);
    }
    function detail(chart) {
      const p = CHARTS.problems(chart), here = () => detail(chart), goal = CHARTS.goalOf(chart);
      const warn = [...new Set([...p.solo, ...p.multi])].map((k) => el('p', { className: 'order', textContent: '! ' + T(k) }));
      const lines = [el('div', { className: 'chartHead' }, thumb(chart, 120), el('p', { textContent: `${facts(chart)}. ${T('chTime' + chart.time)}${chart.fog ? ', ' + T('chFog') : ''}.` })), ...warn];
      if (!p.solo.length) lines.push(goal === 1 ? T('goal_sink1') : T('goal_sink', { n: goal }));
      if (!p.multi.length) lines.push(T('chArcade'));
      const full = list().length >= CHARTS.LIMITS.charts;
      sheet(nameOf(chart), lines, [
        ...(p.solo.length ? [] : [[T('chSolo'), () => play(chart, here)]]), [T('chEdit'), () => edit(chart)],
        ...(full ? [] : [[T('chCopy'), () => { const c = CHARTS.read({ ...JSON.parse(JSON.stringify(chart)), id: null, name: T('chCopyOf', { name: nameOf(chart) }) }); list().unshift(c); store(); detail(c); }]]),
        [T('chDelete'), () => sheet(T('chDeleteTitle'), [nameOf(chart)], [[T('chDelete'), () => { charts = list().filter((c) => c !== chart); store(); workshop(); }], [T('cancel'), here]])],
        [T('back'), workshop]]);
    }
    const play = (chart, back) => ui.guarded(() => ui.chooseBoat(CHARTS.toPlan(chart), back), back);
    // Nach einer Fahrt zurück zur Karte. Sie kann inzwischen geändert oder gelöscht sein.
    function after(plan) { const c = list().find((x) => x.id === plan.chart.id); if (c) detail(c); else workshop(); }

    // --- Editor ---
    const canvas = el('canvas'), g = canvas.getContext('2d'), labels = el('div', { className: 'labels' }), hint = el('p', { className: 'hint' }), zoom = el('div', { className: 'zoom' });
    const name = el('input', { type: 'text', maxLength: CHARTS.LIMITS.name, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }), undoButton = button('', undo), doneButton = button('', done);
    const stage = el('div', { className: 'edStage' }, canvas, labels, zoom, hint), tabs = el('div', { className: 'seg' }), options = el('div', { className: 'options' });
    const panel = el('section', { id: 'editor', hidden: true }, el('div', { className: 'edHead' }, name, undoButton, doneButton), stage, tabs, options);
    document.getElementById('game').append(panel);
    hint.setAttribute('role', 'status'); canvas.setAttribute('role', 'img');

    const TOOLS = ['land', 'ship', 'harbour', 'zone', 'rules'];
    let chart = null, tool = 'land', selected = null, routing = false, next = null, past = [], legs = new Map(), notice = '', ghost = null, scale = 1, W = 360, H = 360;
    // selected: { kind: 'land', seed } oder { kind: 'ship', id }. So bleibt die Auswahl nach „Rückgängig“ gültig.
    const thing = (s = selected) => (!s ? null : s.kind === 'land' ? chart.islands.find((i) => i.seed === s.seed) : chart.ships.find((x) => x.id === s.id)) || null;
    const free = () => CHARTS.SHIPS.filter((id) => !chart.ships.some((s) => s.id === id));

    function edit(c) {
      chart = c; tool = 'land'; selected = null; routing = false; past = []; notice = ''; ghost = null; next = free()[0] || null;
      panel.hidden = false; name.value = c.name; name.setAttribute('aria-label', T('chName')); name.placeholder = T('chUnnamed');
      undoButton.textContent = T('chUndo'); doneButton.textContent = T('chDone'); canvas.setAttribute('aria-label', T('editor'));
      zoom.replaceChildren(button('+', () => zoomBy(1), { ariaLabel: T('zoomIn') }), button('−', () => zoomBy(-1), { ariaLabel: T('zoomOut') }));
      Object.assign(VIEWS.map, { x: 5000, y: 5000, zoom: 0, follow: false });
      WORLD.use(chart); resize(); changed(); show();
    }
    function done() {
      name.blur(); // Ein noch offener Name wird dabei übernommen
      const c = chart; panel.hidden = true; chart = null;
      detail(c);
    }
    const zoomBy = (n) => { VIEWS.map.zoom = SIM.clamp(VIEWS.map.zoom + n, 0, 2); };

    // Jede Änderung läuft hier durch: merken für „Rückgängig“, zeichnen, speichern. land: geänderte Inseln, vorher und nachher
    function commit(change, land = null) {
      past.push(JSON.stringify(chart)); if (past.length > UNDO) past.shift();
      notice = ''; change(); changed(land); show();
    }
    function changed(land = null) {
      WORLD.use(chart, true);
      if (land) VIEWS.landChanged(land);
      legs = new Map(chart.ships.map((s) => {
        const route = CHARTS.groupOf(s), points = (route.loop ? [...route.route, route.route[0]] : route.route.slice(0, 1)).map(([x, y]) => ({ x, y }));
        return [s.id, { ok: SIM.depthAt(s.x, s.y) >= 8, parts: points.slice(1).map((p, i) => ({ a: points[i], b: p, ok: CHARTS.legClear(points[i], p) })) }];
      }));
      if (!store()) notice = T('chNotSaved');
    }
    function undo() {
      if (!past.length) return;
      const old = CHARTS.read(JSON.parse(past.pop())), i = list().indexOf(chart);
      list()[i] = chart = old; name.value = old.name; notice = '';
      if (!thing()) { selected = null; routing = false; }
      if (!free().includes(next)) next = free()[0] || null;
      changed(); show();
    }
    name.addEventListener('change', () => { if (!chart) return; const v = CHARTS.cleanName(name.value); name.value = v; if (v !== chart?.name) commit(() => { chart.name = v; }); });
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); });

    // --- Knöpfe ---
    function pick(to) { tool = to; selected = null; routing = false; notice = ''; show(); }
    function show() {
      undoButton.disabled = !past.length;
      tabs.replaceChildren(...TOOLS.map((t) => { const b = button(T('chTool_' + t), () => pick(t)); b.setAttribute('aria-pressed', String(t === tool)); return b; }));
      const o = thing(), at = options.scrollLeft, items = [];
      let text = '';
      const toggle = (label, on, act) => { const b = button(label, act); b.setAttribute('aria-pressed', String(on)); return b; };
      if (o && selected.kind === 'land') {
        const size = (k) => () => { const before = { ...o }, r = Math.round(SIM.clamp(o.r * k, ...CHARTS.LIMITS.r)); if (r !== o.r) commit(() => { o.r = r; }, [before, { ...o, r }]); };
        items.push(button(T('chSmaller'), size(1 / 1.2)), button(T('chBigger'), size(1.2)),
          button(T('chShape'), () => commit(() => { o.seed = selected.seed = CHARTS.nextSeed(chart); }, [{ ...o }])),
          button(T('chRemove'), () => { const gone = [{ ...o }]; commit(() => { chart.islands = chart.islands.filter((i) => i !== o); selected = null; }, gone); }));
        text = T('chHintIsland');
      } else if (o) {
        items.push(toggle(T('chRoute'), routing, () => { routing = !routing; notice = ''; show(); }));
        if (o.path.length) items.push(button(T('chAnchor'), () => commit(() => { o.path = []; routing = false; })));
        items.push(button(T('chRemove'), () => commit(() => { chart.ships = chart.ships.filter((s) => s !== o); next = o.id; selected = null; routing = false; })));
        text = T(routing ? 'chHintRoute' : legs.get(o.id).ok && legs.get(o.id).parts.every((p) => p.ok) ? 'chHintShip' : 'chShipLand', { ship: pickText(SIM.defs[o.id].name) });
      } else if (tool === 'ship') {
        items.push(...free().map((id) => { const b = toggle(pickText(SIM.defs[id].name), id === next, () => { next = id; notice = ''; show(); }); if (SIM.isEscort(id)) b.className = 'guard'; return b; }));
        text = T(next ? 'chHintShips' : 'chAllShips');
      } else if (tool === 'rules') {
        const count = CHARTS.cargoOf(chart).length;
        items.push(button(T('chGoal', { n: CHARTS.goalOf(chart) }), () => commit(() => { chart.goal = CHARTS.goalOf(chart) % Math.max(1, count) + 1; }), { disabled: count < 2 }),
          button(T('chTime' + chart.time), () => commit(() => { chart.time = (chart.time + 1) % CHARTS.TIMES.length; })),
          toggle(T('chFog'), chart.fog, () => commit(() => { chart.fog = !chart.fog; })));
        text = T('chHintRules');
      } else text = T({ land: 'chHintLand', harbour: 'chHintHarbour', zone: 'chHintZone' }[tool]);
      options.replaceChildren(...items); options.scrollLeft = at;
      hint.textContent = notice || text;
    }
    const refuse = (key) => { notice = T(key); show(); };

    // --- Tippen und Ziehen ---
    // Nur das Ausgewählte lässt sich ziehen, sonst verschiebt Wischen die Karte.
    const place = (e) => { const box = canvas.getBoundingClientRect(); return VIEWS.unproject((e.clientX - box.left) / scale, (e.clientY - box.top) / scale, W, H); };
    const reach = () => TOUCH / scale / VIEWS.mapScale(W, H);
    function hit(p) {
      const ship = chart.ships.map((s) => ({ id: s.id, d: SIM.dist(s, p) })).sort((a, b) => a.d - b.d)[0];
      if (ship && ship.d < reach()) return { kind: 'ship', id: ship.id };
      if (tool !== 'land') return null;
      // Bei überlappenden Inseln gewinnt die, deren Mitte näher liegt
      const isle = chart.islands.map((i) => ({ i, d: SIM.dist(i, p) })).filter(({ i, d }) => d < Math.max(i.r, reach())).sort((a, b) => a.d / a.i.r - b.d / b.i.r)[0];
      return isle ? { kind: 'land', seed: isle.i.seed } : null;
    }
    const same = (a, b) => !!a && !!b && a.kind === b.kind && a.id === b.id && a.seed === b.seed;
    function tap(p) {
      const at = { x: CHARTS.inside(p.x), y: CHARTS.inside(p.y) };
      if (tool === 'harbour') { if (SIM.depthAt(at.x, at.y) < 15) return refuse('noWater'); return commit(() => { chart.harbour = at; }); }
      if (tool === 'zone') return commit(() => { chart.zone = { x: CHARTS.inZone(p.x), y: CHARTS.inZone(p.y) }; });
      if (tool === 'rules') return;
      const o = thing(), found = hit(p);
      if (routing && o) {
        if (same(found, selected)) { routing = false; return show(); }
        const last = o.path.length ? { x: o.path[o.path.length - 1][0], y: o.path[o.path.length - 1][1] } : o;
        if (o.path.length >= CHARTS.LIMITS.path) return refuse('chPathFull');
        if (!CHARTS.legClear(last, at)) return refuse('chPathLand');
        return commit(() => { o.path.push([at.x, at.y]); });
      }
      if (found) { selected = same(found, selected) ? null : found; if (selected) tool = selected.kind; notice = ''; return show(); }
      if (tool === 'land') {
        if (chart.islands.length >= CHARTS.LIMITS.islands) return refuse('chLandFull');
        const isle = { ...at, r: 500, seed: CHARTS.nextSeed(chart) };
        return commit(() => { chart.islands.push(isle); selected = { kind: 'land', seed: isle.seed }; }, [isle]);
      }
      if (selected) { selected = null; return show(); }
      if (!next) return refuse('chAllShips');
      if (SIM.depthAt(at.x, at.y) < 8) return refuse('noWater');
      commit(() => { chart.ships.push({ id: next, ...at, path: [] }); selected = { kind: 'ship', id: next }; next = free()[0] || null; });
    }
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      canvas.setPointerCapture(e.pointerId);
      const p = place(e), o = thing();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, grab: o && !routing && same(hit(p), selected) ? { x: o.x - p.x, y: o.y - p.y } : null };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
      if (drag.moved <= 8) return;
      if (drag.grab) { const p = place(e); ghost = { x: CHARTS.inside(p.x + drag.grab.x), y: CHARTS.inside(p.y + drag.grab.y) }; return; }
      const k = VIEWS.mapScale(W, H) * scale; VIEWS.map.x -= dx / k; VIEWS.map.y -= dy / k;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const tapped = drag.moved <= 8, to = ghost, o = thing(); drag = null; ghost = null;
      if (!chart) return;
      if (tapped) return tap(place(e));
      if (!to || !o) return;
      if (selected.kind === 'land') return commit(() => Object.assign(o, to), [{ ...o }, { ...o, ...to }]);
      if (SIM.depthAt(to.x, to.y) < 8) return refuse('noWater');
      commit(() => Object.assign(o, to));
    });
    canvas.addEventListener('pointercancel', () => { drag = null; ghost = null; });

    // --- Zeichnen ---
    function resize() {
      const box = stage.getBoundingClientRect(); if (!box.width) return;
      scale = ui.pixelSize(box, 180); W = Math.max(1, Math.ceil(box.width / scale)); H = Math.max(1, Math.ceil(box.height / scale));
      canvas.width = W; canvas.height = H; canvas.style.width = W * scale + 'px'; canvas.style.height = H * scale + 'px';
    }
    new ResizeObserver(resize).observe(stage);
    let used = 0;
    function label(x, y, text, cls) {
      const s = labels.children[used++] || labels.appendChild(el('span'));
      if (s.textContent !== text) s.textContent = text;
      s.className = cls; s.hidden = false; s.style.left = Math.round(x * scale) + 'px'; s.style.top = Math.round(y * scale) + 'px';
    }
    function coast(i, color) {
      const k = VIEWS.mapScale(W, H), c = VIEWS.project(i, W, H);
      for (let a = 0; a < 360; a += 3) { const t = (a * Math.PI) / 180, r = SIM.coastRadius(i, t) * k; ART.rect(g, c.x + Math.cos(t) * r - 1, c.y + Math.sin(t) * r - 1, 2, 2, color); }
    }
    // Wird in jedem Bild aufgerufen, solange der Editor offen ist
    function frame() {
      WORLD.use(chart); used = 0;
      VIEWS.paper(g, W, H, label, 60);
      const o = thing(), size = VIEWS.map.zoom * 2 + 7;
      if (o && selected.kind === 'land') coast(ghost ? { ...o, ...ghost } : o, C.red);
      if (tool === 'zone') {
        const z = VIEWS.project(chart.zone, W, H), k = VIEWS.mapScale(W, H);
        VIEWS.ring(g, z.x, z.y, ARENA.RULES.zone.r * k, C.red, 1.5, 2); VIEWS.ring(g, z.x, z.y, ARENA.RULES.duel.r * k, C.red, 4, 1); label(z.x, z.y, T('chZone'), 'paper mark');
      }
      for (const s of chart.ships) {
        const mine = s === o, way = legs.get(s.id), p = VIEWS.project(mine && ghost ? ghost : s, W, H), guard = SIM.isEscort(s.id);
        for (const q of way.parts) { const a = VIEWS.project(q.a, W, H), b = VIEWS.project(q.b, W, H); ART.line(g, a.x, a.y, b.x, b.y, q.ok ? (guard ? C.red : C.sea2) : '#e0301e', mine ? 3 : 5, q.ok && !mine ? 1 : 2); }
        if (mine) s.path.forEach((q) => { const w = VIEWS.project({ x: q[0], y: q[1] }, W, H); ART.disc(g, w.x, w.y, 4, C.ink); ART.disc(g, w.x, w.y, 3, C.lamp); });
        VIEWS.marker(g, p.x, p.y, s.path.length ? SIM.bearing(s, { x: s.path[0][0], y: s.path[0][1] }) : 270, way.ok ? (guard ? C.red : C.sea2) : '#e0301e', size, C.paper);
        if (mine) VIEWS.ring(g, p.x, p.y, size + 6, C.ink, 15, 2);
        if (mine || VIEWS.map.zoom) label(p.x, p.y - size - 12, pickText(SIM.defs[s.id].short), 'paper' + (guard ? ' mark' : ''));
      }
      for (let i = used; i < labels.children.length; i++) labels.children[i].hidden = true;
    }
    return { workshop, after, frame, done, get open() { return !!chart; } };
  }
  root.EDITOR = { create, list, thumb, row, facts, nameOf };
})(globalThis);
