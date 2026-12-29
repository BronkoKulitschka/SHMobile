const test = require('node:test');
const assert = require('node:assert');
for (const f of ['i18n', 'world', 'craft', 'drills', 'sim', 'detent', 'art', 'fleet', 'water', 'beams', 'swell', 'stations', 'views', 'radio', 'engine', 'tubes']) require(`../app/${f}.js`);
const { ART, STATIONS, VIEWS, I18N, DRILLS } = globalThis;

const SIZE = { w: 120, h: 44 }, AREA = { left: 4, right: 356, top: 4, bottom: 560 };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const arrange = (plan, list, y, taken = []) => STATIONS.arrange(list, Object.fromEntries(list.map((d) => [d.id, SIZE])), AREA, taken, y + plan.cy - plan.r, y + plan.cy + plan.r);

test('Jeder Raum hat eine Ansicht und einen Namen', () => {
  for (const q of STATIONS.LIST) {
    assert.equal(typeof VIEWS[q.id], 'function', q.id);
    for (const depth of [0, 12]) assert.ok(q.name({ boat: { depth } }) in I18N.TEXTS.de, q.id);
  }
});

test('Jedes Boot und Schiff hat zu jedem Raum einen Zugang, nur den Torpedoraum haben allein U-Boote, und Tippen darauf öffnet ihn', () => {
  for (const [type, plan] of Object.entries(ART.PLANS)) {
    const list = STATIONS.doors(plan, 40, 100);
    assert.deepEqual(list.map((d) => d.id), STATIONS.LIST.map((q) => q.id).filter((id) => id !== 'torpedo' || !plan.surface), type);
    for (const d of list) {
      assert.equal(STATIONS.hit(list, d.x + d.w / 2, d.y + d.h / 2, 10), d.id, type);
      assert.ok(d.x >= 40 && d.x + d.w <= 40 + plan.w, `${type} ${d.id}`);
    }
    assert.equal(STATIONS.hit(list, 0, 0, 10), null);
  }
});

test('Schilder überdecken sich nicht, auch nicht mit weiteren Räumen und Knöpfen am Rand', () => {
  const more = [...STATIONS.LIST, ...['charges', 'bunks'].map((id) => ({ id, at: [id] }))];
  const tools = [{ x: 250, y: 64, w: 100, h: 140 }];
  for (const type of ['small', 'standard', 'cruiser']) for (const y of [120, 250, 380]) {
    const plan = ART.planOf(type), list = STATIONS.doors(plan, 48, y, more), signs = arrange(plan, list, y, tools);
    signs.forEach((a, i) => {
      assert.ok(a.x >= AREA.left && a.x + a.w <= AREA.right && a.y >= AREA.top && a.y + a.h <= AREA.bottom, `${type} ${y}`);
      for (const b of [...signs.slice(i + 1), ...tools]) assert.ok(!overlap(a, b), `${type} ${y} ${list[i].id}`);
    });
  }
});

test('Übungen nennen nur Ansichten, die es gibt', () => {
  for (const d of Object.values(DRILLS.DRILLS)) for (const q of d.steps) if (q.view) assert.equal(typeof VIEWS[q.view], 'function');
});

test('Auch wenn rundherum alles voll ist, liegt kein Schild auf einem anderen', () => {
  const area = { left: 4, right: 316, top: 4, bottom: 252 }, plan = ART.planOf('standard');
  const list = STATIONS.doors(plan, 30, 120, STATIONS.LIST), sizes = Object.fromEntries(STATIONS.LIST.map((q) => [q.id, { w: 120, h: 40 }]));
  const signs = STATIONS.arrange(list, sizes, area, [{ x: 0, y: 0, w: 320, h: 90 }, { x: 0, y: 170, w: 320, h: 90 }], 90, 150);
  signs.forEach((a, i) => signs.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.x},${a.y} ${b.x},${b.y}`)));
});
