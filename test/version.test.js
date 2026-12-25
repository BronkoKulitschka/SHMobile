const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../tools/stamp.js');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('Versionskennung ist aktuell (sonst: npm run stamp)', () => {
  const v = version(), html = read('index.html');
  assert.ok(html.includes(`data-version="${v}"`));
  assert.ok(read('sw.js').includes(`const VERSION = '${v}'`));
  const used = [...html.matchAll(/(?:src|href)="app\/([\w.]+)\?v=(\w+)"/g)];
  assert.ok(used.every((m) => m[2] === v));
  assert.deepEqual(used.map((m) => m[1]).sort(), fs.readdirSync(path.join(root, 'app')).sort());
});

test('Alle Spieldateien stehen in der Offline-Liste', () => {
  const sw = read('sw.js');
  for (const f of fs.readdirSync(path.join(root, 'app'))) assert.ok(sw.includes(`'${f}'`), f);
  for (const f of fs.readdirSync(path.join(root, 'vendor')).filter((x) => x.endsWith('.js'))) assert.ok(sw.includes(`'${f}'`), f);
  for (const [, f] of sw.matchAll(/'((?:fonts|icons)\/[^']+|manifest\.webmanifest)'/g)) assert.ok(fs.existsSync(path.join(root, f)), f);
});
