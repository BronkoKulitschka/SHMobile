// Torpedoraum: oben die Rohre, darunter Kettenzug und Gestell, unten das Pult mit Handrad und Hebel.
// Nur der Spieler lädt: Klappe antippen, Torpedo hineinziehen, Handrad drehen, Hebel nach unten.
// Alle Regeln stehen in sim.js unter „Torpedoraum“, hier sind nur Bild und Finger. Aufbau wie engine.js.
(function (root) {
  const RAD = Math.PI / 180;
  const { C, BAYER, rect, disc, line, shade } = ART;
  const { clamp } = SIM, { lamplight, plate, kept, cageLamp, extinguisher, rope, wrenches } = RADIO.kit, { valve, steam, hint, pipe } = ENGINE.kit;
  const WALL = '#57443a', STEEL = '#8d9a94', DARK = '#1b2426', BRASS = '#c08a3e', COPPER = '#a85f38', GREEN = '#4c6354', PLATE = '#4b5653', SEA = '#4a8a90';
  const BAND = { fast: C.red, quiet: SEA }, NAME = { fast: 'bayFast', quiet: 'bayQuiet' };
  const TURN = 330; // so viel Grad schließen die Klappe
  // Wechselt nur das Bild: gewähltes Rohr, Drehung am Handrad, Hebel, Reihenfolge der Lecks
  const fresh = () => ({ sel: null, turned: 0, wheel: 15, lever: 0, valve: 0, order: [1, 3, 0, 2], swing: 0, at: null, t: 0 });
  let look = fresh(), owner = null, grab = null, sounds = [];
  const ready = (q) => SIM.tubeReady(q);
  const reserve = (s) => s.bay.rack.fast + s.bay.rack.quiet;
  // Das nächste Rohr, an dem etwas zu tun ist
  function todo(s) {
    const { tubes } = s.bay, busy = tubes.findIndex((q) => q.step > 0 && q.step < 4), empty = reserve(s) ? tubes.findIndex((q) => !q.step) : -1;
    return busy >= 0 ? busy : empty;
  }
  function follow(s) {
    if (owner !== s) { owner = s; grab = null; look = fresh(); sounds = []; }
    if (look.sel === null || look.sel >= s.bay.tubes.length) look.sel = Math.max(0, todo(s));
  }
  const chosen = (s) => s.bay.tubes[look.sel];
  function select(i) { if (look.sel !== i) { look.sel = i; look.turned = 0; } }

  const broken = (s) => Math.min(4, Math.ceil((s.damage?.tubes || 0) * 4 - 1e-6));
  const leaks = (s) => look.order.slice(0, broken(s));
  // Ist im Torpedoraum etwas zu tun?
  const trouble = (s) => !!s.bay && (broken(s) > 0 || (reserve(s) > 0 && s.bay.tubes.some((q) => !q.step)) || s.bay.tubes.some((q) => q.step > 0 && q.step < 4));
  // Was als Nächstes zu tun ist
  function report(s) {
    follow(s);
    const { T } = I18N, q = chosen(s), n = look.sel + 1;
    if (broken(s)) return T('bayLeak');
    if (ready(q)) return s.bay.tubes.every(ready) ? T('bayAll') : T('bayReady', { n });
    if (!q.step && !reserve(s)) return T('bayOut');
    return T(['bayTapDoor', 'bayPull', 'bayTurn', 'bayLever', 'bayFlooding'][q.step], { n });
  }

  // --- Aufteilung ---
  // Hochkant alles übereinander, quer steht das Pult rechts unter dem Menüknopf
  function layout(W, H, n = 3, u = root.SCREEN?.unit || 1) { // u: am Desktop sind die Bildpunkte feiner
    const wide = W > H * 1.4, top = H > 400 ? 66 : H < 225 ? 26 : 36, w = wide ? Math.round(W * 0.58) : W;
    const desk = wide ? { x: w, y: 54, w: W - w, h: H - 54 } : { x: 0, w: W, h: clamp(Math.round(H * 0.25), H < 225 ? 66 : 74, 124) };
    if (!wide) desk.y = H - desk.h;
    const low = wide ? H : desk.y, room = low - top, r = Math.floor(clamp(Math.min(w / n / 2 - 8, (room * 0.52 - 42) / 2), 10, 40 * u));
    const wall = { x: 3, y: top, w: w - 6, h: r * 2 + 42 }, cy = top + 20 + r;
    const tubes = Array.from({ length: n }, (_, i) => ({ x: Math.round(w * (i + 0.5) / n), y: cy, r }));
    const main = wall.y + wall.h + 11, valves = [0, 1, 2, 3].map((i) => ({ x: Math.round(w * (0.14 + i * 0.24)), y: main }));
    const rail = main + 12, shelf = { x: 8, y: rail + 12, w: w - 16, h: low - rail - 20 };
    // Ist es zu niedrig für zwei Böden, liegen die Sorten nebeneinander
    const side = shelf.h < 28, rowH = side ? shelf.h : Math.floor(shelf.h / 2), half = Math.floor(shelf.w / 2);
    const rows = side ? { fast: { ...shelf, w: half }, quiet: { ...shelf, x: shelf.x + half, w: half } } : { fast: { ...shelf, h: rowH }, quiet: { ...shelf, y: shelf.y + rowH, h: rowH } };
    const wheel = { x: Math.round(desk.x + desk.w * 0.29), y: Math.round(desk.y + (desk.h - 14) / 2) }; wheel.r = Math.floor(Math.min(desk.w * 0.2, (desk.h - 14) / 2 - 9, 40 * u));
    const lever = { x: Math.round(desk.x + desk.w * 0.74), y0: desk.y + 14, y1: desk.y + desk.h - 28 };
    return { wide, side, w, wall, tubes, main, valves, rail, shelf, rows, desk, wheel, lever, low, size: { w: side ? Math.max(48, half - 88) : Math.round(Math.min(170 * u, w * 0.5)), h: clamp(Math.floor(rowH * 0.5), 7, Math.round(15 * u)) } };
  }
  const plan = (s, W, H) => layout(W, H, s.bay.tubes.length);

  // --- Finger ---
  const inside = (q, p) => p.x >= q.x && p.x < q.x + q.w && p.y >= q.y && p.y < q.y + q.h;
  const angle = (c, p) => Math.atan2(p.x - c.x, c.y - p.y) / RAD;
  const tubeAt = (q, p, more = 6) => q.tubes.findIndex((o) => Math.hypot(o.x - p.x, o.y - p.y) <= o.r + more);
  const rowAt = (q, p) => ['fast', 'quiet'].find((k) => inside(q.rows[k], p));
  const overWheel = (q, p) => Math.hypot(p.x - q.wheel.x, p.y - q.wheel.y) <= q.wheel.r + 12;
  const overLever = (q, p) => inside(q.desk, p) && p.x > q.desk.x + q.desk.w * 0.54;
  function leakAt(s, q, p) {
    const list = leaks(s).map((i) => ({ i, d: Math.hypot(q.valves[i].x - p.x, q.valves[i].y - p.y) })).sort((a, b) => a.d - b.d);
    return list.length && list[0].d <= 20 ? list[0].i : null;
  }
  // Was der Spieler anfasst, soll auch als Nächstes heil werden: ans Ende der offenen Stellen
  function choose(s, i) { const o = look.order, n = broken(s), at = o.indexOf(i); if (at < n) { o.splice(at, 1); o.splice(n - 1, 0, i); } }
  function mend(s, n) {
    const before = Math.ceil(s.damage.tubes * 12 - 1e-6), done = SIM.handRepair(s, 'tubes', n);
    if (s.arcade) ARCADE.mend('tubes', n);
    if (done || Math.ceil(s.damage.tubes * 12 - 1e-6) < before) sounds.push('wrench');
    return done ? 'evFixed_tubes' : null;
  }
  const NOISE = { open: 'door', load: 'chain', shut: 'door', flood: 'soak', empty: 'chain' };
  // Ein Handgriff am Rohr i. false = geht gerade nicht
  function act(s, i, what, kind) {
    if (s.arcade?.down || !SIM.work(s, i, what, kind)) return false;
    if (s.arcade) ARCADE.load(i, what, kind);
    sounds.push(NOISE[what]); look.turned = 0; look.sel = i;
    if (what === 'flood') { const next = todo(s); if (next >= 0) look.sel = next; }
    return true;
  }
  // Warum Handrad oder Hebel gerade nichts bewirken
  const why = (q) => ['bayFirstOpen', 'bayFirstLoad', 'bayFirstShut', null, null][q.step];
  function spin(s, d) {
    look.wheel += d;
    const q = chosen(s);
    if (q.step !== 2) return q.step === 3 || q.step === 4 ? null : why(q);
    const old = look.turned; look.turned += Math.abs(d);
    if (Math.floor(old / 45) !== Math.floor(look.turned / 45)) sounds.push('ratchet');
    if (look.turned >= TURN) act(s, look.sel, 'shut');
    return null;
  }
  function flood(s) { const q = chosen(s); if (q.step === 3) { act(s, look.sel, 'flood'); return null; } return why(q); }
  // Torpedo der Sorte kind ins Rohr i, ohne Angabe ins gewählte
  function load(s, kind, i = look.sel) {
    follow(s);
    if (!s.bay.rack[kind]) return 'bayNone';
    if (s.bay.tubes[i]?.step !== 1) return 'bayFirstOpen';
    return act(s, i, 'load', kind) ? null : 'bayNone';
  }
  function empty(s) { follow(s); return act(s, look.sel, 'empty') ? 'bayEmptied' : 'bayNothing'; }

  function down(s, p, W, H) {
    follow(s); grab = null;
    const q = plan(s, W, H), leak = leakAt(s, q, p), row = rowAt(q, p);
    if (leak !== null) { choose(s, leak); grab = { k: 'valve', c: q.valves[leak], a: angle(q.valves[leak], p) }; }
    else if (overWheel(q, p)) grab = { k: 'wheel', c: q.wheel, a: angle(q.wheel, p) };
    else if (overLever(q, p)) grab = { k: 'lever', y: p.y };
    else if (row && s.bay.rack[row]) grab = { k: 'torpedo', kind: row };
    return !!grab;
  }
  // Ziehen. Liefert den Schlüssel einer Meldung oder null
  function move(s, p, W, H) {
    if (!grab) return null;
    let note = null;
    if (grab.k === 'torpedo') look.at = { x: p.x, y: p.y, kind: grab.kind };
    else if (grab.k === 'lever') {
      const q = plan(s, W, H); look.lever = grab.done ? 1 : clamp((p.y - grab.y) / (q.lever.y1 - q.lever.y0), 0, 1);
      if (look.lever > 0.6 && !grab.done) { grab.done = true; look.lever = 1; DETENT.hit(); note = flood(s); } // rastet unten ein, bis man loslässt
    } else {
      if (Math.hypot(p.x - grab.c.x, p.y - grab.c.y) < 4) return null;
      const a = angle(grab.c, p), d = DETENT.ratchet(grab, SIM.angleDiff(a, grab.a)); grab.a = a;
      if (!d) return null;
      if (grab.k === 'valve') { look.valve += d; if (broken(s)) note = mend(s, Math.abs(d) / 360); }
      else if (!grab.done) { const before = chosen(s).step; note = spin(s, d); if (before === 2 && chosen(s).step !== 2) grab.done = true; }
    }
    if (note === grab.said) return null; // nicht bei jeder Bewegung dasselbe sagen
    if (note) grab.said = note;
    return note;
  }
  // Loslassen: Über einem offenen Rohr rutscht der Torpedo hinein. p fehlt, wenn das Handy die Berührung abbricht
  function up(s, p, W, H) {
    const held = grab, at = look.at; grab = null; look.at = null;
    if (!s?.bay || !p || held?.k !== 'torpedo' || !at) return null;
    const i = tubeAt(plan(s, W, H), p, 14);
    return i < 0 ? 'bayMissed' : load(s, held.kind, i);
  }
  // Tippen: Rohr wählen und öffnen, Torpedo ins gewählte Rohr, Handrad eine Vierteldrehung, Hebel umlegen
  function tap(s, p, W, H) {
    follow(s);
    const q = plan(s, W, H), leak = leakAt(s, q, p), i = tubeAt(q, p), row = rowAt(q, p);
    if (leak !== null) { choose(s, leak); look.valve += 90; return mend(s, 0.25); }
    if (i >= 0) { select(i); if (!s.bay.tubes[i].step) act(s, i, 'open'); return null; }
    if (overWheel(q, p)) return spin(s, 90);
    if (overLever(q, p)) return flood(s);
    return row ? load(s, row) : null;
  }
  // Pfeiltasten: links und rechts wählen das Rohr, hoch öffnet und schließt, runter flutet
  function key(s, name) {
    follow(s);
    const n = s.bay.tubes.length, q = chosen(s);
    if (name === 'ArrowLeft' || name === 'ArrowRight') { select((look.sel + (name === 'ArrowLeft' ? n - 1 : 1)) % n); return null; }
    if (name === 'ArrowDown') return flood(s);
    return q.step ? spin(s, 90) : (act(s, look.sel, 'open'), null);
  }
  // Handgriffe seit dem letzten Aufruf, für den Ton
  const heard = () => sounds.splice(0);

  // --- Zeichnen ---
  function wall(g, W, H, q) {
    const deep = shade(WALL, -0.42), warm = shade(WALL, 0.18);
    rect(g, 0, 0, W, H, WALL);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Math.hypot((x - q.w / 2) / (W * 0.6), (y - H * 0.35) / (H * 0.5)), b = BAYER[(y & 3) * 4 + (x & 3)] / 16;
      if (v < 0.5 - b * 0.4) rect(g, x, y, 1, 1, warm); else if (v > 0.6 + b * 0.5) rect(g, x, y, 1, 1, deep);
    }
    for (let x = 14; x < W; x += 66) { rect(g, x, 0, 6, H, shade(WALL, -0.25)); rect(g, x, 0, 1, H, shade(WALL, 0.22)); rect(g, x + 6, 0, 1, H, '#2a1f22'); for (let y = 8; y < H; y += 16) rect(g, x + 2, y, 2, 2, shade(WALL, 0.3)); }
    for (const [y, c, h] of [[4, COPPER, 8], [18, STEEL, 5], [30, GREEN, 7]]) pipe(g, 0, y, W, h, c, 68);
    plate(g, q.wall.x, q.wall.y, q.wall.w, q.wall.h, PLATE);
    for (const o of q.tubes) {
      disc(g, o.x + 3, o.y + 4, o.r + 5, '#1d2426'); disc(g, o.x, o.y, o.r + 5, DARK); disc(g, o.x, o.y, o.r + 4, '#7d5324'); disc(g, o.x, o.y, o.r + 3, BRASS); disc(g, o.x - 1, o.y - 1, o.r + 1, '#e3b562'); disc(g, o.x, o.y, o.r, DARK);
      for (let n = 0; n < 8; n++) { const a = (n * 45 + 22) * RAD; disc(g, o.x + Math.sin(a) * (o.r + 2), o.y - Math.cos(a) * (o.r + 2), 1, '#5f4020'); }
    }
    pipe(g, 0, q.main - 4, q.w, 8, COPPER, 90);
    pipe(g, 0, q.rail, q.w, 6, '#c79a3a'); for (let x = 0; x < q.w; x += 12) rect(g, x, q.rail + 2, 6, 2, DARK);
    // Gestell, dahinter Lampe, Tau, Werkzeug und Löscher
    const s = q.shelf;
    if (s.w > 200 && q.rows.fast.h > 56) { cageLamp(g, s.x + s.w * 0.42, q.rail + 6, 46); wrenches(g, s.x + s.w - 58, q.rows.fast.y + 10, 4); rope(g, s.x + 30, q.rows.quiet.y + 20); rope(g, s.x + 56, q.rows.quiet.y + 20); extinguisher(g, s.x + s.w - 34, q.rows.quiet.y + 9); }
    for (const x of [s.x + 4, s.x + s.w - 7]) { rect(g, x - 1, s.y, 5, s.h, DARK); rect(g, x, s.y, 3, s.h, STEEL); rect(g, x, s.y, 1, s.h, '#c9d2cc'); }
    for (const k of ['fast', 'quiet']) { const y = q.rows[k].y + q.rows[k].h - 5; rect(g, s.x, y, s.w, 5, DARK); rect(g, s.x, y + 1, s.w, 2, '#8a5a34'); }
    if (!q.wide) { rect(g, 0, q.low - 7, W, 7, '#2a2b2c'); rect(g, 0, q.low - 7, W, 1, STEEL); }
    // Pult
    const d = q.desk; plate(g, d.x + 3, d.y + 1, d.w - 6, d.h - 3, '#374442');
    const { x, y, r } = q.wheel; disc(g, x + 2, y + 3, r + 6, '#1d2324'); disc(g, x, y, r + 6, DARK); disc(g, x, y, r + 5, C.boneDark); disc(g, x, y, r + 4, C.bone); disc(g, x, y, r, '#20282a');
    const l = q.lever; rect(g, l.x - 8, l.y0 - 5, 17, l.y1 - l.y0 + 11, DARK); rect(g, l.x - 7, l.y0 - 4, 15, l.y1 - l.y0 + 9, '#566461'); rect(g, l.x - 2, l.y0, 5, l.y1 - l.y0 + 1, '#0e1719');
    // Aus den Tafeln ragen Rohre, Lampen, Handrad und Hebel
    const R = root.RELIEF;
    if (R) { for (const o of q.tubes) { R.raised(g, o.x, o.y, o.r + 5); R.raised(g, o.x, q.wall.y + 8, 6); } R.raised(g, x, y, r); R.raised(g, l.x - 10, l.y0 - 10, 21, l.y1 - l.y0 + 21); }
    // Wellen neben dem unteren Anschlag: Dort läuft das Wasser ein
    for (let n = 0; n < 2; n++) for (let i = 0; i < 12; i++) rect(g, l.x + 14 + i, l.y1 - 6 + n * 5 + (Math.floor(i / 2) % 2), 1, 2, '#7fb0a4');
  }
  function torpedo(g, x, y, w, h, kind) {
    const band = BAND[kind]; x = Math.round(x); y = Math.round(y);
    g.globalAlpha = 0.35; rect(g, x + 4, y + h - 1, w - 6, 4, '#120d10'); g.globalAlpha = 1;
    for (let j = 0; j < h; j++) {
      const u = (j / (h - 1)) * 2 - 1, r = Math.sqrt(1 - u * u), nose = Math.round(h * 0.6 * (1 - r)), tail = Math.round((1 - r) * h * 0.35), light = 0.4 - Math.abs(u + 0.4) * 0.7;
      rect(g, x + 10 + tail, y + j, w - 10 - nose - tail, 1, shade(STEEL, light)); rect(g, x + w - 24, y + j, 24 - nose, 1, shade(band, light * 0.8)); rect(g, x + w - 27, y + j, 2, 1, DARK);
    }
    const fin = Math.max(2, Math.round(h / 3));
    rect(g, x + 2, y - 1, 7, fin, shade(band, -0.2)); rect(g, x + 2, y + h + 1 - fin, 7, fin, shade(band, -0.2)); rect(g, x + 5, y + (h >> 1) - 2, 8, 4, BRASS); rect(g, x, y + 2, 3, h - 4, BRASS);
    for (const k of [0.25, 0.42]) rect(g, x + w * k, y + 1, 1, h - 2, '#5b6765');
  }
  function handwheel(g, x, y, r, color, a) {
    const at = (n, d) => [x + Math.sin(n * RAD) * d, y - Math.cos(n * RAD) * d], w = r > 14 ? 5 : 3;
    for (let n = 0; n < 4; n++) { line(g, x, y, ...at(a + n * 90, r), DARK, 0, w); line(g, x, y, ...at(a + n * 90, r), color, 0, w - 2); }
    for (const [k, c, o] of [[w + 1, DARK, 0], [w - 1, color, 0], [1, shade(color, 0.4), -1]]) for (let n = 0; n < 120; n++) { const [px, py] = at(n * 3, r); rect(g, px - k / 2 + o, py - k / 2 + o, k, k, c); }
    disc(g, x, y, r > 14 ? 5 : 3, DARK); disc(g, x, y, r > 14 ? 4 : 2, BRASS);
  }
  function lamp(g, x, y, color) { disc(g, x, y, 6, DARK); disc(g, x, y, 5, BRASS); disc(g, x, y, 3, color); rect(g, x - 2, y - 2, 2, 1, '#fff'); }
  function arc(g, x, y, r, share, color) { for (let n = 0; n < 72 * share; n++) { const a = n * 5 * RAD; rect(g, x + Math.sin(a) * r - 1, y - Math.cos(a) * r - 1, 3, 3, color); } }

  // Geschlossene Klappe: gewölbter Stahl mit Riegeln, gebürstet im Kreis
  function lid(g, c, r) {
    disc(g, c, c, r - 1, shade(STEEL, -0.35));
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j) / (r - 2); if (d > 1) continue;
      const b = (BAYER[(j & 3) * 4 + (i & 3)] / 16 - 0.5) * 0.16, lit = (-i * 0.5 - j * 0.8) / r, v = (d > 0.8 ? -lit * 0.4 : lit * 0.42) + b + 0.06 * Math.sin(d * 40);
      rect(g, c + i, c + j, 1, 1, shade(STEEL, Math.round(Math.max(-0.45, Math.min(0.4, v)) * 8) / 8));
    }
    for (let n = 0; n < 6; n++) { const a = n * 60 * RAD, x = c + Math.sin(a) * r * 0.86, y = c - Math.cos(a) * r * 0.86; disc(g, x, y + 1, 2, DARK); disc(g, x, y, 2, BRASS); rect(g, x - 1, y - 1, 1, 1, '#ffe2a0'); }
  }
  function mouth(g, o, q, t) {
    const { x, y, r } = o;
    if (q.step === 1 || q.step === 2) {
      for (let k = r - 1, n = 0; k > 5; k -= 5, n++) disc(g, x, y, k, shade('#33413f', -0.13 * n));
      if (q.step === 1) return disc(g, x, y, 5, '#05090a');
      // Von hinten sieht man Leitwerk und Schraube
      const k = r * 0.72; disc(g, x, y, k + 1, DARK); disc(g, x, y, k, STEEL); disc(g, x - 1, y - 1, k * 0.8, shade(STEEL, 0.2)); disc(g, x, y, k * 0.62, BAND[q.kind]);
      for (let n = 0; n < 4; n++) { const a = (n * 90 + 45) * RAD; line(g, x, y, x + Math.sin(a) * k * 0.95, y - Math.cos(a) * k * 0.95, shade(BAND[q.kind], -0.3), 0, 3); }
      for (let n = 0; n < 3; n++) { const a = (n * 120 + 20) * RAD; disc(g, x + Math.sin(a) * k * 0.3, y - Math.cos(a) * k * 0.3, k * 0.2, BRASS); }
      return disc(g, x, y, 2, DARK);
    }
    g.drawImage(kept('lid', r * 2 + 3, r * 2 + 3, (k) => lid(k, r + 1, r)), x - r - 1, y - r - 1);
    if (q.step === 4 && q.fill < 1) for (let j = Math.round(r * 0.8); j > Math.round(r * 0.8 * (1 - 2 * q.fill)); j--) { const w = Math.sqrt(Math.max(0, (r * 0.8) ** 2 - j * j)); rect(g, x - w, y + j, w * 2, 1, (j + Math.floor(t * 6)) % 7 ? '#5f979a' : '#a9d0c8'); }
    handwheel(g, x, y, r * 0.55, q.kind ? BAND[q.kind] : '#6b7472', 20);
  }

  // Ansicht des Raums, Aufruf wie alle anderen in views.js
  function draw(g, W, H, s, t, label) {
    follow(s);
    const { T } = I18N, { tubes, rack } = s.bay, q = plan(s, W, H), dt = clamp(t - look.t, 0, 0.1), sel = chosen(s), held = look.at, blink = Math.floor(t * 3) % 2; look.t = t;
    g.drawImage(kept('torpedo' + tubes.length, W, H, (k) => wall(k, W, H, q)), 0, 0);
    tubes.forEach((tube, i) => {
      const o = q.tubes[i], open = tube.step === 1;
      mouth(g, o, tube, t);
      lamp(g, o.x, q.wall.y + 8, ready(tube) ? '#7fe0a4' : !tube.step ? '#ff7a5c' : blink ? C.lamp : '#8a6a2c');
      if (held && open) arc(g, o.x, o.y, o.r + 7, 1, blink ? '#7fe0a4' : C.bone);
      else if (i === look.sel) for (let n = 0; n < 72; n++) if ((n + Math.floor(t * 6)) % 6 < 4) { const a = n * 5 * RAD; rect(g, o.x + Math.sin(a) * (o.r + 7) - 1, o.y - Math.cos(a) * (o.r + 7) - 1, 2, 2, C.lamp); }
      label(o.x, q.wall.y + q.wall.h - 7, `${i + 1} ${T(tube.kind ? NAME[tube.kind] : open ? 'bayOpen' : 'bayEmpty')}`, ready(tube) || i === look.sel ? 'steel lit' : 'steel');
    });
    // Ventile am Rohr darunter und Lecks
    const bad = leaks(s), last = bad.at(-1), size = 7;
    q.valves.forEach((v, i) => valve(g, v.x, v.y, size, i === last ? look.valve : i * 25, bad.includes(i) && blink));
    for (const i of bad) steam(g, q.valves[i].x + 3, q.valves[i].y - size + 2, t, i, 30);
    if (last !== undefined) hint(g, q.valves[last], size + 5, s.damage.tubes, t);
    // Vorrat im Gestell, bis zu drei hintereinander. Im Duell gibt es keine leisen
    for (const kind of ['fast', 'quiet']) {
      const row = q.rows[kind], n = rack[kind] - (held?.kind === kind ? 1 : 0), y = row.y + row.h - 6 - q.size.h;
      if (kind === 'quiet' && s.arcade) continue;
      for (let i = Math.min(3, n) - 1; i >= 0; i--) torpedo(g, row.x + 14 + i * (q.side ? 4 : 9), y - i * Math.min(4, Math.max(1, Math.floor((row.h - q.size.h - 8) / 3))), q.size.w, q.size.h, kind);
      label(row.x + row.w - (q.side ? 36 : Math.min(52, row.w * 0.17)), row.y + row.h - 13, `${T(NAME[kind])} ×${n}`, sel.step === 1 && n ? 'steel lit' : 'steel');
    }
    // Kettenzug: Der gezogene Torpedo hängt unter dem Finger
    const cat = held ? clamp(held.x, 14, q.w - 14) : q.w - 24; look.swing += (cat - look.swing) * (dt ? Math.min(1, dt * 14) : 1);
    rect(g, look.swing - 9, q.rail - 3, 18, 12, DARK); rect(g, look.swing - 8, q.rail - 2, 16, 10, C.red); rect(g, look.swing - 8, q.rail - 2, 16, 2, C.redLight);
    if (held) {
      const y = Math.round(held.y - q.size.h / 2), lo = Math.min(y, q.rail + 9), hi = Math.max(y, q.rail + 9);
      for (const dx of [-0.2, 0.2]) line(g, look.swing + dx * 16, hi === y ? lo : hi, held.x + dx * q.size.w, y + 1, STEEL, 2, 2);
      torpedo(g, held.x - q.size.w / 2, y, q.size.w, q.size.h, held.kind);
      for (const dx of [-0.2, 0.2]) rect(g, held.x + dx * q.size.w - 2, y - 1, 4, q.size.h + 2, '#3b2a1c');
    } else rect(g, look.swing - 1, q.rail + 9, 2, 7, STEEL);
    // Pult
    const { x, y, r } = q.wheel, turn = sel.step === 2, pull = sel.step === 3;
    handwheel(g, x, y, r - 5, turn ? C.red : '#7a4a42', look.wheel);
    if (turn) { arc(g, x, y, r + 3, look.turned / TURN, '#4f9a5f'); if (!look.turned && blink) arc(g, x, y, r + 9, 1, C.lamp); }
    label(x, q.desk.y + q.desk.h - 9, T('bayDoor'), turn ? 'steel lit' : 'steel');
    const rest = grab?.k === 'lever' ? look.lever : 0; look.lever += (rest - look.lever) * (dt ? Math.min(1, dt * 9) : 1);
    const l = q.lever, ly = Math.round(l.y0 + (l.y1 - l.y0) * look.lever), lc = pull ? SEA : '#4c5f61';
    disc(g, l.x + 1, ly + 2, 10, '#0e1719'); disc(g, l.x, ly, 10, DARK); disc(g, l.x, ly, 9, shade(lc, -0.25)); disc(g, l.x - 1, ly - 1, 7, lc); rect(g, l.x - 4, ly - 5, 4, 2, shade(lc, 0.6));
    if (pull && blink) for (let i = 0; i < 5; i++) rect(g, l.x - 18 - (4 - i), l.y1 - 16 + i, (4 - i) * 2 + 1, 1, C.lamp);
    label(l.x, q.desk.y + q.desk.h - 9, T('bayFlood'), pull ? 'steel lit' : 'steel');
    lamplight(g, W, H, kept('torpedo' + tubes.length, W, H), t);
  }

  VIEWS.torpedo = draw;
  root.TUBES = { layout, broken, trouble, report, down, move, up, tap, key, load, empty, heard, follow, get selected() { return look.sel; } };
  if (typeof module !== 'undefined') module.exports = root.TUBES;
})(globalThis);
