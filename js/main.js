// Nur für Apps, die vor dem Umzug nach app/ installiert wurden: Deren gespeicherte Startseite lädt noch diese Datei.
// Sie räumt die alte Fassung weg und lädt einmal neu. Spielstände bleiben erhalten.
(async function () {
  try { if (sessionStorage.getItem('nebelsund-repair')) return; sessionStorage.setItem('nebelsund-repair', '1'); } catch { return; }
  try {
    for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === new URL('./', location.href).href) await r.unregister();
    for (const k of await caches.keys()) if (k.startsWith('nebelsund-')) await caches.delete(k);
  } catch { /* Neu laden hilft auch ohne Aufräumen */ }
  location.replace('./?r=' + Date.now());
})();
