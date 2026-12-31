const test = require('node:test');
const assert = require('node:assert');
const KIT = require('../app/kit.js');
const SIM = require('../app/sim.js');
const top = (m) => Math.max(...m.parts.map((q) => q[2] + q[3]));

test('Baukasten: jedes Schiff im Spiel ist gebaut, in seiner echten Länge', () => {
  for (const id of SIM.BOOK) assert.equal(KIT.FLEET[SIM.defs[id].kind]?.length, SIM.defs[id].length, id);
});

test('Baukasten: jedes Teil steht auf dem Schiff und nicht darüber hinaus', () => {
  for (const id of Object.keys(KIT.FLEET)) for (const [x, w, y, h] of KIT.build(id).parts) assert.ok(Math.abs(x) + w / 2 <= 0.5 && w > 0 && h > 0 && y >= KIT.FLEET[id].deck, `${id}: ${x}, ${w}, ${y}`);
});

// Danach misst der Spieler die Entfernung. Wer die Höhe ändert, ändert auch die Messskala
test('Baukasten: Masthöhen', () => {
  const want = { cargo: 30, tanker: 26, liner: 30, ore: 27, ferry: 28.4, reefer: 29, destroyer: 31, escort: 28.4, collier: 29, timber: 25.8, mail: 31.8, bigtanker: 28 };
  for (const [id, high] of Object.entries(want)) assert.ok(Math.abs(top(KIT.build(id)) - high) < 0.01, `${id}: ${top(KIT.build(id))}`);
});

test('Baukasten: Schornsteine und Masten passen zum Erkennungsbuch', () => {
  const count = (id, ...names) => KIT.FLEET[id].parts.filter((q) => names.includes(q[0])).length, funnels = (id) => KIT.build(id).funnel.length;
  for (const [id, n] of Object.entries({ cargo: 1, tanker: 1, liner: 2, ore: 1, ferry: 1, reefer: 1, destroyer: 2, escort: 1, collier: 1, timber: 1, mail: 1, bigtanker: 2 })) assert.equal(funnels(id), n, id);
  assert.equal(count('cargo', 'cargoMast'), 2); assert.equal(count('collier', 'cargoMast'), 3); assert.equal(count('reefer', 'cargoMast'), 3);
  assert.equal(count('destroyer', 'gun'), 3); assert.equal(count('escort', 'gun'), 2);
});
