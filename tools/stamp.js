// Trägt eine Versionskennung aus dem Inhalt aller Spieldateien in index.html und sw.js ein.
// Nach jeder Änderung aufrufen: npm run stamp. Der Test schlägt fehl, wenn das vergessen wurde.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f));
const strip = {
  'index.html': (s) => s.replace(/data-version="[^"]*"/, 'data-version=""').replace(/\?v=\w+/g, '?v='),
  'sw.js': (s) => s.replace(/const VERSION = '[^']*'/, "const VERSION = ''"),
};
function version() {
  const hash = crypto.createHash('sha256');
  for (const f of Object.keys(strip)) hash.update(strip[f](read(f).toString()));
  for (const dir of ['app', 'vendor', 'fonts', 'icons']) for (const f of fs.readdirSync(path.join(root, dir)).sort()) hash.update(f).update(read(`${dir}/${f}`));
  return hash.update(read('manifest.webmanifest')).digest('hex').slice(0, 10);
}
if (require.main === module) {
  const v = version();
  const write = (f, change) => fs.writeFileSync(path.join(root, f), change(read(f).toString()));
  write('index.html', (s) => s.replace(/data-version="[^"]*"/, `data-version="${v}"`).replace(/\?v=\w+/g, `?v=${v}`));
  write('sw.js', (s) => s.replace(/const VERSION = '[^']*'/, `const VERSION = '${v}'`));
  console.log('Version', v);
}
module.exports = { version };
