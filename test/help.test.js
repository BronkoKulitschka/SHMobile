const test = require('node:test');
const assert = require('node:assert');
const HELP = require('../app/help.js');
const { DRILLS } = require('../app/drills.js');
require('../app/i18n.js');

test('Jedes Hilfethema gibt es in beiden Sprachen mit gleich vielen Absätzen und ohne offene Platzhalter', () => {
  for (const { id } of HELP.TOPICS) {
    const [de, en] = ['de', 'en'].map((lang) => HELP.read(id, lang));
    assert.ok(de.title && en.title && de.lines.length > 2, id);
    assert.equal(de.lines.length, en.lines.length, id);
    assert.equal(HELP.find(id).de.length, 2); assert.equal(HELP.find(id).en.length, 2);
    assert.doesNotMatch(JSON.stringify([de, en]), /undefined|[{|}]\w|NaN/, id);
  }
});

test('Jeder Raum und jedes Kapitel im Tutorial hat ein Hilfethema', () => {
  for (const station of ['control', 'engine', 'sea', 'radio', 'look', 'torpedo']) assert.ok(HELP.find(HELP.forStation(station)), station);
  for (const [id, d] of Object.entries(DRILLS)) if (d.chapter) assert.ok(HELP.find(d.help), id);
});
