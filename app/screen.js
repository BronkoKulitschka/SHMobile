// Anordnung und Vergrößerung für große Bildschirme.
// Handys und kleine Fenster bleiben unverändert (k = 1). Auf Desktop-Größen steht die Bedienung rechts neben dem Bild
// (Klasse desktop, siehe style.css), und die ganze Oberfläche wächst mit dem Fenster (--ui an <html>).
// Alles in #game rechnet deshalb in eigenen Pixeln: Positionen von Maus und Elementen immer über at() und box() holen.
(function (root) {
  const STEP = 0.25, MAX = 6;
  const fit = (v) => Math.min(MAX, Math.max(1, Math.floor(v / STEP) * STEP));
  // Fenstergröße in CSS-Pixeln → { desktop, k }
  function plan(w, h) {
    if (w >= 800 && h > 560 && w > h) return { desktop: true, k: fit(Math.min(w / 1100, h / 620)) };
    if (w >= 700 && h >= w) return { desktop: false, k: fit(Math.min(w / 560, h / 860)) }; // hohes Fenster: Handy-Ansicht, nur größer
    return { desktop: false, k: 1 };
  }
  const now = { desktop: false, k: 1 }, watchers = [];
  function update() {
    Object.assign(now, plan(root.innerWidth, root.innerHeight));
    const page = document.documentElement;
    page.style.setProperty('--ui', now.k); page.classList.toggle('desktop', now.desktop); page.classList.toggle('scaled', now.k > 1);
    for (const act of watchers) act();
  }
  const at = (e) => ({ x: e.clientX / now.k, y: e.clientY / now.k });
  function box(el) {
    const { left, top, width, height } = el.getBoundingClientRect(), k = now.k;
    return { left: left / k, top: top / k, width: width / k, height: height / k, right: (left + width) / k, bottom: (top + height) / k };
  }
  // Größe eines Bildpixels: etwa 360 Bildpixel in der Breite, am Desktop etwa 500, aber immer eine ganze Zahl echter Bildschirmpixel
  function pixelSize({ width, height }, minHeight) {
    const dpr = (root.devicePixelRatio || 1) * now.k;
    return Math.max(1, Math.min(Math.round((width * dpr) / (now.desktop ? 500 : 360)), Math.floor((height * dpr) / minHeight))) / dpr;
  }
  root.SCREEN = { plan, at, box, pixelSize, get desktop() { return now.desktop; }, onChange(act) { watchers.push(act); } };
  if (typeof document !== 'undefined') { update(); root.addEventListener('resize', update); }
  if (typeof module !== 'undefined') module.exports = root.SCREEN;
})(globalThis);
