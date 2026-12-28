// Räume des Boots, die man von der Übersicht aus betritt.
// Neuer Raum: Eintrag in LIST, eine Ansicht VIEWS[id] in views.js, Knöpfe dazu in tools() in main.js und der Name in i18n.js.
//   id: Name der Ansicht
//   at: wo der Raum im Schnittbild liegt. Entweder eine Raumart aus PLANS[…].rooms oder eine Stelle aus PLANS[…].spots
//       (beides in fleet.js). Es gilt der erste Treffer, denn nicht jedes Boot hat jeden Raum. Ohne Treffer fehlt der Zugang.
//   name: Textschlüssel, abhängig vom Spielzustand
//   news: true = rote Lampe am Schild, dort ist etwas zu tun
//   solo: gibt es nicht in der Arcade-Runde, dort horcht und meldet die Besatzung selbst
(function (root) {
  // Reihenfolge: Wer zuerst kommt, bekommt sein Schild am dichtesten am Raum. Vom Rand zur Mitte kreuzen sich die Linien nicht.
  const LIST = [
    { id: 'engine', at: ['engine'], name: () => 'engineRoom', news: (s) => ENGINE.trouble(s), solo: true },
    { id: 'radio', at: ['radio'], name: () => 'radioRoom', news: (s) => RADIO.unread(s), solo: true },
    { id: 'sea', at: ['chart', 'control', 'radio'], name: () => 'map' },
    { id: 'look', at: ['tower'], name: (s) => (SIM.isSurfaced(s) ? 'bridge' : 'periscope') },
  ];

  const open = (game) => LIST.filter((q) => !q.solo || !game.arcade);

  // Fläche des Raums relativ zur Rumpfmitte: { x, y, w, h }
  function spot(plan, station) {
    for (const kind of station.at) {
      if (plan.spots?.[kind]) { const [x, y, w, h] = plan.spots[kind]; return { x, y, w, h, high: true }; }
      const room = plan.rooms.find((r) => r[0] === kind);
      if (room) return { x: room[1], y: (room[3] || 0) - 12, w: room[2], h: 26, high: false };
    }
    return null;
  }
  // Alle betretbaren Räume eines Boots, dessen Schnittbild bei ox, oy liegt
  const doors = (plan, ox, oy, list = LIST) => list.map((station) => ({ id: station.id, station, ...spot(plan, station) })).filter((d) => d.w).map((d) => ({ ...d, x: d.x + ox + plan.cx, y: d.y + oy + plan.cy }));

  // Welcher Raum liegt unter dem Finger? Räume sind klein, deshalb zählt auch knapp daneben.
  function hit(list, x, y, reach) {
    const off = (d) => Math.hypot(Math.max(d.x - x, 0, x - d.x - d.w), Math.max(d.y - y, 0, y - d.y - d.h));
    const best = list.reduce((a, d) => (!a || off(d) < off(a) ? d : a), null);
    return best && off(best) <= reach ? best.id : null;
  }

  // Verteilt die Schilder um das Boot, ohne dass sie sich, andere Knöpfe (taken) oder den Bildrand überdecken.
  // sizes: Größe je Schild, area: { left, right, top, bottom }, deck und keel: Ober- und Unterkante des Rumpfs
  function arrange(list, sizes, area, taken, deck, keel) {
    const placed = [], gap = 3;
    const free = (r, others = taken) => r.x >= area.left && r.x + r.w <= area.right && r.y >= area.top && r.y + r.h <= area.bottom
      && ![...others, ...placed].some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
    for (const d of list) {
      const { w, h } = sizes[d.id], middle = SIM.clamp(d.x + d.w / 2 - w / 2, area.left, Math.max(area.left, area.right - w));
      const below = [], above = [];
      for (let row = 0; row < 4; row++) {
        const down = keel + gap + row * (h + gap), up = deck - gap - h - row * (h + gap);
        for (const x of [middle, area.left, area.right - w]) below.push({ x, y: down });
        for (const x of [d.x + d.w + 8, d.x - w - 8, area.left, area.right - w]) above.push({ x, y: up });
      }
      const tries = (d.high ? [...above, ...below] : [...below, ...above]).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), w, h }));
      // Auf sehr kleinen Bildschirmen reicht das nicht: dann irgendeine freie Stelle dicht am Wunschplatz, notfalls über einem Hinweis
      const anywhere = () => {
        const all = []; for (let y = area.top; y + h <= area.bottom; y += 4) for (let x = area.left; x + w <= area.right; x += 4) all.push({ x, y, w, h });
        const far = (p) => Math.hypot(p.x - tries[0].x, p.y - tries[0].y); all.sort((p, q) => far(p) - far(q));
        return all.find((p) => free(p)) || all.find((p) => free(p, []));
      };
      placed.push(tries.find((p) => free(p)) || anywhere() || { ...tries[0], y: SIM.clamp(tries[0].y, area.top, Math.max(area.top, area.bottom - h)) });
    }
    return placed;
  }
  root.STATIONS = { LIST, open, doors, hit, arrange };
  if (typeof module !== 'undefined') module.exports = root.STATIONS;
})(globalThis);
