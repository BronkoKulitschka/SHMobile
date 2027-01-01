// Volumetrisches Licht: Strahlen in Dunst und Wasser, gerechnet auf der Grafikkarte (WebGL 2).
// Von jedem Bildpunkt läuft ein Strahl zum Licht und zählt, wie viel davon frei liegt. Wolken, Land, Schiffe und das eigene Boot
// werfen so Schatten in den Dunst. Was im Weg steht, sammelt eine Maske in halber Auflösung (nur ihre Deckkraft zählt).
// Drei Arten: sun() für Sonne und Mond über Wasser, deep() für Lichtbahnen unter Wasser, cone() für Scheinwerfer und Leuchtfeuer.
// Ohne WebGL 2 melden alle false und zeichnen nichts. Ruckelt das Spiel wegen des Lichts, schaltet governor() es ab.
(function (root) {
  const HALF = 0.5; // Größe der Maske im Verhältnis zum Bild
  const NEAR = 25; // m: näher an der Kamera werden Scheinwerferkegel abgeschnitten

  const VERTEX = '#version 300 es\nin vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }';
  // box: Ausschnitt des Bildes in Bildpunkten (links, oben, Breite, Höhe). spot() rechnet mit y nach unten wie der 2D-Canvas.
  const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec4 box; uniform vec2 size; uniform sampler2D mask; uniform float time, power; uniform vec3 tone;
out vec4 color;
float bayer(ivec2 p) { p &= 3; int a = p.x ^ p.y; return float(((a & 1) << 3) | ((p.y & 1) << 2) | (a & 2) | ((p.y & 2) >> 1)) / 16.; }
vec2 spot() { return vec2(gl_FragCoord.x, box.w - gl_FragCoord.y) + box.xy; }
float clear(vec2 p) { vec2 q = p / size; return q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. ? 1. : 1. - texture(mask, q).a; }
void show(float v, float grain, float levels) { v = floor(clamp(v, 0., 1.) * levels + grain) / levels; color = vec4(tone * v, v); }
`;
  const SUN = HEAD + `uniform vec4 lamp; // Ort im Bild, Reichweite, Horizont
const int STEPS = 20;
void main() {
  vec2 p = spot(), way = lamp.xy - p; float grain = bayer(ivec2(p)), far = length(way), open = 0.;
  for (int i = 0; i < STEPS; i++) open += clear(p + way * (float(i) + grain) / float(STEPS));
  open /= float(STEPS);
  // Dunst ist nie ganz gleichmäßig: schmale Fächer, die sehr langsam wandern
  float a = atan(way.x, way.y), fan = .84 + .1 * sin(a * 23. + time * .05) + .06 * sin(a * 41. - time * .08);
  float sea = mix(1., .3, smoothstep(-6., 30., p.y - lamp.w)); // vor dem dunklen Wasser fällt der Dunst weniger auf
  show(power * sea * exp(-far / lamp.z) * open * open * fan, grain * .98, 14.);
}`;
  const DEEP = HEAD + `uniform vec4 lamp; // Ort des Lichts, Höhe der Oberfläche, Tiefe, in der es verlischt
const int STEPS = 16;
void main() {
  vec2 p = spot(); float grain = bayer(ivec2(p)), down = p.y - lamp.z;
  if (down < 0.) { color = vec4(0.); return; }
  vec2 way = (lamp.xy - p) * (down / (p.y - lamp.y)); // bis zur Oberfläche
  float open = 0.; for (int i = 0; i < STEPS; i++) open += clear(p + way * (float(i) + grain) / float(STEPS));
  open /= float(STEPS);
  // Wellen bündeln das Licht: Wo der Strahl eintritt, entscheidet, wie hell er ist
  float x = p.x + way.x, wave = sin(x / 19. + time * .35 + 1.7 * sin(x / 47. - time * .21)) + .6 * sin(x / 8.3 - time * .5 + sin(x / 29. + time * .17));
  float shaft = .16 + .84 * smoothstep(.1, 1.35, wave);
  show(power * shaft * open * open * exp(-down / lamp.w) * smoothstep(0., 10., down), grain * .98, 14.);
}`;
  const CONE = HEAD + `uniform vec4 line, wide; // Anfang und Ende, halbe Breite am Anfang und Ende, Anteil des Kegels im Bild, Höhe des Lichtflecks
void main() {
  vec2 p = spot(), way = line.zw - line.xy; float grain = bayer(ivec2(p)), span = max(1., length(way)), v = 0.;
  vec2 dir = way / span, off = p - line.xy; float u = dot(off, dir) / span, side = abs(dot(off, vec2(-dir.y, dir.x)));
  if (u > 0. && u < 1.) {
    float r = max(.8, mix(wide.x, wide.y, u)), q = side / r, gone = u * wide.z;
    // Durch die Mitte des Kegels ist der Weg des Blicks am längsten, dort leuchtet am meisten Dunst
    float dust = .88 + .12 * sin(p.x * .13 + time * .9 + 2. * sin(p.y * .11 - time * .6));
    if (q < 1.) v = sqrt(1. - q * q) * pow(1. - gone * .92, 1.6) * dust * (.55 + .45 * smoothstep(.55, 0., q));
  }
  if (wide.w > 0.) { vec2 e = (p - line.zw) / vec2(max(2., wide.y * 1.15), wide.w); v = max(v, .75 * smoothstep(1., .2, length(e))); }
  show(v * power, grain * .98, 12.);
}`;

  let gl = null, canvas = null, kinds = null, off = false, veil = null, pen = null, texture = null, fresh = false;
  function build() {
    kinds = null; const made = {};
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const [name, text, own] of [['sun', SUN, ['lamp']], ['deep', DEEP, ['lamp']], ['cone', CONE, ['line', 'wide']]]) {
      const program = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, text]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
      gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
      made[name] = { program }; for (const id of ['box', 'size', 'time', 'power', 'tone', ...own]) made[name][id] = gl.getUniformLocation(program, id);
    }
    texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    kinds = made;
  }
  function ready() {
    if (off) return false;
    if (!canvas) {
      try {
        canvas = document.createElement('canvas');
        gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
        if (!gl) { off = true; return false; }
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); kinds = null; });
        canvas.addEventListener('webglcontextrestored', () => { try { build(); } catch { off = true; } });
        build();
      } catch (e) { console.warn('Licht', e.message); off = true; kinds = null; }
    }
    return !!kinds && !gl.isContextLost();
  }

  // Misst, ob das Licht das Spiel bremst: Sind die Bilder zu langsam, bleibt es kurz aus. Nur wenn das spürbar hilft, bleibt es dabei.
  const SLOW = 1 / 40, HELPS = 0.85, WATCH = 90, SETTLE = 10, TRY = 45;
  function governor() {
    let phase = 'watch', n = 0, sum = 0, before = 0, place = null;
    const to = (next) => { phase = next; n = 0; sum = 0; };
    return {
      get on() { return phase === 'watch' || phase === 'keep'; },
      // dt: Dauer des letzten Bildes in s, where: Ansicht mit Licht oder null
      frame(dt, where) {
        if (phase === 'keep' || phase === 'off') return;
        if (where !== place) { place = where; to('watch'); return; }
        if (!where || dt <= 0 || dt > 0.25) return; // Pausen und Wechsel der App zählen nicht
        n++;
        if (phase === 'watch') { sum += dt; if (n >= WATCH) { before = sum / n; to(before > SLOW ? 'try' : 'watch'); } return; }
        if (n > SETTLE) sum += dt;
        if (n >= SETTLE + TRY) to(sum / TRY < before * HELPS ? 'off' : 'keep');
      },
    };
  }
  const pace = governor();
  let wanted = null, place = null; // wanted: welche Ansicht in diesem Bild Licht zeichnen wollte
  const frame = (dt) => { place = wanted; wanted = null; pace.frame(dt, place); };

  // Neue Maske für ein Bild der Größe W × H, top: Rand über der Null-Linie. Gibt den Zeichenstift in Bildkoordinaten zurück oder null.
  function open(where, W, H, top = 0) {
    wanted = where; if (!pace.on || !ready()) return null;
    const w = Math.ceil(W * HALF), h = Math.ceil(H * HALF);
    if (!veil) { veil = document.createElement('canvas'); pen = veil.getContext('2d'); }
    if (veil.width !== w || veil.height !== h) { veil.width = w; veil.height = h; } else { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, w, h); }
    pen.setTransform(HALF, 0, 0, HALF, 0, top * HALF); pen.globalAlpha = 1; fresh = true;
    return pen;
  }
  // Zeichnet eine Lichtart in den Ausschnitt box und legt sie hell über das Bild
  function paint(g, kind, box, W, H, t, color, power, top, set) {
    const [x, y, w, h] = box; if (w < 1 || h < 1 || power <= 0.01) return true;
    if (canvas.width < W || canvas.height < H || canvas.width > W * 2 || canvas.height > H * 2) { canvas.width = W; canvas.height = H; }
    const at = kinds[kind]; gl.useProgram(at.program);
    if (kind !== 'cone' && fresh) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, veil); fresh = false; }
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
    gl.uniform4f(at.box, x, y + top, w, h); gl.uniform2f(at.size, W, H); gl.uniform1f(at.time, t % 5000); gl.uniform1f(at.power, power);
    gl.uniform3fv(at.tone, ART.rgb(color).map((v) => v / 255)); set(at);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!kinds || gl.isContextLost()) return false;
    g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'screen'; g.drawImage(canvas, 0, canvas.height - h, w, h, x, y, w, h); g.restore();
    return true;
  }
  // Sonne oder Mond bei (x, y). Vorher muss open() die Maske angelegt haben. reach: Reichweite im Dunst in Bildpunkten, horizon: Bildzeile des Horizonts,
  // seen: [erste, letzte] Bildzeile, die zu sehen ist
  function sun(g, W, H, top, t, { x, y, horizon, reach, color, power, seen = [-top, H - top] }) {
    if (!pace.on || !ready()) return false;
    const from = Math.max(-top, Math.floor(seen[0])), to = Math.min(H - top, Math.ceil(seen[1]));
    return paint(g, 'sun', [0, from, W, to - from], W, H, t, color, power, top, (at) => gl.uniform4f(at.lamp, x, y + top, reach, horizon + top));
  }
  // Lichtbahnen ab der Oberfläche water. x, high: Ort des Lichts darüber, fade: Tiefe in Bildpunkten, nach der es deutlich schwächer ist
  function deep(g, W, H, water, t, { x, high, fade, color, power }) {
    if (!pace.on || !ready()) return false;
    return paint(g, 'deep', [0, Math.max(0, water), W, H - Math.max(0, water)], W, H, t, color, power, 0, (at) => gl.uniform4f(at.lamp, x, water - high, water, fade));
  }
  // Kegel von (x0, y0) nach (x1, y1), halbe Breite r0 bis r1. part: so viel vom ganzen Kegel ist das, pool: halbe Höhe des Flecks auf dem Wasser.
  function cone(g, W, H, top, t, { x0, y0, x1, y1, r0, r1, part = 1, pool = 0, color, power }) {
    if (!pace.on || !ready()) return false;
    const r = Math.max(r0, r1 * 1.15, 2) + 1, x = Math.max(0, Math.floor(Math.min(x0, x1) - r)), y = Math.max(-top, Math.floor(Math.min(y0, y1) - r));
    const w = Math.min(W, Math.ceil(Math.max(x0, x1) + r)) - x, h = Math.min(H - top, Math.ceil(Math.max(y0, y1) + Math.max(r, pool))) - y;
    return paint(g, 'cone', [x, y, w, h], W, H, t, color, power, top, (at) => { gl.uniform4f(at.line, x0, y0 + top, x1, y1 + top); gl.uniform4f(at.wide, r0, r1, part, pool); });
  }

  // Scheinwerferkegel in der Welt → Kegel im Bild, ohne Darstellung. eye: { x, y, bearing, f }, middle und horizon: Bildmitte.
  // from: Ort des Scheinwerfers, up: Höhe in m, bearing: Richtung, reach: Länge in m, spread: halber Öffnungswinkel in Grad.
  // Gibt null zurück, wenn nichts davon vor der Kamera liegt. glare: 0 bis 1, wie genau das Licht auf die Kamera zeigt.
  const RAD = Math.PI / 180, EYE = 5;
  function project(eye, middle, horizon, { x, y, up, bearing, reach, spread }) {
    const s = Math.sin(eye.bearing * RAD), c = Math.cos(eye.bearing * RAD), dx = x - eye.x, dn = eye.y - y; // dn: nach Norden
    const ds = Math.sin(bearing * RAD), dc = Math.cos(bearing * RAD), z0 = dx * s + dn * c, a0 = dx * c - dn * s, dz = ds * s + dc * c, da = ds * c - dc * s;
    if (z0 <= NEAR) return null;
    const part = z0 + dz * reach < NEAR ? (NEAR - z0) / (dz * reach) : 1, z1 = z0 + dz * reach * part, a1 = a0 + da * reach * part, k0 = eye.f / z0, k1 = eye.f / z1, wide = reach * part * Math.tan(spread * RAD);
    const away = Math.hypot(dx, dn), to = -(dx * ds + dn * dc) / away;
    return { x0: middle + a0 * k0, y0: horizon + (EYE - up) * k0, x1: middle + a1 * k1, y1: horizon + (EYE - up * (1 - part)) * k1, r0: k0, r1: wide * k1, part,
      pool: part < 1 ? 0 : Math.max(1, wide * 2 * EYE * eye.f / (z1 * z1)), glare: Math.max(0, (to - Math.cos(12 * RAD)) / (1 - Math.cos(12 * RAD))) };
  }
  root.BEAMS = { governor, frame, open, sun, deep, cone, project };
  if (typeof module !== 'undefined') module.exports = root.BEAMS;
})(globalThis);
