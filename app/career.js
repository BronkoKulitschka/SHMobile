// Karriere ohne Darstellung: Sterne, Ansehen, Ränge und Ausbauten. Der Zustand ist reines JSON.
// Ansehen zählt je Einsatz nur im besten Ergebnis. So lohnt sich Wiederholen, ohne dass man Punkte sammeln muss.
(function (root) {
  const SIM = root.SIM || require('./sim.js');
  const { MISSIONS } = root.MISSIONS || require('./missions.js');

  const POINTS = { star: 100, ship: 40 };
  // Nötiges Ansehen je Rang, Namen rank0 bis rank7 in i18n.js
  const RANKS = [0, 150, 450, 850, 1300, 1800, 2400, 3000];
  // Ausbauten: Kosten je Stufe und Wirkung auf boat.mods (siehe craftOf in sim.js)
  const UPGRADES = {
    hull: { costs: [150, 300], mod: (n) => ({ hull: 3 * n }) },
    motor: { costs: [150, 300], mod: (n) => ({ noise: 1 - 0.15 * n }) },
    battery: { costs: [100, 200], mod: (n) => ({ battery: 1 + 0.25 * n }) },
    tubes: { costs: [150, 300], mod: (n) => ({ reload: 1 - 0.2 * n }) },
    rack: { costs: [200, 350], mod: (n) => ({ ammo: n }) },
    crew: { costs: [100, 200], mod: (n) => ({ crew: 1 + 0.4 * n }) },
    decoys: { costs: [100, 200], mod: (n) => ({ decoys: n }) },
  };

  const fresh = () => ({ version: 1, best: {}, upgrades: {}, sunk: 0, trips: 0 });
  // Unbekannte oder beschädigte Einträge fallen weg
  function read(saved) {
    const c = fresh(), whole = (v, max) => (Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0);
    if (!saved || saved.version !== 1) return c;
    for (const m of MISSIONS) { const b = saved.best?.[m.id]; if (b && whole(b.stars, 3)) c.best[m.id] = { stars: whole(b.stars, 3), points: whole(b.points, 5000) }; }
    for (const [id, u] of Object.entries(UPGRADES)) { const n = whole(saved.upgrades?.[id], u.costs.length); if (n) c.upgrades[id] = n; }
    c.sunk = whole(saved.sunk, 1e6); c.trips = whole(saved.trips, 1e6);
    return c;
  }
  const total = (c) => Object.values(c.best).reduce((n, b) => n + b.points, 0);
  const spent = (c) => Object.entries(c.upgrades).reduce((n, [id, level]) => n + UPGRADES[id].costs.slice(0, level).reduce((a, b) => a + b, 0), 0);
  const free = (c) => Math.max(0, total(c) - spent(c));
  const rank = (points) => RANKS.filter((n) => points >= n).length - 1;
  const stars = (c, id) => c.best[id]?.stars || 0;
  // Der nächste Einsatz öffnet sich, sobald der vorige geschafft ist
  const unlocked = (c, id) => { const i = MISSIONS.findIndex((m) => m.id === id); return i === 0 || (i > 0 && stars(c, MISSIONS[i - 1].id) > 0); };
  const next = (c) => MISSIONS.find((m) => !stars(c, m.id)) || null;

  const cost = (c, id) => UPGRADES[id].costs[c.upgrades[id] || 0] ?? null;
  function buy(c, id) {
    const price = cost(c, id);
    if (price === null || price > free(c)) return false;
    c.upgrades[id] = (c.upgrades[id] || 0) + 1;
    return true;
  }
  const mods = (c) => Object.assign({}, ...Object.entries(c.upgrades).map(([id, n]) => UPGRADES[id].mod(n)));

  // Ein Stern für den Auftrag, einer für das Zusatzziel, einer für ein kaum beschädigtes Boot
  const starList = (game) => (game.status === 'won' ? [true, SIM.bonusMet(game), game.boat.hull >= game.boat.maxHull * 0.7] : [false, false, false]);
  function score(game) {
    const list = starList(game), n = list.filter(Boolean).length;
    const ships = game.ships.filter((x) => x.sunkAt !== undefined && !SIM.isEscort(x.id)).reduce((sum, x) => sum + (SIM.defs[x.id].worth || POINTS.ship), 0);
    return { list, stars: n, points: n ? n * POINTS.star + ships : 0 };
  }
  // Rechnet einen beendeten Einsatz an und nennt, was neu ist
  function record(c, game) {
    const id = game.plan.id, result = score(game), before = total(c), old = c.best[id];
    c.trips++; c.sunk += game.sunk;
    if (result.stars) c.best[id] = { stars: Math.max(result.stars, old?.stars || 0), points: Math.max(result.points, old?.points || 0) };
    return { ...result, gained: total(c) - before, rank: rank(total(c)), promoted: rank(total(c)) > rank(before), opened: !old && result.stars ? next(c) : null };
  }
  root.CAREER = { RANKS, UPGRADES, fresh, read, total, free, rank, stars, unlocked, next, cost, buy, mods, score, record };
  if (typeof module !== 'undefined') module.exports = root.CAREER;
})(globalThis);
