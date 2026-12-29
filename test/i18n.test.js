const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const I18N = require('../app/i18n.js');
const { DRILLS } = require('../app/drills.js');
const WORLD = require('../app/world.js');
const { MISSIONS } = require('../app/missions.js');
const CAREER = require('../app/career.js');
const SIM = require('../app/sim.js');

const marks = (s) => (s.match(/\{\w+\}/g) || []).sort();

test('Beide Sprachen haben dieselben Schlüssel und Platzhalter', () => {
  const { de, en } = I18N.TEXTS;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
  for (const k of Object.keys(de)) {
    assert.ok(de[k] && en[k], k);
    assert.deepEqual(marks(en[k]), marks(de[k]), k);
  }
});

test('Jeder im Code benutzte Schlüssel ist vorhanden', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const code = ['app/charts.js', 'app/main.js', 'app/views.js', 'app/stations.js', 'app/table.js', 'app/shipbook.js', 'app/optics.js', 'app/radio.js', 'app/engine.js', 'app/tubes.js', 'app/sim.js', 'app/arcade.js', 'app/arena.js', 'app/picker.js', 'app/board.js', 'app/editor.js', 'app/help.js', 'app/soundscape.js'].map(read).join('\n');
  const keys = [...code.matchAll(/\bT\('(\w+)'(?! \+)/g), ...code.matchAll(/'(ev[A-Z]\w+|bay[A-Z]\w+|ios\w+|arc[A-Z]\w+|ch[A-Z]\w+)'(?! \+)/g), ...read('index.html').matchAll(/data-(?:text|aria)="(\w+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 40);
  for (const k of keys) assert.ok(k in I18N.TEXTS.de, k);
});

test('Jede Übung hat einen Namen und Text für jeden Schritt', () => {
  for (const [id, d] of Object.entries(DRILLS)) {
    assert.ok(I18N.TEXTS.de['drill_' + id], id);
    for (let i = 0; i < Math.max(1, d.steps.length); i++) assert.ok(I18N.TEXTS.de[`drill_${id}_${i}`], `${id} ${i}`);
    if (d.chapter) assert.ok(I18N.TEXTS.de[`drill_${id}_done`], id);
  }
});

test('Schiffsnamen gibt es in beiden Sprachen', () => {
  for (const s of [...WORLD.ships, WORLD.escort, ...WORLD.more]) for (const f of [s.name, s.short]) assert.ok(typeof f === 'string' || (f.de && f.en), s.id);
});

test('Sprachwahl: gespeichert vor Gerätesprache, sonst Englisch', () => {
  assert.equal(I18N.pick('en', 'de-DE'), 'en');
  assert.equal(I18N.pick(null, 'de-AT'), 'de');
  assert.equal(I18N.pick(null, 'fr-FR'), 'en');
  assert.equal(I18N.pick('xx', undefined), 'en');
});

test('Einsätze, Ränge, Ausbauten und Anlagen haben Namen', () => {
  const need = [...MISSIONS.flatMap((m) => [`mis_${m.id}`, `mis_${m.id}_text`]), ...CAREER.RANKS.map((_, i) => 'rank' + i), ...Object.keys(CAREER.UPGRADES).map((k) => 'up_' + k), ...SIM.SYSTEMS.map((k) => 'sys_' + k)];
  for (const k of need) assert.ok(k in I18N.TEXTS.de, k);
});
