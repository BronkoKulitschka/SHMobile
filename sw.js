// Offline-Betrieb: Eine Fassung wird immer als Ganzes gespeichert und als Ganzes ausgeliefert.
// So treffen nie Dateien aus zwei Versionen aufeinander. Eine neue Fassung meldet das Hauptmenü (main.js), sie startet über den Knopf dort oder beim nächsten Öffnen.
const PREFIX = 'nebelsund-';
const VERSION = '1abefe0016'; // setzt tools/stamp.js
const CACHE = PREFIX + VERSION;
const APP = ['style.css', 'arcade.css', 'screen.js', 'i18n.js', 'coasts.js', 'coast.js', 'regions.js', 'world.js', 'craft.js', 'drills.js', 'sim.js', 'detent.js', 'charts.js', 'missions.js', 'career.js', 'shipbook.js', 'relief.js', 'kit.js', 'art.js', 'solid.js', 'fine.js', 'fleet.js', 'normals.js', 'water.js', 'beams.js', 'swell.js', 'wake.js', 'table.js', 'stations.js', 'optics.js', 'bridge.js', 'views.js', 'radio.js', 'engine.js', 'tubes.js', 'scenes.js', 'soundscape.js', 'sound.js', 'net.js', 'meet.js', 'arena.js', 'picker.js', 'editor.js', 'board.js', 'arcade.js', 'help.js', 'main.js'].map((f) => `app/${f}?v=${VERSION}`);
const VENDOR = ['jsqr.js', 'qrcode.js'].map((f) => `vendor/${f}?v=${VERSION}`);
const FILES = [...APP, ...VENDOR, 'manifest.webmanifest', 'fonts/vt323.woff2', 'fonts/pixelify-sans.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];

async function store() {
  const start = await fetch('./?v=' + VERSION, { cache: 'reload' });
  const html = await start.clone().text();
  // Der Server kann kurz nach einem Update noch die alte Startseite liefern. Dann später erneut versuchen.
  if (!start.ok || !html.includes(`data-version="${VERSION}"`)) throw new Error('Startseite passt nicht zur Version');
  const cache = await caches.open(CACHE);
  // Schon geladene Dateien dieser Fassung bleiben liegen, wenn das Laden beim letzten Mal abgebrochen ist
  await Promise.all(FILES.map(async (f) => { if (!(await cache.match(f))) await cache.add(new Request(f, { cache: 'reload' })); }));
  await cache.put('./', start);
}
self.addEventListener('install', (e) => { e.waitUntil(store().then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  // Unter github.io teilen sich mehrere Seiten den Speicher, deshalb nur eigene Einträge löschen.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || fetch(e.request)));
});
