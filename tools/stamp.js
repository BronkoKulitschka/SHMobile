// Trägt eine Versionskennung aus dem Inhalt aller Spieldateien in index.html und sw.js ein.
// Dazu kommt die Versionsnummer mit Datum, die das Hauptmenü zeigt: immer eins höher als auf main.
// Nach jeder Änderung aufrufen: npm run stamp. Der Test schlägt fehl, wenn das vergessen wurde.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f));
const strip = {
  'index.html': (s) => s.replace(/data-(version|build|date)="[^"]*"/g, 'data-$1=""').replace(/\?v=\w+/g, '?v='),
  'sw.js': (s) => s.replace(/const VERSION = '[^']*'/, "const VERSION = ''"),
};
function version() {
  const hash = crypto.createHash('sha256');
  for (const f of Object.keys(strip)) hash.update(strip[f](read(f).toString()));
  for (const dir of ['app', 'vendor', 'fonts', 'icons']) for (const f of fs.readdirSync(path.join(root, dir)).sort()) hash.update(f).update(read(`${dir}/${f}`));
  return hash.update(read('manifest.webmanifest')).digest('hex').slice(0, 10);
}
const info = (html) => ({ hash: /data-version="([^"]*)"/.exec(html)?.[1], build: Number(/data-build="(\d+)"/.exec(html)?.[1] || 0) });
function mainPage() {
  try { return execFileSync('git', ['show', 'origin/main:index.html'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; }
}
// Mehrmals stempeln im selben Zweig zählt nur einmal. Ohne Kenntnis von main zählt jede inhaltliche Änderung.
function nextBuild(v, here, main) {
  if (here.hash === v) return Math.max(here.build, main.build + (main.hash === v ? 0 : 1));
  return main.build ? main.build + 1 : here.build + 1;
}
if (require.main === module) {
  const v = version();
  const here = info(read('index.html').toString()), build = nextBuild(v, here, info(mainPage()));
  const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const write = (f, change) => fs.writeFileSync(path.join(root, f), change(read(f).toString()));
  write('index.html', (s) => s.replace(/data-version="[^"]*"/, `data-version="${v}"`).replace(/\?v=\w+/g, `?v=${v}`));
  if (here.hash !== v || here.build !== build) write('index.html', (s) => s.replace(/data-build="[^"]*"/, `data-build="${build}"`).replace(/data-date="[^"]*"/, `data-date="${date}"`));
  write('sw.js', (s) => s.replace(/const VERSION = '[^']*'/, `const VERSION = '${v}'`));
  console.log('Version', build, v);
}
module.exports = { version, nextBuild };
