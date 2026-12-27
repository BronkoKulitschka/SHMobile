// Erzeugt Screenshots (1080 × 1920) und Vorstellungsgrafik (1024 × 500) für Google Play in store/<Sprache>/images.
// Braucht Playwright mit Chromium. Aufruf: node tools/store-shots.js
const path = require('node:path'), http = require('node:http'), fs = require('node:fs');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const f = path.join(root, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

// Fahrt neben einem Schiff: weit genug weg, dass es ganz im Bild ist
function meet({ range, side, depth, type, view, zoom }) {
  const g = NEBELSUND.game, b = g.boat, near = g.ships.find((s) => s.id === type) || g.ships[0], a = (near.heading + side) * Math.PI / 180;
  b.x = near.x + Math.sin(a) * range; b.y = near.y - Math.cos(a) * range; b.depth = depth; b.depthOrder = depth ? 1 : 0; b.speed = 1; b.throttle = 1;
  NEBELSUND.open(view); NEBELSUND.advance(0.1);
  VIEWS.scope.bearing = SIM.bearing(b, near); VIEWS.scope.zoom = zoom;
  for (let i = 0; i < 25; i++) { VIEWS.scope.bearing = SIM.bearing(b, near); NEBELSUND.advance(0.1); }
}

(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch();
  try {
    for (const [lang, store] of [['de', 'de-DE'], ['en', 'en-US']]) {
      const dir = path.join(root, 'store', store, 'images');
      fs.mkdirSync(dir, { recursive: true });
      const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: store, serviceWorkers: 'block' });
      page.setDefaultTimeout(5000);
      page.on('pageerror', (e) => { console.error(lang, e.message); process.exitCode = 1; });
      await page.addInitScript(() => {
        localStorage.setItem('nebelsund-logbuch-1', JSON.stringify({ trips: 9, wins: 7, best: 14, sunk: 16 }));
        localStorage.setItem('nebelsund-karriere', JSON.stringify({ version: 1, best: { first: { stars: 3, points: 340 }, watch: { stars: 3, points: 300 }, pickup: { stars: 2, points: 200 }, tanker: { stars: 3, points: 420 }, mail: { stars: 2, points: 240 } }, upgrades: { hull: 1, motor: 1 } }));
      });
      await page.goto(url); await page.waitForFunction(() => window.NEBELSUND); await page.evaluate(() => document.fonts.ready);
      const shot = async (name) => { await page.waitForTimeout(250); await page.evaluate(() => { document.getElementById('message').textContent = ''; }); await page.screenshot({ path: path.join(dir, name + '.png') }); };
      const press = (text) => page.locator('button:visible', { hasText: text }).first().click();
      const T = (key) => page.evaluate((k) => I18N.T(k), key);
      const sail = async (mission) => {
        await page.reload(); await page.waitForFunction(() => window.NEBELSUND);
        await page.evaluate(() => localStorage.removeItem('nebelsund-spielstand-1'));
        await press(await T('career')); await press(await T('missions'));
        await press(await T('mis_' + mission)); await press(await T('toBoat')); await press(await T('castOff'));
      };
      await shot('1-menu');
      await sail('tanker');
      await page.evaluate(meet, { range: 420, side: 80, depth: 12, view: 'look', zoom: 1 }); await shot('2-periscope');
      await page.evaluate(() => NEBELSUND.open('sea')); await shot('3-chart');
      await page.evaluate(() => NEBELSUND.open('control')); await shot('4-control');
      await sail('mail');
      await page.evaluate(meet, { range: 1000, side: 100, depth: 0, view: 'look', zoom: 4 }); await shot('5-bridge');
      await page.reload(); await page.waitForFunction(() => window.NEBELSUND);
      await press(await T('career')); await press(await T('missions')); await shot('6-missions');
      await page.reload(); await page.waitForFunction(() => window.NEBELSUND);
      await press(await T('editor')); await press(await T('chNew')); await press(await page.evaluate(() => I18N.T('chClassic', { name: WORLD.title }))); await shot('7-editor');
      await page.close();

      const wide = await browser.newPage({ viewport: { width: 1024, height: 500 }, locale: store, serviceWorkers: 'block' });
      await wide.goto(url); await wide.waitForFunction(() => window.NEBELSUND); await wide.evaluate(() => document.fonts.ready);
      await wide.addStyleTag({ content: '#game{max-width:none!important}#menu{justify-content:flex-start!important;padding:44px 0 0!important}#menuPanel{display:none!important}#menuTitle{font-size:120px!important;text-align:center!important}' });
      await wide.waitForTimeout(400);
      await wide.screenshot({ path: path.join(dir, 'feature.png') });
      await wide.close();
    }
  } finally { await browser.close(); server.close(); }
})();
