// Offline-Betrieb: Netz zuerst, damit Updates sofort ankommen, sonst die gespeicherte Fassung.
const PREFIX = 'nebelsund-';
const CACHE = PREFIX + 'v3';
const FILES = ['./', 'manifest.webmanifest', 'css/style.css', 'js/i18n.js', 'js/world.js', 'js/sim.js', 'js/art.js', 'js/views.js', 'js/main.js',
  'fonts/vt323.woff2', 'fonts/pixelify-sans.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];
const WAIT = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Unter github.io teilen sich mehrere Seiten den Speicher, deshalb nur eigene Einträge löschen.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  const stored = () => caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true }));
  const fresh = fetch(e.request, { cache: 'no-cache' }).then(async (r) => {
    if (r.ok) await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  const slow = new Promise((resolve) => setTimeout(resolve, WAIT)).then(stored).then((r) => r || fresh);
  e.respondWith(Promise.race([fresh, slow]).catch(() => stored().then((r) => r || Response.error())));
  e.waitUntil(fresh.catch(() => {}));
});
