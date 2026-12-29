// Tafeln rund um den Einsatz: Karriere, Einsatzliste, Werft, Einsatzbesprechung, freie Fahrt und Ergebnis.
// Regeln stehen in career.js und missions.js. main.js übergibt in create(), was die Tafeln vom Spiel brauchen.
(function (root) {
  const { T, pickText } = I18N;
  const name = (id) => T('mis_' + id);
  const ships = (ids) => ids.map((id) => pickText(SIM.defs[id].name)).join(', ');
  const el = (tag, className, ...children) => { const e = document.createElement(tag); e.className = className; e.append(...children); return e; };
  function picture(width, height, draw, className) {
    const c = Object.assign(document.createElement('canvas'), { width, height, className });
    c.setAttribute('aria-hidden', 'true');
    draw(c.getContext('2d'), width, height);
    return c;
  }
  const scene = (kind, info = {}) => picture(320, 110, (g, w, h) => SCENES.draw(g, w, h, kind, 0, info), 'scene');
  const star = (on) => el('span', on ? 'star on' : 'star', on ? '★' : '☆');
  const starRow = (n) => { const s = el('span', 'stars', ...[0, 1, 2].map((i) => star(i < n))); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n}/3`); return s; };

  function goalText(q) {
    if (q.type === 'visit') return T('goal_visit', { n: q.hold });
    if (q.type === 'identify') return T('goal_identify', { n: q.ids.length });
    if (q.type === 'scan') return T('goal_scan', { ships: ships(q.ids) });
    if (q.ids) return T('goal_sinkIds', { ships: ships(q.ids) });
    return q.n === 1 ? T('goal_sink1') : T('goal_sink', { n: q.n });
  }
  const bonusText = (q) => (q.type === 'quiet' ? T('bonus_quiet') : q.type === 'shots' ? T('bonus_shots', { n: q.n }) : goalText(q));
  // Zeile mit Haken oder Kreis
  const line = (text, done) => el('p', done ? 'order done' : 'order', done ? '✓ ' : '○ ', text);

  // Auftrag im Pausenmenü
  function orders(game) {
    if (!game.plan) return [];
    const list = game.plan.goals.map((q) => line(goalText(q), SIM.met(game, q)));
    list.push(line(T('goal_home', { harbour: WORLD.harbour.name }), false));
    if (game.plan.bonus) list.push(line(T('bonusLine', { text: bonusText(game.plan.bonus) }), !['quiet', 'shots', 'time'].includes(game.plan.bonus.type) && SIM.bonusMet(game)));
    return list;
  }
  // Kurzfassung für die Kopfzeile: das erste offene Ziel
  function task(game) {
    const q = game.plan.goals.find((x) => !SIM.met(game, x));
    if (!q) return { name: T('goalHome'), value: T('goalHomeValue') };
    const { have, need } = SIM.goalState(game, q);
    return { name: T({ sink: 'sunk', scan: 'goalScan', identify: 'goalIdentify', visit: 'goalVisit' }[q.type]), value: `${have}/${need}` };
  }

  function create(ui) {
    const { sheet, chooseBoat, guarded, showMenu } = ui;
    function career() {
      const c = ui.readCareer(), n = CAREER.total(c), level = CAREER.rank(n), next = CAREER.next(c), left = CAREER.RANKS[level + 1] - n;
      const all = CAREER.RANKS.length - 1, medals = Math.min(6, Math.floor(Object.values(c.best).filter((b) => b.stars === 3).length));
      const badge = picture(24, 16, (g) => SCENES.rank(g, 0, 0, level), 'badge');
      const row = el('div', 'rankRow', badge, el('b', '', T('rank' + level)));
      if (medals) row.append(el('span', 'medals', ...Array.from({ length: medals }, (_, i) => picture(16, 28, (g) => SCENES.medal(g, 0, 0, i), 'medal'))));
      sheet(T('career'), [row, level < all ? T('careerPoints', { n, rank: T('rank' + (level + 1)), left }) : T('careerTop', { n }), ...(next ? [] : [T('careerAll')])], [
        ...(next ? [[T('careerNext', { name: name(next.id) }), () => briefing(next, career)]] : []),
        [T('missions'), missions], [T('yard'), yard], [T('mainMenu'), showMenu]]);
    }
    function missions() {
      const c = ui.readCareer(), list = el('div', 'missionList');
      const open = [];
      MISSIONS.MISSIONS.forEach((m, i) => {
        const free = CAREER.unlocked(c, m.id), b = el('button', '', `${i + 1}. ${free ? name(m.id) : T('locked', { name: name(m.id) })}`);
        b.type = 'button'; b.disabled = !free;
        if (free) { b.append(starRow(CAREER.stars(c, m.id))); open.push(b); }
        b.addEventListener('click', () => briefing(m, missions));
        list.append(b);
      });
      sheet(T('missions'), [T('missionsText'), list], [[T('back'), career]]);
    }
    function yard() {
      const c = ui.readCareer(), list = el('div', 'missionList'), money = CAREER.free(c);
      for (const [id, u] of Object.entries(CAREER.UPGRADES)) {
        const level = c.upgrades[id] || 0, cost = CAREER.cost(c, id), b = el('button', '', T(cost === null ? 'yardFull' : 'yardItem', { name: T('up_' + id), level, max: u.costs.length, cost }));
        b.type = 'button'; b.disabled = cost === null || cost > money;
        b.addEventListener('click', () => { if (CAREER.buy(c, id)) { ui.writeCareer(c); SOUND.news('evRefill'); } yard(); });
        list.append(b);
      }
      sheet(T('yard'), [T('yardText', { n: money }), list], [[T('back'), career]]);
    }
    function briefing(m, back) {
      const again = () => briefing(m, back);
      sheet(name(m.id), [scene('briefing'), T(`mis_${m.id}_text`), areaOf(m), T('swell', { text: T('swell' + m.swell) }), ...m.goals.map((q) => line(goalText(q))), line(T('bonusLine', { text: bonusText(m.bonus) })), line(T('starHull'))],
        [[T('toBoat'), () => guarded(() => chooseBoat(m, again), again)], [T('back'), back]]);
    }
    // Bild und Name des Seegebiets
    const areaOf = (m) => el('div', 'chartHead', EDITOR.thumb(m.chart, 96), el('p', '', T('briefArea', { name: EDITOR.nameOf(m.chart), harbour: REGIONS[m.chart.coast].harbour.name })));
    function freeTrip() {
      const saved = ui.readLevel(); let level = [0, 1, 2].includes(saved) ? saved : 0;
      const row = el('div', 'seg levels'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', T('freeLevel'));
      const mark = () => [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === level)));
      for (let i = 0; i < MISSIONS.LEVELS; i++) { const b = el('button', '', T('level' + i)); b.type = 'button'; b.addEventListener('click', () => { level = i; ui.writeLevel(i); mark(); }); row.append(b); }
      mark();
      sheet(T('freeTrip'), [scene('convoy'), T('freeText'), T('freeLevel') + ':', row], [[T('toBoat'), () => guarded(() => chooseBoat(MISSIONS.free(level, Math.random, place), freeTrip), freeTrip)],
        [T('freeMap', { name: placeName(place) }), pickPlace], [T('back'), showMenu]]);
    }
    // Seegebiet der freien Fahrt: null = jedes Mal ein anderes
    let place = null;
    const placeName = (id) => (id === null ? T('freeAny') : id === MISSIONS.HOME ? WORLD.title : pickText(REGIONS[id].name));
    function pickPlace() {
      const take = (id) => () => { place = id; freeTrip(); }, any = el('button', 'chartRow', T('freeAny'));
      any.type = 'button'; any.addEventListener('click', take(null));
      const rows = MISSIONS.PLACES.map((id) => (id === MISSIONS.HOME ? EDITOR.row(null, WORLD.title, T('freeHome'), take(id)) : EDITOR.row(CHARTS.region(id), placeName(id), T('chCoastNote'), take(id))));
      sheet(T('freeMaps'), [T('freeMapsText'), el('div', 'missionList', any, ...rows)], [[T('back'), freeTrip]]);
    }
    function result(game, min) {
      const won = game.status === 'won', plan = game.plan, mission = MISSIONS.find(plan.id), type = game.boat.type;
      const lines = [scene(won ? (mission ? 'victory' : 'harbour') : 'lost', { type })];
      if (!won) lines.push(T({ escaped: 'lostEscaped', ram: 'lostRam' }[game.reason] || 'lostHull'));
      const title = T(won ? 'wonTitle' : 'failedTitle'), sunk = `${T('sunk')}: ${game.sunk}`, time = T('resultMin', { n: min });
      if (plan.id === 'chart') return sheet(title, [...lines, sunk, time], [[T('chBack'), () => ui.afterChart(plan)], [T('mainMenu'), showMenu]]);
      if (!mission) return sheet(title, [...lines, sunk, time], [[T(won ? 'wonAgain' : 'retry'), freeTrip], [T('mainMenu'), showMenu]]);
      const c = ui.readCareer(), r = CAREER.record(c, game);
      ui.writeCareer(c);
      if (won) {
        const stars = el('p', 'result', starRow(r.stars)); lines.push(stars, T('resultStars', { name: name(plan.id), n: r.stars }));
        lines.push(line(plan.goals.map(goalText).join(', '), true), line(T('bonusLine', { text: bonusText(plan.bonus) }), r.list[1]), line(T('starHull'), r.list[2]));
        lines.push(r.gained ? T('resultPoints', { n: r.gained }) : T('resultSame'));
        if (r.promoted) lines.push(T('resultRank', { rank: T('rank' + r.rank) }));
        if (r.opened) lines.push(T('resultOpen', { name: name(r.opened.id) }));
      }
      lines.push(`${sunk}. ${time}`);
      const again = [T('retry'), () => briefing(mission, career)];
      sheet(title, lines, won ? [[T('career'), career], again, [T('mainMenu'), showMenu]] : [again, [T('career'), career], [T('mainMenu'), showMenu]]);
    }
    return { career, freeTrip, orders, task, result };
  }
  root.MISSIONBOARD = { create, goalText, bonusText };
})(globalThis);
