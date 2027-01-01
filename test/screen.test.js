const test = require('node:test');
const assert = require('node:assert');
const { plan } = require('../app/screen.js');

test('Handys bleiben hochkant und quer unverändert', () => {
  for (const [w, h] of [[320, 568], [360, 640], [430, 932], [844, 390], [932, 430], [960, 540]]) assert.deepEqual(plan(w, h), { desktop: false, k: 1 }, `${w}×${h}`);
});

test('Desktop-Größen bekommen die breite Anordnung und wachsen mit dem Fenster', () => {
  for (const [w, h, k] of [[1024, 768, 1], [1366, 650, 1], [1920, 1080, 1.5], [2560, 1440, 2.25], [3440, 1440, 2.25], [3840, 2160, 3.25]]) {
    assert.deepEqual(plan(w, h), { desktop: true, k }, `${w}×${h}`);
    if (k > 1) assert.ok(w / k >= 1100 && h / k >= 620, 'die Oberfläche behält genug Platz');
  }
});

test('Hohe Fenster zeigen die Handy-Ansicht größer', () => {
  assert.deepEqual(plan(960, 1080), { desktop: false, k: 1.25 });
  assert.deepEqual(plan(768, 1024), { desktop: false, k: 1 });
});

test('Feine Bildpunkte nur am Desktop, immer ganze Bildschirmpixel', () => {
  const { pixelSize, unit } = require('../app/screen.js');
  assert.equal(pixelSize({ width: 360, height: 500 }, 180), 1);
  assert.equal(pixelSize({ width: 1410, height: 1080 }, 180, 760), 2); assert.equal(pixelSize({ width: 1026, height: 650 }, 180, 760), 1);
  assert.equal(unit, 1);
});
