// Arcade-Modus auf mehreren Handys: QR-Codes, Lobby und Abgleich der laufenden Runde.
// Ein Handy ist Gastgeber und rechnet die Runde (arena.js), die anderen schicken ihre Befehle und bekommen ihre Sicht zurück.
(function (root) {
  const { T } = I18N;
  const RATE = 15; // Stände pro Sekunde
  const SILENT = 20000; // so lange darf ein Handy schweigen, z. B. bei gesperrtem Bildschirm
  const name = (slot) => I18N.pickText(ARENA.BOATS[slot].name);

  ARENA.BOATS.forEach((b, i) => { for (const type of CRAFT.ids) ART.SHIPS[`${type}_${i}`] = ART.craft ? ART.craft(type, b.color) : ART.submarine(b.color); });
  // Der QR-Code muss auf jedem Handy aufgehen, auch wenn der Gastgeber die Android-App nutzt
  const invitePage = () => (/NebelsundApp\//.test(navigator.userAgent) ? 'https://bronkokulitschka.github.io/SHMobile/' : location.href.split(/[?#]/)[0]);
  const CHOICE = 'nebelsund-arcade-fahrzeug';
  function savedCraft() { try { const v = localStorage.getItem(CHOICE); return CRAFT.has(v) ? v : 'standard'; } catch { return 'standard'; } }

  const STYLE = 'nebelsund-arcade-stil';
  function savedStyle() { try { const v = localStorage.getItem(STYLE); return ARENA.isStyle(v) ? v : 'fast'; } catch { return 'fast'; } }

  let ui = null; // Haken in main.js: play(game), stop(), menu(), say(text), refreshTools(), hides(key)
  let room = null; // { host, me, links: Map(Platz → Leitung), players: [Plätze], crafts: { Platz: Typ }, style: Spielstil, chart: eigene Karte oder null, arena, scores }
  let game = null; // Sicht des eigenen Boots während einer Runde
  let screen = null, camera = null, wake = null;

  // --- Tafel ---
  const panel = document.createElement('section');
  panel.id = 'arcade'; panel.hidden = true; panel.setAttribute('aria-labelledby', 'arcadeTitle');
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const paragraph = (text, className = '') => el('p', { textContent: text, className });
  function show(id, title, content, actions) {
    SCENES.banner();
    screen = id;
    const box = el('div', {}, el('h1', { id: 'arcadeTitle', textContent: title }), ...content,
      el('div', { className: 'actions' }, ...actions.map(([text, act]) => { const b = el('button', { type: 'button', textContent: text }); b.addEventListener('click', act); return b; })));
    panel.replaceChildren(box); panel.hidden = false;
  }
  function hide() { panel.hidden = true; screen = null; }
  const fail = (key, back) => { stopCamera(); show('error', T('arcade'), [paragraph(T(key))], [[T('back'), back]]); };

  // --- Bildschirm anlassen ---
  async function keepAwake() {
    if (!room || wake || document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { /* nicht verfügbar */ }
  }
  document.addEventListener('visibilitychange', keepAwake);

  // --- Kamera und QR-Codes. Die beiden Bibliotheken werden erst hier geladen. ---
  const loading = {};
  function library(file) {
    return loading[file] ||= new Promise((done, failed) => {
      const s = el('script', { src: `vendor/${file}?v=${document.documentElement.dataset.version}`, onload: done, onerror: () => { delete loading[file]; failed(new Error('load')); } });
      document.head.append(s);
    });
  }
  function stopCamera() {
    if (!camera) return;
    clearTimeout(camera.timer); for (const t of camera.stream.getTracks()) t.stop();
    camera = null;
  }
  // Startet die Kamera und meldet jeden gelesenen Text. onText gibt true zurück, wenn der Code passt.
  async function startCamera(onText) {
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera');
    await library('jsqr.js');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }); } catch { throw new Error('camera'); }
    const video = el('video', { muted: true, playsInline: true, autoplay: true, srcObject: stream });
    video.setAttribute('playsinline', '');
    const mine = camera = { stream, video, timer: 0 }, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
    const read = () => {
      if (camera !== mine) return;
      const side = Math.min(video.videoWidth, video.videoHeight);
      if (side) {
        const size = canvas.width = canvas.height = Math.min(480, side);
        g.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
        const hit = jsQR(g.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' });
        if (hit && hit.data && onText(hit.data)) return;
      }
      mine.timer = setTimeout(read, 120);
    };
    video.play().catch(() => {});
    read();
    return video;
  }
  function qrCode(text) {
    const qr = qrcode(0, 'L'); qr.addData(text); qr.make();
    const n = qr.getModuleCount(), k = 6, c = el('canvas', { className: 'qr', width: (n + 8) * k, height: (n + 8) * k }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * k, (y + 4) * k, k, k);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', T('arcQr'));
    return c;
  }

  // --- Einstieg ---
  function open() {
    ui.stop();
    show('start', T('arcade'), [paragraph(T('arcIntro', { n: ARENA.RULES.players })), paragraph(T('arcIntro2')), paragraph(T('arcRules')), paragraph(T('arcStylesText'))], [[T('arcHost'), host], [T('arcJoin'), enterCode], [T('mainMenu'), quit]]);
  }
  function closeRoom() {
    stopCamera(); game = null;
    const old = room; room = null;
    if (old) { clearInterval(old.beat); old.meeting?.close(); for (const l of old.links.values()) l.close(); old.pending?.close(); }
    wake?.release().catch(() => {});
  }
  function quit() { closeRoom(); hide(); ui.menu(); }
  function newRoom(isHost) {
    closeRoom();
    const mine = room = { host: isHost, me: 0, links: new Map(), players: [0], crafts: { 0: savedCraft() }, style: savedStyle(), chart: null, arena: null, scores: null, pending: null, meeting: null, code: undefined, knocking: 0, sent: 0, last: performance.now() };
    mine.beat = setInterval(() => {
      const now = performance.now(), slept = now - mine.last > 5000; mine.last = now;
      for (const l of [...mine.links.values()]) {
        if (slept) l.lastHeard = now; // war selbst angehalten, das zählt nicht gegen die anderen
        l.send({ t: 'ping' });
        if (now - l.lastHeard > SILENT) l.close();
      }
    }, 2000);
    keepAwake();
  }

  // --- Gastgeber ---
  function host() {
    newRoom(true);
    const mine = room;
    // Der Raumcode ist die bequeme Art beizutreten. Ohne Internet bleibt der QR-Code.
    mine.meeting = MEET.host({
      onopen(code) { if (room === mine) { mine.code = code; if (screen === 'lobby') lobby(); } },
      onfail() { if (room === mine) { mine.code = null; if (screen === 'lobby') lobby(); } },
      onguest: (offer, reply) => admit(mine, offer, reply),
    });
    lobby();
  }
  // Ein Handy klopft mit dem Raumcode an
  async function admit(mine, offer, reply) {
    if (room !== mine || mine.knocking > 8) return;
    const link = NET.createLink();
    mine.knocking++;
    const settle = () => { clearTimeout(timer); mine.knocking--; }, timer = setTimeout(() => link.close(), 20000);
    link.onclose = settle;
    link.onopen = () => {
      settle(); link.onclose = () => {};
      // Absagen gehen schon über die direkte Leitung
      const why = offer.v !== NET.PROTOCOL ? 'arcVersion' : mine.arena ? 'arcBusy' : mine.players.length >= ARENA.RULES.players ? 'arcFull' : null;
      if (room !== mine) return link.close();
      if (!why) return enroll(mine, link);
      link.send({ t: 'no', why }); setTimeout(link.close, 1000);
    };
    try { await link.accept({ id: 0, sdp: offer.sdp }); reply({ sdp: link.pc.localDescription.sdp, v: NET.PROTOCOL }); } catch { link.close(); }
  }
  function enroll(mine, link) {
    const slot = ARENA.BOATS.findIndex((_, i) => !mine.players.includes(i));
    mine.players.push(slot); mine.players.sort((a, b) => a - b); mine.crafts[slot] = 'standard'; mine.links.set(slot, link);
    link.onmessage = (m) => fromGuest(slot, m);
    link.onclose = () => guestLeft(mine, slot);
    tellRoom(); if (screen === 'lobby') lobby();
  }
  // Eigenes Fahrzeug wählen. Der Gastgeber sammelt die Wahl aller Handys.
  function choose(type) {
    if (!room) return;
    try { localStorage.setItem(CHOICE, type); } catch { /* kein Speicher */ }
    room.crafts[room.me] = type;
    if (room.host) tellRoom(); else room.links.get(-1)?.send({ t: 'craft', type });
    lobby();
  }
  // Der Gastgeber bestimmt den Spielstil für alle
  function chooseStyle(style) {
    if (!room?.host) return;
    try { localStorage.setItem(STYLE, style); } catch { /* kein Speicher */ }
    room.style = style; tellRoom(); lobby();
  }
  function stylePicker() {
    const { host, style } = room, box = el('div', { className: 'styles' });
    if (host) {
      const row = el('div', { className: 'seg' }); row.setAttribute('role', 'group'); row.setAttribute('aria-label', T('arcStyle'));
      for (const id of Object.keys(ARENA.STYLES)) {
        const b = el('button', { type: 'button', textContent: T('arcStyle_' + id) });
        b.dataset.value = id; b.setAttribute('aria-pressed', String(id === style)); b.addEventListener('click', () => chooseStyle(id)); row.append(b);
      }
      box.append(paragraph(T('arcStyle')), row);
    } else box.append(paragraph(`${T('arcStyle')}: ${T('arcStyle_' + style)}`));
    box.append(paragraph(T(`arcStyle_${style}_text`, { min: Math.round(ARENA.STYLES.fast.limit / ARENA.STYLES.fast.pace / 60) })));
    return box;
  }
  function lobby() {
    if (!room || room.arena || game) return;
    const top = panel.scrollTop, focus = panel.contains(document.activeElement) ? document.activeElement.dataset.value : null;
    const { players, scores, me, crafts } = room, list = el('ul', { className: 'crew' });
    const rows = scores ? [...scores, ...players.filter((s) => !scores.some((x) => x.slot === s)).map((slot) => ({ slot }))] : players.map((slot) => ({ slot }));
    for (const { slot, score } of rows) {
      const dot = el('i'); dot.style.background = ARENA.BOATS[slot].color;
      list.append(el('li', {}, dot, PICKER.icon(crafts[slot], ARENA.BOATS[slot].color), el('span', { textContent: name(slot) + (slot === me ? ` (${T('arcYou')})` : '') }, el('small', { textContent: PICKER.name(crafts[slot]) })), el('b', { textContent: score === undefined ? '' : String(score) })));
    }
    const enough = players.length > 1, actions = [];
    if (room.host) {
      if (enough) actions.push([T(scores ? 'arcAgain' : 'arcStart'), startRound]);
      actions.push([T('arcMap', { name: mapName(room.chart) }), chooseMap]);
      if (players.length < ARENA.RULES.players) actions.push([T('arcAdd'), invite]);
    }
    actions.push([T('arcLeave'), quit]);
    const best = scores && scores.length ? scores.filter((s) => s.score === scores[0].score) : [];
    const lines = [];
    if (best.length) lines.push(paragraph(best.length > 1 || !best[0].score ? T('arcDraw') : best[0].slot === me ? T('arcYouWon') : T('arcWinner', { ship: name(best[0].slot) })));
    if (room.host && players.length < ARENA.RULES.players) lines.push(room.code
      ? el('div', { className: 'code' }, el('span', { textContent: T('arcCode') }), el('b', { textContent: room.code }))
      : paragraph(T(room.code === null ? 'arcNoCode' : 'arcCodeSoon')));
    if (room.chart || !room.host) lines.push(el('div', { className: 'chartHead' }, EDITOR.thumb(room.chart, 72), paragraph(T('arcMap', { name: mapName(room.chart) }) + (withShips(room.chart) ? '. ' + T(room.style === 'fast' ? 'arcPointsFast' : 'arcPoints', { goal: ARENA.RULES.points.goal, player: ARENA.RULES.points.player }) : ''))));
    lines.push(stylePicker(), list, paragraph(T('craftPick')), PICKER.create(CRAFT.ids, crafts[me], ARENA.BOATS[me].color, choose), paragraph(T(room.host ? (enough ? 'arcReady' : 'arcAlone') : 'arcWait')));
    show('lobby', T(scores ? 'arcOver' : 'arcLobby'), lines, actions);
    panel.scrollTop = top; if (focus) panel.querySelector(`[data-value=${focus}]`)?.focus({ preventScroll: true });
  }
  const mapName = (chart) => (!chart ? WORLD.title : room.host ? EDITOR.nameOf(chart) : T('arcOwnMap'));
  const withShips = (chart) => !!chart && chart.ships.length > 0;
  // Der Gastgeber wählt die Karte, die anderen bekommen sie geschickt
  function chooseMap() {
    const mine = room, take = (chart) => () => { if (room !== mine) return; mine.chart = chart && CHARTS.read(JSON.parse(JSON.stringify(chart))); tellRoom(); lobby(); };
    const rows = [EDITOR.row(null, WORLD.title, T('arcMapUsual'), take(null))];
    const dice = el('button', { type: 'button', className: 'chartRow', textContent: T('chRandom') }); dice.addEventListener('click', () => take(CHARTS.random(T('chRandom')))()); rows.push(dice);
    for (const id of Object.keys(REGIONS)) { const c = CHARTS.region(id); rows.push(EDITOR.row(c, EDITOR.nameOf(c), T('chCoastNote'), take(c))); }
    for (const c of EDITOR.list()) {
      const bad = CHARTS.problems(c).multi[0], b = EDITOR.row(c, EDITOR.nameOf(c), bad ? T(bad) : EDITOR.facts(c), take(c));
      b.disabled = !!bad; rows.push(b);
    }
    show('maps', T('arcMaps'), [paragraph(T('arcMapsText')), el('div', { className: 'missionList' }, ...rows)], [[T('back'), lobby]]);
  }
  const broadcast = (data) => { for (const l of room.links.values()) l.send(data); };
  // Der frei getippte Name der Karte bleibt beim Gastgeber: Zwischen Handys reist kein Text, siehe datenschutz.html
  const tellRoom = () => { const chart = room.chart && { ...room.chart, name: '' }; for (const [slot, l] of room.links) l.send({ t: 'room', you: slot, players: room.players, crafts: room.crafts, scores: room.scores, style: room.style, chart }); };

  async function invite() {
    const mine = room, id = Math.floor(Math.random() * 65536), link = NET.createLink();
    mine.pending = link;
    const back = () => { stopCamera(); if (mine.pending === link) mine.pending = null; link.close(); lobby(); };
    const current = () => room === mine && mine.pending === link;
    show('invite', T('arcAdd'), [paragraph(T('arcCamera'))], [[T('cancel'), back]]);
    try {
      await library('qrcode.js');
      // Erst die Kamera, dann die Einladung: Mit erlaubter Kamera nennt der Browser die echte Adresse im WLAN.
      const video = await startCamera((text) => {
        const answer = parse(text, 'answer');
        if (!answer || answer.id !== id) return false;
        connect(answer);
        return true;
      });
      if (!current()) return stopCamera();
      const code = await link.invite(id);
      if (!current()) return;
      show('invite', T('arcAdd'), [paragraph(T('arcInvite1')), qrCode(invitePage() + '#j=' + code), paragraph(T('arcInvite2')), video], [[T('cancel'), back]]);
      video.play().catch(() => {});
    } catch (e) { if (current()) { link.close(); mine.pending = null; fail(errorKey(e), lobby); } }

    function connect(answer) {
      stopCamera();
      show('connect', T('arcAdd'), [paragraph(T('arcConnecting'))], [[T('cancel'), back]]);
      const timer = setTimeout(() => { if (current()) { mine.pending = null; link.close(); fail('arcNoWay', lobby); } }, 20000);
      link.onclose = () => clearTimeout(timer);
      link.onopen = () => {
        clearTimeout(timer);
        if (!current()) return link.close();
        mine.pending = null;
        // Inzwischen können andere mit dem Raumcode den letzten Platz genommen haben
        if (mine.players.length >= ARENA.RULES.players) { link.onclose = () => {}; link.send({ t: 'no', why: 'arcFull' }); setTimeout(link.close, 1000); return fail('arcFull', lobby); }
        enroll(mine, link); lobby();
      };
      link.complete(answer).catch(() => { if (current()) { mine.pending = null; link.close(); fail('arcNoWay', lobby); } });
    }
  }
  function fromGuest(slot, m) {
    const a = room?.arena;
    // Während der Runde gilt die Wahl erst für die nächste
    if (m.t === 'craft' && CRAFT.has(m.type) && room?.players.includes(slot)) { room.crafts[slot] = m.type; if (!a) { tellRoom(); if (screen === 'lobby') lobby(); } }
    if (!a) return;
    if (m.t === 'order') ARENA.order(a, slot, m);
    if (m.t === 'look') ARENA.look(a, slot, m.b, m.z);
    if (m.t === 'fire') ARENA.fire(a, slot, m.b, m.r);
    if (m.t === 'bomb') ARENA.bomb(a, slot);
    if (m.t === 'plane') ARENA.plane(a, slot, m);
    if (m.t === 'sonar') ARENA.sonar(a, slot);
    if (m.t === 'mend') ARENA.mend(a, slot, m.k, m.n);
    if (m.t === 'load') ARENA.load(a, slot, m.i, m.act, m.kind);
    if (m.t === 'decoy') ARENA.decoy(a, slot);
  }
  function guestLeft(mine, slot) {
    if (room !== mine) return;
    mine.links.delete(slot); mine.players = mine.players.filter((s) => s !== slot); delete mine.crafts[slot];
    if (mine.arena) ARENA.leave(mine.arena, slot);
    // Geht der Sieger, gilt das Ergebnis nicht mehr. Sonst stünde dort fälschlich „Unentschieden“.
    if (mine.scores) { const top = mine.scores[0]; mine.scores = top && top.score && top.slot === slot ? null : mine.scores.filter((s) => s.slot !== slot); }
    tellRoom(); if (screen === 'lobby') lobby();
  }
  function startRound() {
    if (!room || room.players.length < 2) return;
    room.arena = ARENA.newArena(room.players, { crafts: room.crafts, chart: room.chart, style: room.style }); room.scores = null; room.sent = 0;
    for (const [slot, l] of room.links) l.send({ t: 'start', crafts: room.crafts, view: ARENA.viewFor(room.arena, slot) });
    begin(ARENA.viewFor(room.arena, room.me));
  }

  // --- Mitspieler ---
  function parse(text, type) {
    const code = type === 'offer' ? text.match(/#j=([\w-]+)$/)?.[1] : text.match(/^NSA:([\w-]+)$/)?.[1];
    if (!code) return null;
    try { const d = NET.decode(code); return d.type === type ? d : null; } catch (e) { if (e.message === 'version') setTimeout(() => { closeRoom(); fail('arcVersion', open); }); return null; }
  }
  const errorKey = (e) => ({ camera: 'arcNoCamera', 'no-address': 'arcNoWlan', load: 'arcLoad' }[e.message] || 'arcNoWay');
  function enterCode() {
    const input = el('input', { type: 'text', maxLength: MEET.LENGTH, autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' });
    input.setAttribute('autocapitalize', 'characters'); input.setAttribute('aria-label', T('arcCode'));
    const go = () => { const code = MEET.clean(input.value); if (code.length === MEET.LENGTH) joinCode(code); else if (input.value.trim()) fail('arcNoRoom', enterCode); else input.focus(); };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
    show('code', T('arcJoin'), [paragraph(T('arcEnter')), input], [[T('arcEnterRoom'), go], [T('arcUseQr'), scanInvite], [T('back'), open]]);
    input.focus();
  }
  async function joinCode(code) {
    newRoom(false);
    const mine = room, link = NET.createLink(), current = () => room === mine;
    mine.pending = link;
    show('answer', T('arcJoin'), [paragraph(T('arcConnecting'))], [[T('cancel'), quit]]);
    const giveUp = (key) => { if (current()) { closeRoom(); fail(key, enterCode); } };
    const timer = setTimeout(() => giveUp('arcNoWay'), 25000);
    link.onclose = () => { clearTimeout(timer); if (current()) lost(); };
    link.onmessage = (m) => fromHost(mine, m);
    link.onopen = () => { clearTimeout(timer); if (!current()) return link.close(); mine.pending = null; mine.links.set(-1, link); };
    try {
      await link.invite(0);
      const answer = await MEET.join(code, { sdp: link.pc.localDescription.sdp, v: NET.PROTOCOL });
      if (!current()) return;
      if (answer.v !== NET.PROTOCOL) return giveUp('arcVersion');
      await link.complete(answer);
    } catch (e) { giveUp({ offline: 'arcNoCode', missing: 'arcNoRoom', 'no-address': 'arcNoWlan' }[e.message] || 'arcNoWay'); }
  }
  async function scanInvite() {
    show('scan', T('arcJoin'), [paragraph(T('arcCamera'))], [[T('cancel'), () => { stopCamera(); open(); }]]);
    try {
      const video = await startCamera((text) => { const offer = parse(text, 'offer'); if (offer) join(offer); return !!offer; });
      if (screen !== 'scan') return stopCamera();
      video.className = 'big';
      show('scan', T('arcJoin'), [paragraph(T('arcScan')), video], [[T('cancel'), () => { stopCamera(); open(); }]]);
      video.play().catch(() => {});
    } catch (e) { if (screen === 'scan') fail(errorKey(e), open); }
  }
  async function join(offer) {
    const scanning = camera;
    newRoomKeepingCamera();
    const mine = room, link = NET.createLink();
    mine.pending = link;
    show('answer', T('arcJoin'), [paragraph(T('arcConnecting'))], [[T('cancel'), quit]]);
    try {
      const [code] = await Promise.all([link.accept(offer), library('qrcode.js')]);
      if (room !== mine) return;
      if (camera === scanning) stopCamera();
      link.onclose = () => { if (room === mine) lost(); };
      link.onmessage = (m) => fromHost(mine, m);
      link.onopen = () => { if (room !== mine) return link.close(); mine.pending = null; mine.links.set(-1, link); };
      show('answer', T('arcJoin'), [paragraph(T('arcAnswer')), qrCode('NSA:' + code), paragraph(T('arcSameWlan'))], [[T('cancel'), quit]]);
    } catch (e) { if (room === mine) { closeRoom(); fail(errorKey(e), open); } }
  }
  // Solange die Kamera läuft, nennt Safari die echte Adresse. Deshalb erst nach der Antwort abschalten.
  function newRoomKeepingCamera() { const c = camera; camera = null; newRoom(false); camera = c; }
  function lost() { closeRoom(); ui.stop(); fail('arcLost', quit); }
  function fromHost(mine, m) {
    if (room !== mine) return;
    if (m.t === 'room') {
      const first = !mine.joined; mine.joined = true;
      mine.me = m.you; mine.players = m.players; mine.crafts = m.crafts; mine.scores = m.scores; mine.style = ARENA.isStyle(m.style) ? m.style : 'fast'; mine.chart = CHARTS.read(m.chart);
      if (first && savedCraft() !== m.crafts[m.you]) choose(savedCraft()); else lobby();
    }
    if (m.t === 'no') { closeRoom(); return fail(m.why in I18N.TEXTS.de ? m.why : 'arcNoWay', enterCode); }
    if (m.t === 'start') { for (const slot of mine.players) ARENA.outfit(slot, m.crafts[slot]); begin(m.view); }
    if (m.t === 'view' && game && m.view.time >= game.time - 4) receive(m.view);
    if (m.t === 'news') news(m.list);
    if (m.t === 'end') { mine.scores = m.scores; endRound(); }
  }

  // --- Laufende Runde ---
  let known = '', orders = 0, lookSent = null, zoomSent = 1, lookAt = 0, heardAt = 0, handwork = {}, startedAt = 0;
  const tactic = () => game.arcade.style === 'tactic';
  const settings = ({ drive, trim, pump, mix }) => ({ drive, trim, pump, mix });
  const wishes = () => ({ ...(tactic() ? { machine: settings(game.machine), repair: game.repair } : {}), throttle: game.boat.throttle, depthOrder: game.boat.depthOrder, targetHeading: Math.round(game.boat.targetHeading * 10) / 10, waypoint: game.waypoint });
  function begin(view) {
    orders = 0; lookSent = null; lookAt = 0; handwork = {}; startedAt = view.time;
    // radio, heard, ranged, setRange: Funksprüche, notierte Peilungen, Messungen und Einstellung des Torpedos bleiben auf dem eigenen Handy
    game = { status: 'playing', chart: room.chart, radio: [], heard: [], setRange: SIM.FUSE.start, ranged: {}, ...view };
    WORLD.use(room.chart);
    heardAt = performance.now(); known = JSON.stringify(wishes());
    hide(); ui.play(game);
    SOUND.news('arcGo'); ui.say(T(tactic() ? 'arcGoTactic' : 'arcGo'));
  }
  function receive(view) {
    flush(); // eigene Eingaben zuerst abschicken, sonst überschreibt sie der ankommende Stand
    const { throttle, depthOrder, targetHeading } = game.boat, waypoint = game.waypoint, wasDown = game.arcade.down, { machine, repair } = game;
    Object.assign(game, view);
    // Der Gastgeber kennt den letzten Befehl noch nicht: eigene Wünsche weiter anzeigen
    if (view.order !== orders && !view.arcade.down) { Object.assign(game.boat, { throttle, depthOrder, targetHeading }); game.waypoint = waypoint; if (tactic()) { Object.assign(game.machine, settings(machine)); game.repair = repair; } }
    else known = JSON.stringify(wishes());
    if (wasDown && !view.arcade.down) lookSent = null; // Das neue Boot kennt die Blickrichtung noch nicht
    if (!waypoint !== !game.waypoint || !wasDown !== !view.arcade.down) ui.refreshTools();
    heardAt = performance.now();
  }
  function toHost(data) {
    if (room.host) { const { t, b, r, z } = data; if (t === 'order') ARENA.order(room.arena, room.me, data); if (t === 'look') ARENA.look(room.arena, room.me, b, z); if (t === 'fire') ARENA.fire(room.arena, room.me, b, r); if (t === 'bomb') ARENA.bomb(room.arena, room.me); if (t === 'plane') ARENA.plane(room.arena, room.me, data); if (t === 'sonar') ARENA.sonar(room.arena, room.me); if (t === 'mend') ARENA.mend(room.arena, room.me, data.k, data.n); if (t === 'load') ARENA.load(room.arena, room.me, data.i, data.act, data.kind); if (t === 'decoy') ARENA.decoy(room.arena, room.me); } else room.links.get(-1)?.send(data);
  }
  function flush() {
    for (const k of Object.keys(handwork)) { toHost({ t: 'mend', k, n: handwork[k] }); delete handwork[k]; }
    const now = JSON.stringify(wishes());
    if (now === known) return;
    known = now; toHost({ t: 'order', n: ++orders, ...JSON.parse(now) });
  }
  function news(list) {
    for (const e of list) if (e.key in I18N.TEXTS.de) { SOUND.news(e.key, e.ship); if (!ui.hides(e.key)) ui.say(T(e.key, { ship: e.ship ? I18N.pickText(SIM.defs[e.ship].name) : '' })); }
  }
  // Kurz nach dem Start kommt der Befehl über Funk, sobald die Antenne aus dem Wasser ragt
  function radio() {
    if (!tactic() || game.radio.length || game.arcade.down || game.time - startedAt < 6 || !SIM.canLook(game)) return;
    game.radio.push({ kind: 'orders', t: game.time, got: 0 }); news([{ key: 'evRadio' }]);
  }
  // Wird in jedem Bild aufgerufen. bearing: Blickrichtung oder null
  function tick(seconds, bearing, zoom) {
    if (!game || !room) return;
    flush(); radio();
    const now = performance.now(), look = bearing === null ? null : Math.round(bearing * 100) / 100;
    if ((look !== lookSent || (look !== null && zoom !== zoomSent)) && (now - lookAt > 80 || (look === null) !== (lookSent === null))) { lookSent = look; zoomSent = zoom; lookAt = now; toHost({ t: 'look', b: look, z: zoom }); }
    if (!room.host) return glide(seconds, now);
    const a = room.arena;
    ARENA.step(a, seconds);
    for (const [slot, l] of room.links) { const list = ARENA.takeEvents(a, slot); if (list.length) l.send({ t: 'news', list }); }
    news(ARENA.takeEvents(a, room.me));
    if (now - room.sent > 1000 / RATE) { room.sent = now; for (const [slot, l] of room.links) l.sendFast({ t: 'view', view: ARENA.viewFor(a, slot) }); }
    if (a.over) { room.scores = ARENA.scores(a); room.arena = null; broadcast({ t: 'end', scores: room.scores }); return endRound(); }
    receive(ARENA.viewFor(a, room.me));
  }
  // Zwischen zwei Ständen fährt alles mit Kurs und Fahrt weiter, damit das Bild nicht ruckelt
  function glide(seconds, now) {
    game.arcade.quiet = now - heardAt > 2500;
    if (now - heardAt > 400) return;
    const dt = seconds * game.arcade.pace;
    const move = (o, v, h) => { o.x += Math.sin(h * Math.PI / 180) * v * dt; o.y -= Math.cos(h * Math.PI / 180) * v * dt; };
    game.time += dt;
    move(game.boat, game.boat.speed, game.boat.heading);
    for (const s of game.ships) if (s.v && s.sunkAt === undefined) { move(s, s.v, s.heading); const c = game.contacts[s.id]; if (c?.seen) { c.x = s.x; c.y = s.y; } }
    for (const t of game.torpedoes) { move(t, SIM.TORPEDO.speed, t.heading); t.run += SIM.TORPEDO.speed * dt; }
    for (const q of game.planes) move(q, ARENA.RULES.plane.speed, q.heading);
    for (const q of game.shells) { move(q, SIM.GUN.speed, q.heading); q.run += SIM.GUN.speed * dt; }
    game.shells = game.shells.filter((q) => q.run < q.range);
  }
  // Nur der Gastgeber kann eine Runde vorzeitig beenden, beim nächsten Bild ist sie vorbei
  const endNow = () => { if (room?.arena) room.arena.over = true; };
  function endRound() { const top = room.scores?.[0]?.score; if (top) SOUND.play(room.scores.some((x) => x.slot === room.me && x.score === top) ? 'win' : 'lose'); game = null; ui.stop(); lobby(); }

  // Dauerhafter Hinweis unten im Bild
  function note() {
    if (!game) return '';
    if (game.arcade.quiet) return T('arcQuiet');
    if (game.arcade.won && game.arcade.down) return T(game.arcade.ram ? 'arcRammed' : 'arcSunk', { ship: I18N.pickText(SIM.defs[game.arcade.by].name) });
    return game.arcade.down ? T(game.arcade.ram ? 'arcRamDown' : 'arcDown', { ship: I18N.pickText(SIM.defs[game.arcade.by].name), n: game.arcade.down }) : '';
  }
  const fire = (bearing) => { if (game && !game.arcade.down) toHost({ t: 'fire', b: bearing, ...(tactic() ? { r: game.setRange } : {}) }); };

  const bomb = () => { if (game && !game.arcade.down && game.bombs && !game.bombReload) toHost({ t: 'bomb' }); };
  const plane = ({ x, y }) => { if (game && !game.arcade.down && game.planeReady) toHost({ t: 'plane', x, y }); };
  const sonar = () => { if (game && !game.arcade.down && !game.arcade.sonar) { SOUND.play('ping'); toHost({ t: 'sonar' }); } };

  // Handgriffe im Maschinenraum, gesammelt bis zum nächsten Bild
  const mend = (k, n) => { if (game && !game.arcade.down) handwork[k] = (handwork[k] || 0) + n; };
  // Handgriff im Torpedoraum oder Wahl des Rohrs, gleich abgeschickt: Der Schuss danach soll schon das neue Rohr nehmen
  const load = (i, act, kind) => { if (game && !game.arcade.down) toHost({ t: 'load', i, act, kind }); };
  const decoy = () => { if (game && !game.arcade.down) toHost({ t: 'decoy' }); };

  function init(hooks) {
    ui = hooks;
    document.getElementById('game').append(panel);
    const fromLink = () => {
      if (!location.hash.startsWith('#j=')) return;
      const offer = parse(location.hash, 'offer');
      history.replaceState(null, '', location.pathname + location.search);
      ui.stop();
      if (offer) join(offer); else fail('arcBadCode', open);
    };
    addEventListener('hashchange', fromLink);
    addEventListener('pagehide', closeRoom);
    fromLink();
  }
  root.ARCADE = { init, open, quit, endNow, tick, fire, bomb, plane, sonar, mend, load, decoy, note, get room() { return room; } };
})(globalThis);
