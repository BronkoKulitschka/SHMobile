// Schiffe in 3D, zurzeit nur der Frachter im Periskop und Fernglas. Die Grafikkarte (WebGL 2) zeichnet das Modell in derselben groben
// Auflösung wie alles andere, ohne Kantenglättung, mit denselben Farben, demselben Raster und demselben Licht wie relief.js.
// Das Modell entsteht aus der Teileliste in kit.js: Längen und Höhen stehen dort, hier kommt die Breite quer zum Schiff dazu.
// Ohne WebGL 2 oder ohne Grafikkarte meldet draw() false, dann zeichnet art.js das Schiff flach wie bisher.
//
// Achsen im Modell, in Metern: u nach vorn, h nach oben ab der Wasserlinie, v nach Steuerbord. Blick: x nach rechts, away vom Betrachter weg.
(function (root) {
  const KINDS = new Set(['cargo']), EYE = 5, TAU = Math.PI * 2; // EYE: Augenhöhe wie in views.js
  const NEAR = 2.2; // Näher als so viele Schiffslängen verzerrt die Perspektive nicht weiter
  const STYLE = { '': 0, h: 1, f: 2, k: 3, r: 4, b: 5, d: 6, hull: 7, flag: 8, end: 9, line: 10 };

  // --- Form ohne Grafikkarte ---
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  // Punkt auf der Bordwand. s: 0 Heck bis 1 Bug, up: 0 Wasserlinie bis 1 Deck, darüber geht der Schwung weiter
  function skin(m, s, up) {
    const low = 1 - Math.min(1, up), stern = -0.5 + 0.03 * low * low, bow = 0.5 - 0.06 * low ** 0.8;
    const from = 0.74 - 0.12 * low, fore = clamp((s - from) / (1 - from)), aft = clamp((0.16 - s) / 0.16);
    const wide = (1 - fore ** (1.75 + 0.6 * up)) * (1 - aft ** 2.4 * (0.34 + 0.4 * low));
    return { u: (stern + (bow - stern) * s) * m.length, v: wide * m.beam / 2 };
  }
  // Ein Stück Rumpf von s0 bis s1 zwischen zwei Höhen, geschlossen. Je Ecke: Ort und Normale (u, h, v)
  function slab(m, s0, s1, h0, h1, steps, rows) {
    const out = [], at = (s, h, side) => { const q = skin(m, s, h / m.deck); return [q.u, h, q.v * side]; };
    const normal = (s, h, side) => {
      const e = 0.004, a = at(clamp(s - e), h, side), b = at(clamp(s + e), h, side), c = at(s, h - 0.05, side), d = at(s, h + 0.05, side);
      const p = b.map((x, i) => x - a[i]), q = d.map((x, i) => x - c[i]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      const l = (Math.hypot(...n) || 1) * (n[2] * side < 0 ? -1 : 1); return n.map((x) => x / l);
    };
    const quad = (...c) => { for (const i of [0, 1, 2, 0, 2, 3]) out.push(...c[i]); };
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const a = s0 + (s1 - s0) * i / steps, b = s0 + (s1 - s0) * (i + 1) / steps, corner = (s, h) => [...at(s, h, side), ...normal(Math.min(s, 0.995), h, side)];
      for (let j = 0; j < rows; j++) { const y0 = h0 + (h1 - h0) * j / rows, y1 = h0 + (h1 - h0) * (j + 1) / rows; quad(corner(a, y0), corner(b, y0), corner(b, y1), corner(a, y1)); }
      if (side > 0) quad(...[[a, 1], [b, 1], [b, -1], [a, -1]].map(([s, d]) => [...at(s, h1, d), 0, 1, 0])); // Deck
    }
    for (const [s, n] of [[s0, -1], [s1, 1]]) quad(...[[h0, 1], [h0, -1], [h1, -1], [h1, 1]].map(([h, d]) => [...at(s, h, d), n, 0, 0])); // Heckspiegel und Schotten
    return out;
  }
  // Breite quer zum Schiff je Bauteil. i: Nummer des Stücks im Bauteil. Ergebnis: across quer, along statt der Breite aus dem Baukasten,
  // sides: Abstände zur Mittellinie, round: rund. Was hier fehlt, ist quer so breit wie längs.
  const SHAPE = {
    bridgeL: (i, w) => (i < 6 ? { across: [13.6, 15, 12, 13.4, 9.6, 11][i] } : i < 8 ? { across: 16.4, along: 4.6 } : i > 9 ? { across: 11 } : { across: w }),
    slim: (i) => (i < 3 ? { round: true } : {}),
    cargoMast: (i, w) => [{ round: true }, { along: 4, across: 9 }, { along: 1.4, across: 3 }, { across: 6 }, { across: 1.8, sides: [-2.4, 2.4] }, { across: 1.8, sides: [-2.4, 2.4] }][i] || { across: w },
    hatch: (i) => ({ across: i ? 7.4 : 8.2 }),
    crates: () => ({ across: 5 }),
    boat: () => ({ across: 2.1, sides: [-6.6, 6.6] }),
    vent: (i) => ({ sides: [-4.6, 4.6], round: i < 2 }),
    winch: () => ({ across: 4 }),
  };
  // Alle Teile eines Schiffs als Kästen und Zylinder: [Ort u h v, halbe Größe u h v, Farbe, Art]
  function model(kind, length) {
    const s = root.ART.SHIPS[kind], m = { length, beam: length * 0.15, deck: s.deck, side: s.side, trim: s.trim }, boxes = [], tubes = [], boats = [], lines = [];
    s.parts.forEach(([x, w, y, h, color, style], n) => {
      const [name, i, at] = s.from[n], q = SHAPE[name]?.(i, w * length) || {}, along = q.along || w * length, across = q.across || along;
      const u = name === 'bridgeL' && q.along ? (at + 0.045) * length : x * length; // Die Nock liegt vorn an der Brücke
      for (const v of q.sides || [0]) (style === 'b' ? boats : q.round ? tubes : boxes).push([u, y + h / 2, v, along / 2, h / 2, across / 2, color, STYLE[style] || 0]);
    });
    const pole = [-0.485 * length, s.deck + 1.6]; // Flagge am Heck
    boxes.push([pole[0], pole[1] + 3.2, 0, 0.15, 3.2, 0.15, '#6b5236', 0]);
    for (let i = 0; i < 6; i++) boxes.push([pole[0] - 0.55 - i * 0.75, pole[1] + 5, 0, 0.4, 1.3, 0.1, i === 2 || i === 3 ? '#f3e8cf' : '#c9553f', STYLE.flag]);
    s.rig.forEach(([a, ha, b, hb], i) => { // erst die Leinen, dann die Ladebäume, je Seite einer
      for (const v of i < s.stays ? [0] : [-3, 3]) lines.push([a * length, ha, v * 0.3, b * length, hb, v]);
    });
    const hull = [...slab(m, 0, 1, 0, s.deck, 40, 5), ...slab(m, 0.86, 1, s.deck, s.deck + 2.6, 14, 2), ...slab(m, 0, 0.1, s.deck, s.deck + 1.6, 8, 1)];
    return { ...m, boxes, tubes, boats, lines, hull, funnel: s.funnel };
  }
  // Wo ein Punkt des Schiffs im Bild liegt. x, y: Mitte des Schiffs an der Wasserlinie, k: Bildpunkte pro Meter dort, away: Abstand in m
  function camera(length, x, y, k, aspect, away) {
    // Feste Schritte: Der Bug wandert je Schritt höchstens um einen Bildpunkt. So flimmern die Kanten nicht, solange sich fast nichts dreht
    const step = clamp(360 / TAU / Math.max(1, length * k / 2), 0.2, 3), a = Math.round(aspect / step) * step * TAU / 360, sin = Math.sin(a), cos = Math.cos(a), d = Math.max(away, length * NEAR);
    return {
      sin, cos, d,
      at(u, h, v) { const s = d / (d + u * cos - v * sin); return { x: x + (u * sin + v * cos) * k * s, y: y - k * (EYE * (1 - s) + h * s), k: k * s }; },
    };
  }
  // So viele Bildpunkte reicht das nahe Ende des Schiffs unter die Wasserlinie seiner Mitte
  const dip = (length, k, away) => Math.ceil(k * EYE * (length / 2) / (Math.max(away, length * NEAR) - length / 2)) + 2;

  // --- Grafikkarte ---
  const VERTEX = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal;
layout(location=2) in vec3 mid; layout(location=3) in vec3 size; layout(location=4) in vec3 tone; layout(location=5) in float kind;
uniform vec4 view;  // Sinus und Kosinus des Kurses, Abstand, Bildpunkte pro Meter
uniform vec4 place; // Mitte des Schiffs im Ausschnitt (y nach unten), Größe des Ausschnitts
uniform float reach, time;
out vec3 at, turned, paint; flat out vec3 wide, face; flat out int style;
void main() {
  style = int(kind + .5); paint = tone; face = normal;
  vec3 p;
  if (style == ${STYLE.hull} || style == ${STYLE.line}) { p = corner; at = p; wide = vec3(1.); }
  else {
    wide = max(size, vec3(.52 / view.w)); // nichts ist dünner als ein Bildpunkt
    at = corner * wide; p = mid + at;
    if (style == ${STYLE.flag}) p.y += sin(mid.x * .9 + time * 5.) * .4;
  }
  float right = p.x * view.x + p.z * view.y, away = p.x * view.y - p.z * view.x, w = (view.z + away) / view.z;
  turned = vec3(normal.x * view.x + normal.z * view.y, normal.y, normal.z * view.x - normal.x * view.y);
  vec2 q = vec2(place.x * w + right * view.w, place.y * w - view.w * (${EYE.toFixed(1)} * (w - 1.) + p.y));
  float near = 1. - reach / view.z, far = 1. + reach / view.z;
  gl_Position = vec4(q.x / place.z * 2. - w, w - q.y / place.w * 2., (w * (far + near) - 2. * far * near) / (far - near), w);
}`;
  const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
in vec3 at, turned, paint; flat in vec3 wide, face; flat in int style;
uniform vec4 view, place;
uniform vec3 side, trim, foam, keel, rust;
uniform float deck, span;
uniform vec4 veil[3];       // Dunst und Nacht: Farbe und Anteil
uniform int count; uniform vec3 light[8], lamp[8];
out vec4 color;
float bayer(ivec2 p) { p &= 3; int a = p.x ^ p.y; return float(((a & 1) << 3) | ((p.y & 1) << 2) | (a & 2) | ((p.y & 2) >> 1)) / 16. - .47; }
float hash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
vec3 up(vec3 c, float k) { return mix(c, vec3(1., .94, .784), k); }
vec3 down(vec3 c, float k) { return mix(c, vec3(.055, .094, .149), k); }
// Reihe gleicher Öffnungen entlang x, jede mindestens einen Bildpunkt groß. pix: Meter je Bildpunkt. Ergebnis: Nummer oder -1
float row(float x, float gap, float size, float pix) {
  gap *= exp2(max(0., ceil(log2(3. * pix / gap)))); float n = floor(x / gap + .5);
  return abs(x - n * gap) < max(size, pix) * .5 ? n + 100. : -1.;
}
const vec3 LAMP = vec3(1., .824, .478), INK = vec3(.071, .149, .165);
void main() {
  // Bildpunkte je Meter hier. Was davon abhängt, bleibt beim Drehen gleich breit
  float along = abs(face.x) > .5 && style != ${STYLE.hull} ? at.z : at.x, pixX = max(fwidth(along), .001), pixY = max(fwidth(at.y), .001);
  vec3 c = paint; bool glow = false; float top = wide.y - at.y; vec3 n = normalize(turned);
  if (style == ${STYLE.d} && view.w < .8) discard;
  if (style == ${STYLE.r}) {
    if (view.w < .8 || abs(face.y) > .5) discard;
    if (top > pixY && row(along, 2., .2, pixX) < 0.) discard;
  } else if (style == ${STYLE.hull}) {
    float high = at.y / deck, raise = at.y - deck, edge = max(.7, pixY);
    bool stern = face.x < -.9 && at.x < -span * .4;
    c = at.y < pixY * 1.1 ? foam : raise > 0. ? side : high < .2 ? keel : high > .72 ? up(side, .18) : side;
    if (raise < 0. && raise > -edge) c = trim;
    if ((raise > 2.6 - pixY && at.x > 0.) || (raise > 1.6 - pixY && at.x < 0.)) c = up(side, .35);
    if (abs(at.y - deck * .32) < pixY * .5 && view.w > 1.2) c = down(c, .16);
    if (stern) { if (high > .66 && high < .84 && abs(at.z) < 3.4) c = vec3(.953, .91, .812); }
    else if (raise < 0. && high > .2 && abs(at.x) < span * .46) {
      if (view.w > 1.2 && abs(fract(at.x / 13.75) - .5) * 13.75 < pixX * .5) c = down(side, .25); // Plattenstöße
      float cell = floor(at.x / 11.), spot = (cell + .2 + .6 * hash(cell + 3.)) * 11.;
      if (view.w > .7 && abs(at.x - spot) < pixX * .5 && high < .86 && high > .7 - .4 * hash(cell + 40.)) c = rust;
      float hole = abs(at.x) < span * .4 ? row(at.x, 4.2, .8, pixX) : -1.;
      if (hole > 0. && abs(at.y - deck * .6) < max(.8, pixY) * .5 && view.w > .3) { glow = hash(hole) > .5; c = glow ? LAMP : INK; }
      if (view.w > .7 && abs(at.x - span * .43) < 1.3) { float x = abs(at.x - span * .43); if ((x < max(.35, pixX * .5) && high > .5 && high < .82) || (high > .48 && high < .56)) c = INK; } // Anker
    }
  } else if (style == ${STYLE.b}) { if (at.y > wide.y * .1 && at.y < wide.y * .55) c = vec3(.788, .333, .247); }
  else if (style != ${STYLE.line} && style != ${STYLE.flag} && abs(face.y) < .5) {
    if (wide.y * 2. > pixY * 2.5) { if (top < pixY) c = up(c, .35); else if (at.y + wide.y < pixY && style != 0) c = down(c, .3); }
    if (style == ${STYLE.k} && row(along, 1.8, .1, pixX) > 0. && top > pixY) c = down(c, .3);
    if (style == ${STYLE.h}) {
      float room = abs(face.x) > .5 ? wide.z : wide.x, pane = abs(along) < room - 1. ? row(along, 2.9, 1.1, pixX) : -1.;
      if (pane > 0. && abs(top - wide.y * .9) < max(1.3, pixY) * .5) { glow = hash(pane * 3. + paint.b * 255. + face.z + face.x * 2.) > .45; c = glow ? LAMP : vec3(.2, .314, .353); }
    }
  }
  if (!glow && any(greaterThan(abs(c - LAMP), vec3(.01)))) {
    for (int i = 0; i < 3; i++) c = mix(c, veil[i].rgb, veil[i].a);
    // Licht wie in relief.js, dazu etwas Form ohne Lichtquelle. Der Schaum bleibt flach
    vec3 sum = vec3(.37 + .07 * dot(n, vec3(-.55, .5, .6)));
    for (int i = 0; i < count; i++) sum += lamp[i] * .31 * max(0., dot(n, light[i]));
    ivec2 cell = ivec2(int(gl_FragCoord.x), int(place.w - gl_FragCoord.y));
    sum = clamp(floor((sum + bayer(cell) / 14.) * 14. + .5) / 14., .12, .88);
    if (style == ${STYLE.line}) sum = vec3(.5);
    c = mix(2. * c * sum, 1. - 2. * (1. - c) * (1. - sum), step(.5, sum));
  }
  color = vec4(c, 1.);
}`;
  const UNIFORMS = ['view', 'place', 'reach', 'time', 'side', 'trim', 'foam', 'keel', 'rust', 'deck', 'span', 'veil', 'count', 'light', 'lamp'];
  let gl = null, canvas = null, at = null, off = typeof document === 'undefined', models = new Map();
  const unit = (c) => root.ART.rgb(c).map((v) => v / 255);

  function box() {
    const out = [];
    for (let i = 0; i < 3; i++) for (const d of [-1, 1]) {
      const n = [0, 0, 0]; n[i] = d;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[i] = d; p[(i + 1) % 3] = a; p[(i + 2) % 3] = b; out.push(...p, ...n); }
    }
    return out;
  }
  function tube(sides = 14) {
    const out = [], ring = (i, h, flat) => { const a = i / sides * TAU, c = Math.cos(a), s = Math.sin(a); return [c, h, s, ...(flat ? [0, h, 0] : [c, 0, s])]; };
    for (let i = 0; i < sides; i++) {
      out.push(...ring(i, -1), ...ring(i + 1, -1), ...ring(i + 1, 1), ...ring(i, -1), ...ring(i + 1, 1), ...ring(i, 1));
      out.push(0, 1, 0, 0, 1, 0, ...ring(i, 1, true), ...ring(i + 1, 1, true));
    }
    return out;
  }
  // Rettungsboot: vorn und hinten spitz, unten schmaler
  function dinghy() {
    const out = [], n = 8, at = (i, h) => { const u = i / n * 2 - 1; return [u * (h < 0 ? 0.8 : 1), h, (1 - u * u) ** 0.6 * (h < 0 ? 0.5 : 1)]; };
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) for (const [j, h] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]]) {
      const [u, y, v] = at(j, h), l = Math.hypot(u, 0.35, 0.9); out.push(u, y, v * side, u / l * 0.9, -0.35 / l, side * 0.9 / l);
    }
    return out;
  }
  // Ein Netz mit seinen Teilen. own: Teile je Schiff, ohne sie gilt für das ganze Netz eine Art
  function batch(corners, parts, mode, style) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const fill = (list) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW); };
    fill(corners); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    fill(parts ? parts.flatMap(([u, h, v, a, b, c, color, kind]) => [u, h, v, a, b, c, ...unit(color), kind]) : [0, 0, 0, 1, 1, 1, ...unit('#5b6064'), style]);
    [[2, 3, 0], [3, 3, 12], [4, 3, 24], [5, 1, 36]].forEach(([i, n, from]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, from); gl.vertexAttribDivisor(i, 1); });
    return { vao, mode, corners: corners.length / 6, count: parts ? parts.length : 1 };
  }
  function build() {
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
    gl.useProgram(program); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0);
    models = new Map(); at = {}; for (const id of UNIFORMS) at[id] = gl.getUniformLocation(program, id);
  }
  function ready() {
    if (off) return false;
    if (!canvas) {
      try {
        canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
        gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: true, failIfMajorPerformanceCaveat: true });
        if (!gl) { off = true; return false; }
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); at = null; });
        canvas.addEventListener('webglcontextrestored', () => { try { build(); } catch { off = true; } });
        build();
      } catch (e) { console.warn('3D', e.message); off = true; at = null; }
    }
    return !!at && !gl.isContextLost();
  }
  function shipOf(kind, length) {
    const id = kind + length;
    if (!models.has(id)) {
      const m = model(kind, length), lines = m.lines.flatMap(([a, b, c, d, e, f]) => [a, b, c, 0, 0, 1, d, e, f, 0, 0, 1]);
      m.batches = [batch(m.hull, null, gl.TRIANGLES, STYLE.hull), batch(box(), m.boxes, gl.TRIANGLES), batch(tube(), m.tubes, gl.TRIANGLES), batch(dinghy(), m.boats, gl.TRIANGLES), batch(lines, null, gl.LINES, STYLE.line)];
      models.set(id, m);
    }
    return models.get(id);
  }

  // Zeichnet das Schiff samt Rauch, Bugwelle und Kielwasser. x, y, scale, aspect wie bei ART.ship, tint: Einfärbung von dort
  function draw(g, kind, length, x, y, scale, aspect, time, away, tint) {
    if (!KINDS.has(kind) || !ready()) return false;
    const { rect, puff, hash, SMOKE, C } = root.ART, m = shipOf(kind, length), eye = camera(length, x, y, scale, aspect, away), { sin, cos, d } = eye;
    // Nur der sichtbare Ausschnitt. Der Rand reicht für das nahe Ende
    const big = d / (d - length / 2), half = Math.ceil((Math.abs(sin) * length / 2 + m.beam) * scale * big) + 3;
    const left = Math.max(0, x - half), top = Math.max(0, y - Math.ceil(36 * scale * big) - 3), w = Math.min(g.canvas.width, x + half) - left, h = Math.min(g.canvas.height, y + dip(length, scale, away)) - top;
    const wake = () => {
      for (let i = 0, n = 26 * scale; i < n; i++) {
        const u = i / n; if (hash(i + Math.floor(time * 6)) < u) continue;
        const q = eye.at(-length / 2 - u * 26, 0, (hash(i + 5) - 0.5) * (9 + 7 * u)); rect(g, q.x, q.y - 1, Math.max(1, q.k), 1, i % 3 ? C.foam : C.bone);
      }
    };
    for (const f of m.funnel) for (let i = 17; i >= 0; i--) { // Schornsteinrauch zieht nach achtern
      const age = time * 1.44, t = (i + age % 1) / 18, n = Math.floor(age) - i, r = (1.7 + t * 4.6) * scale; if (r < 0.7 && i % 2) continue;
      const q = eye.at(f * length, 30, 0); puff(g, q.x - sin * t * 52 * scale, q.y - (Math.sqrt(t) * 20 + Math.sin(n * 4 + time * 0.4) * 2 * t) * scale, r, t, SMOKE, n);
    }
    if (cos < 0) wake();
    if (w > 0 && h > 0) {
      if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
      gl.viewport(0, canvas.height - h, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(at.view, sin, cos, d, scale); gl.uniform4f(at.place, x - left, y - top, w, h); gl.uniform1f(at.reach, length * 0.7); gl.uniform1f(at.time, time);
      for (const [id, c] of [['side', m.side], ['trim', m.trim], ['foam', C.foam], ['keel', root.ART.shade(C.redDark, -0.1)], ['rust', '#8a4b34']]) gl.uniform3fv(at[id], unit(c));
      gl.uniform1f(at.deck, m.deck); gl.uniform1f(at.span, length);
      const veil = new Float32Array(12); (tint || []).slice(0, 3).forEach(([c, part], i) => veil.set([...unit(c), part], i * 4)); gl.uniform4fv(at.veil, veil);
      const lights = (root.RELIEF?.given || root.RELIEF?.DAYLIGHT || []).filter((q) => !q.r).slice(0, 8); gl.uniform1i(at.count, lights.length);
      if (lights.length) {
        gl.uniform3fv(at.light, lights.flatMap((q) => { const l = Math.hypot(q.x, q.y, q.z) || 1; return [q.x / l, q.y / l, q.z / l]; }));
        gl.uniform3fv(at.lamp, lights.flatMap((q) => { const c = root.ART.rgb(q.color), mean = (c[0] + c[1] + c[2]) / 3 || 1; return c.map((v) => (0.5 + 0.5 * v / mean) * q.power); }));
      }
      for (const q of m.batches) if (q.mode !== gl.LINES || scale > 0.35) { gl.bindVertexArray(q.vao); gl.drawArraysInstanced(q.mode, 0, q.corners, q.count); }
      g.drawImage(canvas, 0, 0, w, h, left, top, w, h);
    }
    if (cos >= 0) wake();
    if (scale > 0.4) for (const side of [-1, 1]) if (0.4 * cos - side * 0.92 * sin < 0) for (let i = 0, n = 12 * scale; i < n; i++) { // Bugwelle auf jeder Seite, die man sieht
      const u = i / n, p = skin(m, 1 - u * 0.12, 0), q = eye.at(p.u, 0, side * (p.v + 0.3 + u * 1.2)), high = Math.max(1, (2.6 * (1 - u) ** 1.3 + 0.4 * Math.sin(time * 4 + u * 17)) * q.k);
      rect(g, q.x, q.y - high, 1, high, C.foam); rect(g, q.x, q.y - high, 1, Math.max(1, high * 0.3), C.bone);
    }
    return true;
  }
  root.SOLID = { KINDS, model, skin, camera, dip, ready, draw };
  if (typeof module !== 'undefined') module.exports = root.SOLID;
})(globalThis);
