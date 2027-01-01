// Kartentisch: Tischplatte, Lampe, Ablagen und die Navigationswerkzeuge.
// Das Spiel nennt nur Peilungen. Linien zieht der Spieler selbst, und den Kurs liest er am Winkelmesser ab.
// Orte stehen in Metern auf der Karte, alles mit Endung px in Bildpunkten.
(function (root) {
  const RAD = Math.PI / 180, ARM = 150, DISC = 62, LENS = 36, SNAP = 13, LINE = 11, TOUCH = 34, MAX_MARKS = 14;
  const C = () => ART.C, HELD = '#1f7a3d'; // HELD: eingerastet
  // tool: Werkzeug in der Hand. angle: Winkelmesser (at: Mitte, a: Richtung des Lineals, onBoat: liegt am Boot an und fährt mit). span: Spitzen des Zirkels
  const hand = { tool: null, angle: null, span: null };
  let owner = null, grab = null;

  // Was mit Bleistift auf der Karte steht, gehört zur Fahrt und wird mit ihr gespeichert.
  // lines: { x, y, a }, crosses: { x, y, t }, t nur bei Kreuzen vom Zirkel. fixes: eigener Ort bei der letzten Peilung am Horchgerät (hydro),
  // Sichtung (sight) und Entfernungsmessung (range)
  function sheetOf(s) {
    const q = s.table;
    if (!q || !Array.isArray(q.lines) || !Array.isArray(q.crosses) || !q.fixes || !q.sights) s.table = { lines: [], crosses: [], fixes: {}, sights: {} };
    return s.table;
  }
  function follow(s) {
    if (owner !== s) { owner = s; grab = null; Object.assign(hand, { tool: null, angle: null, span: null }); }
    const q = sheetOf(s), here = { x: s.boat.x, y: s.boat.y };
    const heard = s.heard?.at(-1);
    if (heard) q.fixes.hydro = { x: heard.x, y: heard.y, t: heard.t };
    for (const ship of s.ships) {
      if (!s.contacts[ship.id]?.seen || ship.sunkAt !== undefined) continue;
      q.sights[ship.id] = { a: SIM.bearing(here, ship), t: s.time };
      q.fixes.sight = { ...here, t: s.time };
    }
    const last = Object.values(s.ranged || {}).sort((a, b) => b.t - a.t)[0];
    if (last) q.fixes.range = { x: last.x, y: last.y, t: last.t };
    if (hand.angle?.onBoat) hand.angle.at = here;
    return q;
  }

  // Meldezettel: selbst notierte Horchpeilungen und Sichtungen, dazu gemessene Entfernungen. Eintragen muss sie der Spieler
  function notes(s) {
    const q = follow(s), T = I18N.T, deg = (a) => String(Math.round(SIM.norm(a)) % 360).padStart(3, '0') + '°', min = (t) => Math.floor((s.time - t) / 60), out = [];
    for (const n of (s.heard || []).filter((q) => s.time - q.t < 900).slice(-3).reverse()) out.push(T(n.fast ? 'noteFast' : 'noteHeard', { a: deg(n.a), n: min(n.t) }));
    const near = s.ships.filter((x) => x.sunkAt === undefined).sort((a, b) => SIM.isEscort(b.id) - SIM.isEscort(a.id) || SIM.dist(a, s.boat) - SIM.dist(b, s.boat));
    for (const ship of near) {
      const seen = q.sights[ship.id], far = s.ranged?.[ship.id];
      if (far && s.time - far.t < 600) out.push(T('noteRange', { ship: SHIPBOOK.nameOf(s, ship.id, 'note'), a: deg(far.a), r: I18N.number(far.r), n: min(far.t) }));
      else if (seen && s.time - seen.t < 600) out.push(T('noteSeen', { ship: SIM.hidden(s) ? SHIPBOOK.nameOf(s, ship.id, 'note') : T('fixSight'), a: deg(seen.a), n: min(seen.t) }));
    }
    return out.slice(0, 5);
  }

  // --- Messen ---
  // Schnittpunkt zweier Bleistiftlinien, null wenn sie sich nicht treffen
  function meet(p, q) {
    const ax = Math.sin(p.a * RAD), ay = -Math.cos(p.a * RAD), bx = Math.sin(q.a * RAD), by = -Math.cos(q.a * RAD), det = ax * by - ay * bx;
    if (Math.abs(det) < 0.03) return null;
    const dx = q.x - p.x, dy = q.y - p.y, u = (dx * by - dy * bx) / det, v = (dx * ay - dy * ax) / det;
    return u >= 0 && v >= 0 ? { x: p.x + ax * u, y: p.y + ay * u } : null;
  }
  // Ende einer Linie am Kartenrand
  function edge(l) {
    const dx = Math.sin(l.a * RAD), dy = -Math.cos(l.a * RAD);
    const reach = (at, d) => (Math.abs(d) < 1e-9 ? Infinity : ((d > 0 ? WORLD.size : 0) - at) / d), n = Math.max(0, Math.min(reach(l.x, dx), reach(l.y, dy)));
    return { x: l.x + dx * n, y: l.y + dy * n };
  }
  // Punkte, an denen Werkzeuge einrasten
  function anchors(s) {
    const q = sheetOf(s), list = [{ x: s.boat.x, y: s.boat.y, boat: true }, ...q.crosses, ...Object.values(q.fixes), WORLD.harbour];
    for (const o of s.plan?.goals || []) if (o.type === 'visit') list.push(o);
    if (s.drill) list.push(...(SIM.drillOf(s).buoys || []));
    q.lines.forEach((a, i) => q.lines.slice(i + 1).forEach((b) => { const p = meet(a, b); if (p) list.push(p); }));
    return list;
  }
  // Punkt in Reichweite, sonst die Stelle selbst. far: Reichweite in Bildpunkten
  function snap(s, p, k, reach = SNAP) {
    let best = null, far = reach / k;
    for (const o of anchors(s)) { const d = SIM.dist(o, p); if (d < far) { far = d; best = o; } }
    return best ? { x: best.x, y: best.y, boat: !!best.boat, on: `${Math.round(best.x)}/${Math.round(best.y)}` } : { x: SIM.clamp(p.x, 0, WORLD.size), y: SIM.clamp(p.y, 0, WORLD.size), boat: false, on: null };
  }
  // Nächste Bleistiftlinie in Reichweite, sonst null. along: Meter vom Anfang der Linie bis zur Stelle neben p
  function nearLine(s, p, k, reach) {
    let best = null, far = reach / k;
    for (const l of sheetOf(s).lines) {
      const ux = Math.sin(l.a * RAD), uy = -Math.cos(l.a * RAD), along = Math.max(0, (p.x - l.x) * ux + (p.y - l.y) * uy), d = Math.hypot(p.x - l.x - ux * along, p.y - l.y - uy * along);
      if (d < far) { far = d; best = { l, along, at: (m) => ({ x: l.x + ux * m, y: l.y + uy * m }) }; }
    }
    return best;
  }
  // Wo ein Werkzeug einrastet: an Punkten, sonst auf einer Bleistiftlinie. held: woran es gerade hängt. Dort hält es etwas fester,
  // damit ein zittriger Finger es nicht gleich wieder losreißt. on: Name der Stelle oder null, line: die Linie
  function settle(s, p, k, held) {
    const onLine = held === 'line', q = snap(s, p, k, held && !onLine ? SNAP * 1.3 : SNAP); if (q.on) return q;
    const n = nearLine(s, p, k, onLine ? LINE * 1.5 : LINE);
    return n ? { ...n.at(n.along), boat: false, on: 'line', line: n.l, near: n } : q;
  }
  // Raste des Zirkels in Metern: 50, weit herausgezoomt gröber, damit man sie noch einzeln spürt
  const grid = (k) => [50, 100, 200].find((m) => m * k >= 3) || 500;
  // Wohin Spitze i kommt, wenn der Finger sie nach p führt. Auf einer Linie durch die andere Spitze rastet sie alle 50 m ein,
  // im Freien rastet die Öffnung. now: Öffnung bis jetzt in Metern, fehlt beim Tippen
  function spanTip(s, p, k, i, held, now, open = OPEN) {
    const q = settle(s, p, k, held), from = hand.span[1 - i], notch = (free, size) => { const to = now === undefined ? DETENT.near(free, size) : DETENT.step(now, free, size); return to * k > open ? free : to; };
    if (q.on && q.on !== 'line') return q;
    if (!q.on) { const d = SIM.dist(from, q), u = d * k > open || !d ? 1 : notch(d, grid(k)) / d; return { ...q, x: from.x + (q.x - from.x) * u, y: from.y + (q.y - from.y) * u }; }
    const { l, along, at } = q.near, on = (from.x - l.x) * Math.sin(l.a * RAD) - (from.y - l.y) * Math.cos(l.a * RAD);
    if (SIM.dist(from, at(on)) > 1) return q; // Die Linie geht nicht durch die andere Spitze
    const side = along < on ? -1 : 1, way = on + side * notch(Math.abs(along - on), 50);
    return way < 0 ? q : { ...q, ...at(way) };
  }

  // Nimmt ein Werkzeug von der Ablage oder legt es zurück. Liefert den Schlüssel eines Hinweises oder null.
  function take(s, name, W, H) {
    const q = follow(s), k = VIEWS.mapScale(W, H);
    if (name === 'pencil' && hand.tool === 'angle') { // Strich am angelegten Lineal
      const { at, a } = hand.angle;
      q.lines.push({ x: at.x, y: at.y, a }); if (q.lines.length > MAX_MARKS) q.lines.shift();
      return null;
    }
    if (name === 'pencil' && hand.tool === 'span') { // Kreuz an der zweiten Zirkelspitze, mit Uhrzeit
      q.crosses.push({ ...hand.span[1], t: s.time }); if (q.crosses.length > MAX_MARKS) q.crosses.shift();
      return 'spanMarked';
    }
    if (hand.tool === name) { hand.tool = null; return null; }
    hand.tool = name; grab = null;
    const b = VIEWS.project(s.boat, W, H), visible = b.x > 0 && b.x < W && b.y > 0 && b.y < H, at = visible ? { x: s.boat.x, y: s.boat.y } : VIEWS.unproject(W / 2, H / 2, W, H);
    if (name === 'angle') hand.angle = { at, a: hand.angle?.a ?? 45, onBoat: visible };
    if (name === 'span') hand.span = [at, { x: at.x + (at.x < WORLD.size / 2 ? 80 : -80) / k, y: at.y }];
    return { angle: 'angleHint', span: 'spanHint', pencil: 'pencilHint', eraser: 'eraserHint' }[name];
  }
  // Abstand eines Punktes zu einer Strecke
  function off(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, u = SIM.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p.x - a.x - dx * u, p.y - a.y - dy * u);
  }
  // Der Zirkel hat feste Schenkel und geht nur bis OPEN Bildpunkte auf. Zoomt man danach heran, wird er als Ganzes größer (size).
  const LEG = 110, OPEN = 200;
  // Gelenk über den Spitzen a und b
  function hinge(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), size = Math.max(1, d / OPEN), leg = LEG * size, up = Math.sqrt(leg * leg - d * d / 4), side = b.x < a.x ? -1 : 1;
    return d < 1 ? { x: a.x, y: a.y - leg, size } : { size, x: (a.x + b.x) / 2 + ((b.y - a.y) / d) * up * side, y: (a.y + b.y) / 2 - ((b.x - a.x) / d) * up * side };
  }
  // Setzt Spitze i, höchstens so weit weg, wie der Zirkel aufgeht. Liefert einen Hinweis, wenn er am Anschlag ist.
  function setTip(i, q, k, open = OPEN) {
    const o = hand.span[1 - i], d = SIM.dist(o, q) * k, u = Math.min(1, open / (d || 1));
    hand.span[i] = { x: o.x + (q.x - o.x) * u, y: o.y + (q.y - o.y) * u };
    return u < 1 ? 'spanFull' : null;
  }
  const toward = (from, p) => SIM.norm(Math.atan2(p.x - from.x, from.y - p.y) / RAD);

  // Finger auf der Karte, p in Bildpunkten. down liefert true, wenn ein Werkzeug angefasst wurde. Sonst verschiebt Wischen die Karte.
  function down(s, p, W, H, time) {
    follow(s); grab = null;
    if (hand.tool === 'angle') {
      const c = VIEWS.project(hand.angle.at, W, H), d = Math.hypot(p.x - c.x, p.y - c.y), a = hand.angle.a * RAD, end = { x: c.x + Math.sin(a) * (ARM + 14), y: c.y - Math.cos(a) * (ARM + 14) };
      if (d < TOUCH) grab = { part: 'disc', dx: c.x - p.x, dy: c.y - p.y };
      else if (off(p, c, end) < 24 || d < DISC + 8) grab = { part: 'arm', finger: toward(c, p), free: hand.angle.a, time };
    }
    if (hand.tool === 'span') {
      const [a, b] = hand.span.map((q) => VIEWS.project(q, W, H)), top = hinge(a, b), far = [a, b, top].map((q) => Math.hypot(q.x - p.x, q.y - p.y));
      let i = far.indexOf(Math.min(...far));
      // Auch am Schenkel lässt sich eine Spitze führen, dann liegt der Finger nicht auf ihr
      if (far[2] > 24) { const legs = [a, b].map((q, n) => Math.min(far[n], off(p, q, top) + 18)); i = legs[0] <= legs[1] ? 0 : 1; far[i] = legs[i]; }
      if (far[i] < TOUCH + 6) grab = i < 2 ? { part: 'tip', i, finger: p, open: Math.max(OPEN, Math.hypot(b.x - a.x, b.y - a.y)), dx: [a, b][i].x - p.x, dy: [a, b][i].y - p.y } : { part: 'both', dx: a.x - p.x, dy: a.y - p.y, bx: b.x - a.x, by: b.y - a.y };
    }
    return !!grab;
  }
  // Das Lineal rastet bei jedem vollen Grad ein, langsames Drehen ist untersetzt
  function turnArm(p, W, H, time) {
    hand.angle.a = DETENT.rotate(grab, hand.angle.a, toward(VIEWS.project(hand.angle.at, W, H), p), time);
  }
  // Merkt sich, woran das Werkzeug hängt, und lässt es beim Einrasten klicken
  function hold(q) { if (q.on && q.on !== grab.on) DETENT.hit(); grab.on = q.on; grab.line = q.line || null; return q; }
  // time: Zeitpunkt der Berührung in Millisekunden. Liefert wie tap den Schlüssel eines Hinweises oder null, je Griff nur einmal.
  function move(s, p, W, H, time) {
    if (!grab) return null;
    const k = VIEWS.mapScale(W, H), to = VIEWS.unproject(p.x + (grab.dx || 0), p.y + (grab.dy || 0), W, H);
    if (grab.part === 'arm') turnArm(p, W, H, time);
    if (grab.part === 'disc') { const q = hold(settle(s, to, k, grab.on)); hand.angle.at = { x: q.x, y: q.y }; hand.angle.onBoat = q.boat; }
    if (grab.part === 'tip') {
      const tip = spanTip(s, to, k, grab.i, grab.on, SIM.dist(...hand.span), grab.open), hint = setTip(grab.i, tip, k, grab.open), first = hint && !grab.told;
      grab.told ||= !!hint; grab.finger = p; hold(hint ? { on: null } : tip); if (first) return hint;
    }
    // Der ganze Zirkel hängt am Gelenk, einrasten kann seine erste Spitze
    if (grab.part === 'both') { const q = hold(settle(s, to, k, grab.on)); hand.span = [{ x: q.x, y: q.y }, { x: q.x + grab.bx / k, y: q.y + grab.by / k }]; }
    return null;
  }
  function up() { grab = null; }
  // Tippen: Lineal dorthin drehen, zweite Zirkelspitze setzen, Kreuz zeichnen oder etwas wegradieren
  function tap(s, p, W, H) {
    const q = follow(s), k = VIEWS.mapScale(W, H), at = VIEWS.unproject(p.x, p.y, W, H), c = hand.angle && VIEWS.project(hand.angle.at, W, H);
    if (hand.tool === 'angle' && Math.hypot(p.x - c.x, p.y - c.y) > 16) hand.angle.a = SIM.norm(Math.round(toward(c, p)));
    if (hand.tool === 'span') return setTip(1, spanTip(s, at, k, 1), k);
    if (hand.tool === 'pencil' && at.x > 0 && at.y > 0 && at.x < WORLD.size && at.y < WORLD.size) { const o = settle(s, at, k); q.crosses.push({ x: o.x, y: o.y }); if (q.crosses.length > MAX_MARKS) q.crosses.shift(); }
    if (hand.tool === 'eraser') {
      let best = null, far = 18 / k;
      q.crosses.forEach((o) => { const d = SIM.dist(o, at) * 0.7; if (d < far) { far = d; best = [q.crosses, o]; } });
      q.lines.forEach((o) => { const d = off(at, o, edge(o)); if (d < far) { far = d; best = [q.lines, o]; } });
      if (best) best[0].splice(best[0].indexOf(best[1]), 1);
    }
    return null;
  }

  // --- Zeichnen ---
  // Gefülltes Vieleck in ganzen Bildzeilen, damit auch durchsichtige Flächen gleichmäßig werden
  function poly(g, pts, color) {
    g.fillStyle = color;
    const ys = pts.map((p) => p[1]), y1 = Math.min(g.canvas.height, Math.round(Math.max(...ys)));
    for (let y = Math.max(0, Math.round(Math.min(...ys))); y < y1; y++) {
      let lo = Infinity, hi = -Infinity;
      pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length], v = y + 0.5; if ((ay <= v) === (by <= v)) return; const x = ax + (bx - ax) * (v - ay) / (by - ay); lo = Math.min(lo, x); hi = Math.max(hi, x); });
      if (hi >= lo) g.fillRect(Math.round(lo), y, Math.max(1, Math.round(hi) - Math.round(lo)), 1);
    }
  }
  const cache = new Map();
  function kept(key, w, h, draw) {
    const id = key + w + 'x' + h;
    if (!cache.has(id)) { if (cache.size > 24) cache.clear(); const c = ART.layer(w, h); draw(c.getContext('2d'), w, h); cache.set(id, c); }
    return cache.get(id);
  }
  // Tischplatte aus geölten Mahagonibrettern, als Kachel
  const wood = () => kept('wood', 384, 216, (g, w, h) => {
    const { hash, rect, shade } = ART;
    for (let n = 0; n < 4; n++) {
      const y0 = n * 54, base = ['#6b3a26', '#744029', '#653522', '#6f3d28'][n], joint = Math.round(hash(n + 3) * w);
      rect(g, 0, y0, w, 54, base);
      for (let y = 1; y < 53; y++) for (let x = 0; x < w; x++) {
        // Maserung: lange Wellen, die sich an der Kachelkante wieder treffen
        const u = x / w * Math.PI * 2, v = y + 5 * Math.sin(u + n * 2) + 2.2 * Math.sin(u * 3 + n), grain = Math.sin(v * 0.9 + 1.6 * Math.sin(v * 0.23 + n)), dots = hash(Math.floor(x / 7) * 13.1 + Math.round(v) * 5.7 + n * 91);
        if (grain > 0.72 && dots > 0.22) rect(g, x, y0 + y, 1, 1, shade(base, -0.2)); else if (grain < -0.8 && dots > 0.35) rect(g, x, y0 + y, 1, 1, shade(base, 0.09));
      }
      rect(g, 0, y0, w, 1, '#8a5235'); rect(g, 0, y0 + 52, w, 2, '#331a14');
      rect(g, joint, y0 + 1, 1, 51, '#331a14'); rect(g, joint + 1, y0 + 1, 1, 51, '#8a5235');
      for (const x of [joint - 6, joint + 7]) for (const y of [8, 43]) { rect(g, x - 1, y0 + y - 1, 3, 3, '#331a14'); rect(g, x, y0 + y, 1, 1, '#b5803c'); }
    }
  });
  // Tisch und Kartenbogen unter der eigentlichen Seekarte. x, y: Ecke der Karte, size: ihre Kante
  function desk(g, W, H, x, y, size, now) {
    const { rect, text } = ART, c = C(), tile = wood(), m = 14;
    for (let j = ((y % 216) + 216) % 216 - 216; j < H; j += 216) for (let i = ((x % 384) + 384) % 384 - 384; i < W; i += 384) g.drawImage(tile, i, j);
    props(g, x, y, size, now);
    g.globalAlpha = 0.35; rect(g, x - m + 5, y - m + 6, size + m * 2, size + m * 2, '#1a0c0c'); g.globalAlpha = 0.25; rect(g, x - m + 2, y - m + 3, size + m * 2 + 5, size + m * 2 + 5, '#1a0c0c'); g.globalAlpha = 1;
    rect(g, x - m, y - m, size + m * 2, size + m * 2, '#efe1bd'); rect(g, x - m, y - m, size + m * 2, 1, '#fff6dc'); rect(g, x - m, y + size + m - 1, size + m * 2, 1, c.paper2); rect(g, x + size + m - 1, y - m, 1, size + m * 2, c.paper2);
    // Sektoren am Rand: Buchstaben von West nach Ost, Zahlen von Nord nach Süd
    for (let i = 0; i < 5; i++) {
      const at = (i + 0.5) * size / 5, name = SIM.sectorOf({ x: (i + 0.5) * SIM.SECTOR, y: (i + 0.5) * SIM.SECTOR });
      for (const v of [y - 12, y + size + 6]) text(g, name[0], x + at, v, '#6b5f3c');
      for (const u of [x - 9, x + size + 9]) text(g, name[1], u, y + at - 2, '#6b5f3c');
    }
  }
  // Gegenstände rund um den Kartenbogen
  function props(g, x, y, size, { t, time }) {
    const right = x + size + 14, low = y + size + 14;
    mug(g, x + 34, low + 40, t); watch(g, x + size - 40, low + 38, time); stub(g, x + size * 0.42, low + 26, 1); stub(g, x + size * 0.36, y - 40, -1);
    mug(g, right + 40, y + size - 40, t); watch(g, right + 40, y + 90, time); book(g, x - 78, y + 40); book(g, x + size - 96, y - 62);
  }
  // Für relief.js: Kartenbogen, Zifferblätter und Buchdeckel sind flach, die Bleigewichte darauf nicht
  function flats(x, y, size) {
    const right = x + size + 14, corner = [-6, size + 6];
    return [[x + size - 40, y + size + 52, 18, 0], [right + 40, y + 90, 18, 0], [x - 78, y + 40, 58, 42], [x + size - 96, y - 62, 58, 42], [x - 14, y - 14, size + 28, size + 28], ...corner.flatMap((i) => corner.map((j) => [x + i, y + j, -10, 0]))];
  }
  function shadow(g, x, y, r) { g.globalAlpha = 0.35; ART.disc(g, x + 4, y + 5, r, '#1a0c0c'); g.globalAlpha = 1; }
  function mug(g, x, y, t) {
    const { disc, rect } = ART; shadow(g, x, y, 21); shadow(g, x + 21, y, 8);
    disc(g, x + 21, y + 1, 9, '#a9b3a4'); disc(g, x + 21, y + 1, 5, '#5a3021');
    disc(g, x, y, 20, '#8f9c92'); disc(g, x, y, 19, '#dfe3d2'); disc(g, x - 1, y - 1, 17, '#f5f1df'); disc(g, x, y, 15, '#2b1712'); disc(g, x - 1, y + 1, 13, '#3f2219');
    rect(g, x - 9, y - 5, 5, 1, '#7b4a33'); rect(g, x - 10, y - 4, 2, 3, '#7b4a33');
    for (let i = 0; i < 7; i++) { const q = (t * 0.16 + i / 7) % 1; g.globalAlpha = 0.3 * (1 - q); disc(g, x - 2 + Math.sin(q * 7 + i) * 5, y - 4 - q * 30, 2 + q * 4, '#f3e8cf'); } g.globalAlpha = 1;
  }
  // Borduhr: zeigt die Bordzeit, 0 im Einsatz ist Abend, 18 Uhr
  function watch(g, x, y, time) {
    const { disc, rect, line } = ART; shadow(g, x, y, 25);
    disc(g, x, y, 24, '#6f4a1e'); disc(g, x, y, 23, '#c08a3e'); disc(g, x - 1, y - 1, 21, '#e3b562'); disc(g, x, y, 19, '#6f4a1e'); disc(g, x, y, 18, '#f7eed3');
    for (let i = 0; i < 12; i++) { const a = i * 30 * RAD; rect(g, x + Math.sin(a) * 15 - (i % 3 ? 0 : 1), y - Math.cos(a) * 15 - (i % 3 ? 0 : 1), i % 3 ? 1 : 2, i % 3 ? 1 : 2, '#2b2a22'); }
    const hours = 18 + time / 150, pointer = (a, r, c, w) => line(g, x, y, x + Math.sin(a * RAD) * r, y - Math.cos(a * RAD) * r, c, 0, w); // ein Spieltag dauert 3.600 s
    pointer(hours * 30, 8, '#2b2a22', 2); pointer(hours * 360, 13, '#2b2a22', 1); disc(g, x, y, 1, '#a5382b');
    rect(g, x - 9, y - 11, 5, 1, '#fffbea'); rect(g, x - 11, y - 9, 2, 3, '#fffbea');
  }
  function stub(g, x, y, dir) {
    const p = (u, v) => [x + dir * u + v * 0.25, y + v + u * 0.22 * dir];
    g.globalAlpha = 0.35; poly(g, [p(0, 5), p(46, 5), p(46, 11), p(0, 11)], '#1a0c0c'); g.globalAlpha = 1;
    poly(g, [p(0, 0), p(40, 0), p(40, 6), p(0, 6)], '#c99a35'); poly(g, [p(0, 0), p(40, 0), p(40, 2), p(0, 2)], '#ecc566'); poly(g, [p(40, 0), p(50, 3), p(40, 6)], '#ead3a4'); poly(g, [p(47, 2), p(51, 3), p(47, 4.5)], '#2b2a22'); poly(g, [p(-6, 0), p(0, 0), p(0, 6), p(-6, 6)], '#b5543c');
  }
  function book(g, x, y) {
    const { rect } = ART; g.globalAlpha = 0.35; rect(g, x + 5, y + 6, 58, 42, '#1a0c0c'); g.globalAlpha = 1;
    rect(g, x, y, 58, 42, '#17444a'); rect(g, x, y, 58, 1, '#2f6a6c'); rect(g, x + 2, y + 39, 56, 3, '#e6d7ae'); rect(g, x + 2, y + 41, 56, 1, '#0e2930'); rect(g, x, y, 7, 42, '#0e2930');
    rect(g, x + 14, y + 8, 36, 14, '#f3e8cf'); rect(g, x + 18, y + 12, 28, 1, '#2b2a22'); rect(g, x + 22, y + 16, 20, 1, '#8c7f58');
  }
  // Bleigewichte halten die Ecken des Bogens
  function weights(g, x, y, size) {
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const px = x - 6 + i * (size + 12), py = y - 6 + j * (size + 12);
      if (px < -20 || py < -20 || px > g.canvas.width + 20 || py > g.canvas.height + 20) continue;
      shadow(g, px, py, 10); ART.disc(g, px, py, 10, '#4a2f16'); ART.disc(g, px, py, 9, '#a87534'); ART.disc(g, px - 1, py - 1, 7, '#c9964a'); ART.disc(g, px, py, 4, '#7d5324'); ART.disc(g, px - 1, py - 1, 2, '#f0cf86');
    }
  }
  // Lampenschein: warm in der Mitte, zum Rand hin in gerasterten Stufen dunkler. Die Lampe pendelt mit dem Seegang.
  function light(g, W, H, t, sway) {
    const c = kept('light', W + 28, H + 28, (k, w, h) => {
      const img = k.createImageData(w, h), cx = w * 0.47, cy = h * 0.42, r = Math.hypot(w, h) * 0.5;
      for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
        const v = Math.hypot((x - cx) * 1.06, y - cy) / r, dither = ART.BAYER[(y & 3) * 4 + (x & 3)] / 16, level = Math.floor(SIM.clamp((v - 0.3) / 0.7, 0, 1) ** 1.25 * 5 + dither);
        if (level) { img.data[o] = 28; img.data[o + 1] = 12; img.data[o + 2] = 20; img.data[o + 3] = Math.min(5, level) * 33; }
        else if (v < 0.12 + dither * 0.5) { img.data[o] = 255; img.data[o + 1] = 204; img.data[o + 2] = 112; img.data[o + 3] = 24; } // Lichtkegel läuft weich aus
      }
      k.putImageData(img, 0, 0);
    });
    g.drawImage(c, Math.round(-14 + Math.sin(t * 0.7) * 6 * sway), Math.round(-14 + Math.sin(t * 0.53 + 1) * 4 * sway));
  }

  const GRAPHITE = '#4a463e';
  function pencil(g, a, b) { // Strich mit kleinen Lücken wie auf rauem Papier
    const n = Math.min(4000, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1)));
    g.fillStyle = GRAPHITE;
    for (let i = 0; i <= n; i++) { const x = Math.round(a.x + (b.x - a.x) * i / n), y = Math.round(a.y + (b.y - a.y) * i / n); if (x < 0 || y < 0 || x > g.canvas.width || y > g.canvas.height) continue; g.globalAlpha = ART.hash(i * 0.7 + 3) > 0.12 ? 0.9 : 0.35; g.fillRect(x, y, 1, 1); }
    g.globalAlpha = 1;
  }
  // Alles, was der Spieler auf die Karte gezeichnet hat, und die Orte zu den letzten Meldungen
  function marks(g, W, H, s, label) {
    const q = follow(s), at = (p) => VIEWS.project(p, W, H);
    for (const l of q.lines) pencil(g, at(l), at(edge(l)));
    if (grab?.line) { const a = at(grab.line), b = at(edge(grab.line)); g.globalAlpha = 0.25; ART.line(g, a.x, a.y, b.x, b.y, HELD, 0, 3); g.globalAlpha = 1; ART.line(g, a.x, a.y, b.x, b.y, HELD); } // An dieser Linie ist das Werkzeug eingerastet
    for (const o of q.crosses) { const p = at(o); pencil(g, { x: p.x - 4, y: p.y - 4 }, { x: p.x + 4, y: p.y + 4 }); pencil(g, { x: p.x - 4, y: p.y + 4 }, { x: p.x + 4, y: p.y - 4 }); if (o.t !== undefined) { VIEWS.ring(g, p.x, p.y, 7, GRAPHITE, 12); label(p.x, p.y + 17, I18N.T('markAge', { n: Math.floor((s.time - o.t) / 60) }), 'paper small'); } }
    for (const [kind, o] of Object.entries(q.fixes)) {
      const p = at(o), b = at(s.boat);
      if (s.time - o.t > 900 || Math.hypot(p.x - b.x, p.y - b.y) < 14) continue; // Am Boot selbst stört das Zeichen nur
      VIEWS.ring(g, p.x, p.y, 5, GRAPHITE, 14); ART.rect(g, p.x, p.y, 1, 1, GRAPHITE); label(p.x, p.y + 15, I18N.T({ hydro: 'fixHydro', range: 'fixRange' }[kind] || 'fixSight'), 'paper small');
    }
  }
  function tools(g, W, H) {
    if (hand.tool === 'angle') protractor(g, VIEWS.project(hand.angle.at, W, H), hand.angle.a);
    if (hand.tool === 'span') dividers(g, ...hand.span.map((q) => VIEWS.project(q, W, H)));
  }
  function protractor(g, c, a) {
    const { rect, line, text, disc } = ART, size = DISC * 2 + 5, mid = DISC + 2, x = Math.round(c.x), y = Math.round(c.y);
    // Zelluloidscheibe, Nord bleibt oben
    g.drawImage(kept('disc', size, size, (k) => {
      k.globalAlpha = 0.34; disc(k, mid, mid, DISC, '#fff3cf'); k.globalAlpha = 0.5;
      for (let j = -DISC; j <= DISC; j++) for (let i = -DISC; i <= DISC; i++) { const d = Math.hypot(i, j); if (d <= DISC && d > DISC - 20) rect(k, mid + i, mid + j, 1, 1, '#fff8e2'); }
      k.globalAlpha = 1;
      for (let n = 0; n < 720; n++) { const q = n / 2 * RAD; rect(k, mid + Math.sin(q) * DISC, mid - Math.cos(q) * DISC, 1, 1, '#7d5a24'); }
      for (let n = 0; n < 360; n += 5) { const q = n * RAD, long = n % 30 ? (n % 10 ? 3 : 6) : 8; line(k, mid + Math.sin(q) * (DISC - 1 - long), mid - Math.cos(q) * (DISC - 1 - long), mid + Math.sin(q) * (DISC - 1), mid - Math.cos(q) * (DISC - 1), n % 90 ? '#2b2a22' : ART.C.red); }
      for (let n = 0; n < 360; n += 30) text(k, String(n), mid + Math.sin(n * RAD) * (DISC - 15), mid - Math.cos(n * RAD) * (DISC - 14) - 2, n % 90 ? '#2b2a22' : ART.C.red);
      k.globalAlpha = 0.8; for (let n = 8; n < 26; n++) rect(k, mid - 14 - n * 0.6, mid - 40 + n, 2, 1, '#ffffff');
    }), x - mid, y - mid);
    // Lineal: Die Kante durch die Mitte ist die Messkante
    const dx = Math.sin(a * RAD), dy = -Math.cos(a * RAD), at = (u, v) => [x + dx * u - dy * v, y + dy * u + dx * v];
    g.globalAlpha = 0.25; poly(g, [at(-10, 3), at(ARM, 3), at(ARM, 16), at(-10, 16)].map(([i, j]) => [i + 3, j + 3]), '#1a0c0c');
    g.globalAlpha = 0.72; poly(g, [at(-10, 0), at(ARM, 0), at(ARM, 13), at(-10, 13)], '#e9c777'); g.globalAlpha = 1;
    line(g, ...at(-10, 13), ...at(ARM, 13), '#8a6226'); line(g, ...at(ARM, 0), ...at(ARM, 13), '#8a6226'); line(g, ...at(-10, 0), ...at(-10, 13), '#8a6226');
    for (let u = 10; u < ARM; u += 5) line(g, ...at(u, 1), ...at(u, u % 25 ? 3 : 6), '#5c401a');
    line(g, x, y, ...at(ARM, 0), ART.C.redDark);
    { const [i, j] = at(ARM - 9, 7); disc(g, i, j, 3, '#8a6226'); disc(g, i, j, 2, '#ecdcb4'); }
    disc(g, x, y, 4, '#6f4a1e'); disc(g, x, y, 3, '#e3b562'); rect(g, x, y, 1, 1, '#2b2a22');
  }
  function dividers(g, a, b) {
    const { line, disc, rect } = ART, top = hinge(a, b), z = top.size;
    for (const p of [a, b]) {
      const n = Math.hypot(p.x - top.x, p.y - top.y), dx = (p.x - top.x) / n, dy = (p.y - top.y) / n, at = (u, w) => [top.x + dx * u - dy * w * z, top.y + dy * u + dx * w * z], leg = (u0, u1, w0, w1) => [at(u0, w0), at(u1, w1), at(u1, -w1), at(u0, -w0)];
      g.globalAlpha = 0.3; poly(g, leg(0, n - 8, 4, 2).map(([i, j]) => [i + 4, j + 4]), '#1a0c0c'); g.globalAlpha = 1;
      poly(g, leg(0, n * 0.62, 4, 3), '#7d5324'); poly(g, leg(0, n * 0.62, 3, 2), '#d9a850'); line(g, top.x + dx * 6, top.y + dy * 6, top.x + dx * n * 0.6, top.y + dy * n * 0.6, '#f5d795');
      poly(g, leg(n * 0.6, n - 1, 2.6, 0.7), '#4d5a5c'); line(g, top.x + dx * n * 0.62, top.y + dy * n * 0.62, p.x, p.y, '#c4d0cc'); rect(g, p.x, p.y, 1, 1, C().red);
    }
    disc(g, top.x, top.y, 8 * z, '#6f4a1e'); disc(g, top.x, top.y, 7 * z, '#c08a3e'); disc(g, top.x - 1, top.y - 1, 5 * z, '#ecc57a'); disc(g, top.x, top.y, 2 * z, '#6f4a1e');
  }
  // Lupe über der Skala: Hier wird abgelesen. Winkel in Grad, Zirkel in Metern.
  const reading = () => (hand.tool === 'angle' ? { value: hand.angle.a, tick: 1, mark: 5, round: 360 } : hand.tool === 'span' ? { value: SIM.dist(...hand.span), tick: 100, mark: 500, round: 0 } : null);
  const lensAt = (W, top) => ({ x: W - LENS - 8, y: top + LENS + 4 });
  // Beim Führen einer Zirkelspitze verdeckt der Finger die Stelle. Eine zweite Lupe daneben zeigt sie dreifach vergrößert.
  const ZOOM = 44, TIMES = 3, AWAY = 94, SIDES = [0, -45, 45, -90, 90, -135, 135, 180];
  // Hängt das Werkzeug am Finger gerade an einem Punkt oder einer Linie?
  const caught = () => grab?.on || null;
  // Welche Spitze gerade geführt wird und wo sie eingerastet ist, sonst null
  const aim = () => (grab?.part === 'tip' ? { i: grab.i, on: grab.on || null } : null);
  // Platz der zweiten Lupe: möglichst über der Spitze, nie unter dem Finger, den Knöpfen oben, der ersten Lupe oder am Rand. Sie wechselt die Seite nur, wenn sie muss.
  function zoomAt(W, H, top) {
    if (!aim()) return null;
    const tip = VIEWS.project(hand.span[grab.i], W, H), first = lensAt(W, top), room = (a) => {
      const x = tip.x + Math.sin(a * RAD) * AWAY, y = tip.y - Math.cos(a * RAD) * AWAY;
      const gaps = [x - ZOOM, W - ZOOM - x, y - ZOOM - (x + ZOOM > W - 136 ? top : 0), H - ZOOM - y, Math.hypot(x - first.x, y - first.y) - LENS - ZOOM, Math.hypot(x - grab.finger.x, y - grab.finger.y) - ZOOM - 24];
      return { x, y, a, gap: Math.min(...gaps) };
    };
    const now = grab.side === undefined ? null : room(grab.side);
    if (now && now.gap >= 0) return now;
    const all = SIDES.map(room), spot = all.find((q) => q.gap >= 4) || all.reduce((m, q) => (q.gap > m.gap ? q : m));
    grab.side = spot.a;
    return spot;
  }
  // Muss vor der ersten Lupe gezeichnet werden, denn die Spitze kann darunter liegen
  function zoom(g, W, H, top) {
    const spot = zoomAt(W, H, top); if (!spot) return;
    const { disc, rect } = ART, x = Math.round(spot.x), y = Math.round(spot.y), tip = VIEWS.project(hand.span[grab.i], W, H), tx = Math.round(tip.x), ty = Math.round(tip.y), half = Math.ceil(ZOOM / TIMES), size = half * 2 + 1;
    const view = kept('zoom', size, size, () => {}), v = view.getContext('2d');
    v.fillStyle = '#331a14'; v.fillRect(0, 0, size, size); v.drawImage(g.canvas, tx - half, ty - half, size, size, 0, 0, size, size);
    shadow(g, x, y, ZOOM); disc(g, x, y, ZOOM, '#6f4a1e'); disc(g, x, y, ZOOM - 1, '#c9964a'); disc(g, x, y, ZOOM - 3, '#6f4a1e');
    g.save(); g.beginPath(); g.arc(x + 0.5, y + 0.5, ZOOM - 4, 0, 7); g.clip(); g.imageSmoothingEnabled = false;
    g.drawImage(view, x - half * TIMES - 1, y - half * TIMES - 1, size * TIMES, size * TIMES); g.restore();
    // Fadenkreuz, grün sobald die Spitze eingerastet ist
    const color = grab.on ? HELD : C().red;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) rect(g, x + (dx > 0 ? 8 : dx < 0 ? -20 : 0), y + (dy > 0 ? 8 : dy < 0 ? -20 : 0), dx ? 13 : 1, dy ? 13 : 1, color);
    if (grab.on) VIEWS.ring(g, x, y, 7, color, 8);
  }
  // Runde Flächen, unter denen keine Ortsnamen stehen sollen
  function covers(s, W, H, top) {
    follow(s);
    const list = reading() ? [{ ...lensAt(W, top), r: LENS + 12 }] : [];
    if (hand.tool === 'angle') list.push({ ...VIEWS.project(hand.angle.at, W, H), r: DISC + 6 });
    const spot = zoomAt(W, H, top); if (spot) list.push({ ...spot, r: ZOOM + 12 });
    return list;
  }
  function lens(g, W, top) {
    const now = reading(); if (!now) return;
    const { rect, disc, text, line } = ART, { x, y } = lensAt(W, top), step = 6, inside = (dx, dy) => Math.hypot(dx, dy) < LENS - 5;
    shadow(g, x, y, LENS); line(g, x - LENS * 0.72, y + LENS * 0.72, x - LENS * 1.25, y + LENS * 1.25, '#331a14', 0, 9); line(g, x - LENS * 0.72, y + LENS * 0.72, x - LENS * 1.25, y + LENS * 1.25, '#7a4630', 0, 6);
    disc(g, x, y, LENS, '#6f4a1e'); disc(g, x, y, LENS - 1, '#c9964a'); disc(g, x, y, LENS - 3, '#6f4a1e'); disc(g, x, y, LENS - 4, '#fbf3d8');
    g.save(); g.beginPath(); g.arc(x + 0.5, y + 0.5, LENS - 4.5, 0, 7); g.clip();
    const first = Math.floor(now.value / now.tick) - 9;
    for (let i = first; i < first + 20; i++) {
      const dx = Math.round((i - now.value / now.tick) * step), v = i * now.tick; if (!now.round && v < 0) continue;
      const main = v % now.mark === 0; if (!inside(dx, 0)) continue;
      rect(g, x + dx, y - 12, 1, main ? 16 : 9, '#2b2a22');
      if (main && Math.abs(dx) < 20) text(g, String(now.round ? (v + 360) % 360 : v), x + dx, y + 8, '#2b2a22', now.round ? 2 : 1);
    }
    rect(g, x - LENS, y - 13, LENS * 2, 1, '#8c7f58'); g.restore();
    rect(g, x, y - 25, 1, 31, C().red); for (let i = 0; i < 4; i++) rect(g, x - 3 + i, y - 25 + i, 7 - i * 2, 1, C().red);
    if (!now.round) text(g, 'M', x, y + 18, '#8c7f58');
    for (let i = 0; i < 9; i++) rect(g, x - 24 + i, y - 14 - i, 2, 1, '#ffffff');
  }

  // Bilder der Werkzeuge für die Ablage, 26 × 26, als CSS-Variablen
  let made = false;
  function icons() {
    if (made) return; made = true; // erst beim ersten Blick auf den Tisch, das verkürzt den Spielstart
    const { layer, disc, line, rect, C: c } = ART;
    const draw = {
      angle(g) { disc(g, 12, 14, 10, '#7d5a24'); disc(g, 12, 14, 9, '#f7e9c0'); for (let n = 0; n < 12; n++) rect(g, 12 + Math.sin(n / 6 * Math.PI) * 7.4, 14 - Math.cos(n / 6 * Math.PI) * 7.4, 1, 1, n % 3 ? '#2b2a22' : c.red); poly(g, [[11, 13], [22, 1], [25, 4], [14, 16]], '#dcae55'); line(g, 11, 13, 22, 2, '#8a6226'); disc(g, 12, 14, 2, '#6f4a1e'); },
      span(g) { for (const d of [-1, 1]) { line(g, 13, 4, 13 + d * 5, 14, '#d9a850', 0, 3); line(g, 13 + d * 5, 14, 13 + d * 9, 24, '#c4d0cc', 0, 1); } disc(g, 13, 4, 3, '#6f4a1e'); disc(g, 13, 4, 2, '#ecc57a'); },
      pencil(g) { poly(g, [[4, 18], [18, 3], [23, 8], [9, 22]], '#c99a35'); poly(g, [[4, 18], [18, 3], [20, 5], [6, 20]], '#ecc566'); poly(g, [[4, 18], [9, 22], [2, 25]], '#ead3a4'); rect(g, 2, 23, 2, 2, '#2b2a22'); poly(g, [[18, 3], [20, 1], [25, 6], [23, 8]], '#b5543c'); },
      eraser(g) { poly(g, [[3, 15], [15, 5], [23, 12], [11, 22]], '#d98d7c'); poly(g, [[3, 15], [15, 5], [17, 7], [5, 17]], '#f0b5a4'); poly(g, [[12, 8], [15, 5], [23, 12], [19, 15]], '#4f8a86'); poly(g, [[3, 15], [5, 17], [11, 22], [11, 25], [3, 18]], '#a8604f'); },
      out(g) { glass(g); rect(g, 7, 10, 7, 2, '#2b2a22'); }, in(g) { glass(g); rect(g, 7, 10, 7, 2, '#2b2a22'); rect(g, 10, 7, 1, 8, '#2b2a22'); rect(g, 9, 8, 3, 6, '#2b2a22'); },
      book(g) { rect(g, 3, 3, 20, 21, '#0e2930'); rect(g, 4, 4, 18, 18, '#2f6a6c'); rect(g, 4, 4, 4, 18, '#17444a'); rect(g, 6, 21, 16, 2, '#f3e8cf'); rect(g, 10, 7, 10, 8, '#f3e8cf'); rect(g, 11, 12, 8, 2, '#2b2a22'); rect(g, 14, 9, 2, 3, '#2b2a22'); },
      boat(g) { VIEWS.marker(g, 13, 13, 45, '#efe1bd', 12); VIEWS.marker(g, 13, 13, 45, c.ink, 10, c.lamp); },
    };
    const glass = (g) => { line(g, 16, 17, 23, 24, '#7a4630', 0, 4); disc(g, 10, 11, 9, '#6f4a1e'); disc(g, 10, 11, 8, '#d9a850'); disc(g, 10, 11, 6, '#fbf3d8'); };
    for (const [name, paint] of Object.entries(draw)) { const k = layer(26, 26); paint(k.getContext('2d')); document.documentElement.style.setProperty('--tool-' + name, `url(${k.toDataURL()})`); }
    const board = layer(384, 54); board.getContext('2d').drawImage(wood(), 0, 0); document.documentElement.style.setProperty('--wood', `url(${board.toDataURL()})`);
  }

  root.TABLE = { caught, hand, sheetOf, follow, notes, meet, hinge, edge, snap, take, down, move, up, tap, reading, covers, aim, zoom, zoomAt, desk, flats, weights, light, marks, tools, lens, icons };
  if (typeof module !== 'undefined') module.exports = root.TABLE;
})(globalThis);
