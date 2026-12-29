// Erkennungsbuch am Kartentisch: Der Spieler vergleicht seine Skizzen aus dem Glas mit der Schiffsliste und trägt ein, welches Schiff das ist.
// Regeln (Skizzen, Einträge) stehen in sim.js, Merkmale der Schiffe in world.js (mark), ihr Aussehen in art.js.
(function (root) {
  const SIM = root.SIM || require('./sim.js');
  const T = (...a) => root.I18N.T(...a), pick = (v) => root.I18N.pickText(v);
  const WIDE = 164, HIGH = 46, METRES = 172; // Bild einer Tafel in Bildpunkten und wie viele Meter hineinpassen

  const bookName = (id) => pick(SIM.isEscort(id) ? SIM.defs[id].short : SIM.defs[id].name);
  // So heißt ein Schiff für die Besatzung: „Kontakt 2“, bis der Spieler es bestimmt hat. Der Name kann also falsch sein
  // short: kurzer Name, 'note': auch die Nummer kurz, für den Zettel am Kartentisch
  function nameOf(s, id, short = false) {
    const as = SIM.knownAs(s, id);
    if (as) return SIM.hidden(s) && SIM.isEscort(as) && as !== id ? bookName(as) : pick(SIM.defs[as][short ? 'short' : 'name']);
    return s.tags?.[id] ? T(short === 'note' ? 'contactNote' : 'contactN', { n: s.tags[id] }) : T('ship');
  }

  // --- Bilder ---
  function canvas(label) {
    const c = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH, className: 'plate' }), g = c.getContext('2d');
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', label);
    g.fillStyle = '#f3e8cf'; g.fillRect(0, 0, WIDE, HIGH); g.fillStyle = '#cbb98d'; g.fillRect(0, HIGH - 5, WIDE, 1);
    return c;
  }
  // Gedruckt oder gezeichnet, also flach: ohne das Licht aus relief.js
  const printed = (draw) => (root.RELIEF ? root.RELIEF.lit([], draw) : draw());
  // Schiff aus der Liste, von der Seite. Alle Tafeln haben denselben Maßstab, damit man Längen vergleichen kann
  function plate(id) {
    const c = canvas(bookName(id)), d = SIM.defs[id];
    printed(() => root.ART.ship(c.getContext('2d'), d.kind, d.length, WIDE / 2, HIGH - 5, WIDE / METRES, 90, 0, true));
    return c;
  }
  const PENCIL = [[43, 42, 34], [93, 86, 70], [142, 133, 106], [188, 176, 140]];
  // Eigene Skizze: Bleistift statt Farbe, aus der Ferne grob. Ohne gemessene Länge füllt das Schiff immer dieselbe Breite
  function drawing(s, id) {
    const q = s.sketches[id], d = SIM.defs[id], c = canvas(T('sketchAria', { name: nameOf(s, id) })), g = c.getContext('2d');
    const size = q.len ? (WIDE / METRES) * (q.len / d.length) : Math.min(1.25, (WIDE * 0.82) / d.length), fine = SIM.clamp(1.25 - q.d / SIM.SKETCH.far, 0.35, 1);
    const w = Math.ceil(WIDE * fine), h = Math.ceil(HIGH * fine), k = root.ART.layer(w, h), kg = k.getContext('2d');
    printed(() => root.ART.ship(kg, d.kind, d.length, w / 2, h - 5 * fine, size * fine, q.a, 0, true));
    const img = kg.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 90) { img.data[i + 3] = 0; continue; }
      const light = (img.data[i] * 0.3 + img.data[i + 1] * 0.6 + img.data[i + 2] * 0.1) / 256;
      img.data.set(PENCIL[Math.min(3, Math.floor(light * 4))], i); img.data[i + 3] = 255;
    }
    kg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(k, 0, 0, w, h, 0, 0, WIDE, HIGH);
    return c;
  }
  // Was die Skizze taugt, als Text
  function quality(s, id) {
    const q = s.sketches[id];
    return [T(q.q >= SIM.SKETCH.good ? 'sketchGood' : Math.abs(Math.sin(q.a * Math.PI / 180)) < 0.5 ? 'sketchEnd' : 'sketchFar'), q.len ? T('sketchLen', { n: q.len }) : T('sketchNoLen')].join(' ');
  }

  // sheet, resume, say: Tafeln und Meldungen aus main.js, game(): die laufende Fahrt
  function create({ sheet, resume, say, game }) {
    const el = (tag, className, ...children) => { const e = document.createElement(tag); e.className = className; e.append(...children); return e; };
    const card = (picture, title, note, act) => {
      const b = el(act ? 'button' : 'div', 'shipCard', picture, el('b', '', title), el('small', '', note));
      if (act) { b.type = 'button'; b.addEventListener('click', act); }
      return b;
    };
    const facts = (id) => `${T('shipLength', { n: SIM.defs[id].length })} ${pick(SIM.defs[id].mark)}`;
    // Übersicht: oben die eigenen Kontakte, darunter die ganze Liste zum Blättern
    function open() {
      const s = game(), seen = Object.keys(s.sketches).filter((id) => s.ships.some((x) => x.id === id && x.sunkAt === undefined)).sort((a, b) => s.tags[a] - s.tags[b]);
      const mine = seen.map((id) => card(drawing(s, id), T('contactN', { n: s.tags[id] }), s.known[id] ? T('bookEntry', { name: bookName(s.known[id]) }) : T('bookOpen'), () => compare(id)));
      sheet(T('bookTitle'), [T(mine.length ? 'bookText' : 'bookNone'), ...(mine.length ? [el('div', 'shipCards', ...mine)] : []), el('h2', '', T('bookAll')), el('div', 'shipCards', ...SIM.BOOK.map((id) => card(plate(id), bookName(id), facts(id))))],
        [[T('continue'), resume]], 0, 'book');
    }
    // Vergleich: Die Skizze bleibt beim Blättern oben stehen
    function compare(id) {
      const s = game(), name = T('contactN', { n: s.tags[id] });
      const enter = (as) => () => {
        SIM.identify(s, id, as); SOUND.play('lock');
        const task = s.plan.goals.find((q) => q.type === 'identify'), full = task && task.ids.every((x) => s.known[x]) && !SIM.met(s, task);
        document.getElementById('sheet').hidden = true; resume(); say(T(full ? 'bookDoubt' : 'bookDone', { contact: name, name: bookName(as) }));
      };
      const list = SIM.BOOK.map((as) => { const b = card(plate(as), bookName(as), facts(as), enter(as)); b.setAttribute('aria-pressed', String(s.known[id] === as)); return b; });
      sheet(name, [el('div', 'sketch', drawing(s, id), el('p', '', quality(s, id))), T('bookWhich'), el('div', 'shipCards', ...list)],
        [...(s.known[id] ? [[T('bookClear'), () => { SIM.identify(s, id, null); open(); }]] : []), [T('back'), open]], undefined, 'book');
    }
    return { open };
  }
  root.SHIPBOOK = { nameOf, bookName, create };
  if (typeof module !== 'undefined') module.exports = root.SHIPBOOK;
})(globalThis);
