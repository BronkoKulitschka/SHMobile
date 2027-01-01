// Feinere Bildpunkte am Desktop: verdoppelt fertige Pixelgrafik und rundet dabei Treppen an schrägen Kanten ab (Scale2x).
(function (root) {
  // from: w × h Bildpunkte als Uint32Array, to: viermal so viele. Gleiche Nachbarn über Eck füllen die Ecke eines Punkts,
  // aber nur an einer echten Kante, sonst verklumpt die Rasterung
  function double(from, w, h, to = new Uint32Array(w * h * 4)) {
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const c = from[i], a = y ? from[i - w] : c, d = y < h - 1 ? from[i + w] : c, l = x ? from[i - 1] : c, r = x < w - 1 ? from[i + 1] : c, o = y * w * 4 + x * 2, low = o + w * 2;
      to[o] = to[o + 1] = to[low] = to[low + 1] = c;
      if (a === d || l === r || !x || !y || x === w - 1 || y === h - 1) continue;
      if (l === a && from[i - w - 1] === l) to[o] = l;
      if (a === r && from[i - w + 1] === r) to[o + 1] = r;
      if (l === d && from[i + w - 1] === l) to[low] = l;
      if (d === r && from[i + w + 1] === r) to[low + 1] = r;
    }
    return to;
  }
  // Zeichnet mit draw(g) ein Bild von w × h und gibt es doppelt so groß zurück. slot: Dieselbe Fläche wird beim nächsten Mal wieder benutzt
  const slots = {};
  function twice(slot, w, h, draw) {
    let q = slots[slot];
    if (!q || q.w !== w || q.h !== h) {
      const small = ART.layer(w, h), big = ART.layer(w * 2, h * 2), k = big.getContext('2d');
      q = slots[slot] = { w, h, g: small.getContext('2d', { willReadFrequently: true }), big, k, img: k.createImageData(w * 2, h * 2) };
    }
    q.g.globalAlpha = 1; q.g.clearRect(0, 0, w, h); draw(q.g);
    double(new Uint32Array(q.g.getImageData(0, 0, w, h).data.buffer), w, h, new Uint32Array(q.img.data.buffer));
    q.k.putImageData(q.img, 0, 0);
    return q.big;
  }
  root.FINE = { double, twice };
  if (typeof module !== 'undefined') module.exports = root.FINE;
})(globalThis);
