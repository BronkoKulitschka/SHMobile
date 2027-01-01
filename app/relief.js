// Normal Maps für alles außer dem Wasser: Schiffe, Boote, Wolken, Küste, Räume, Kartentisch und Menü.
// Eine Normal Map sagt für jeden Bildpunkt, wohin die Oberfläche dort zeigt. Entweder zeichnet das Spiel sie mit (Schiffe, Wolken, Land),
// oder die Grafikkarte leitet sie aus Hell und Dunkel des fertigen Bildes ab (Räume, Tisch, Schnittbild).
// Heraus kommt nur das Licht, gerastert in wenigen Stufen. Es legt sich mit „hard-light“ über das Bild: mittleres Grau ändert nichts.
// Was in Wirklichkeit flach ist (Karten, Anzeigen, Schalttafeln, Papier), wird mit flat angemeldet und bekommt nur weiches Lampenlicht ohne Relief.
// Ohne WebGL 2 oder ohne Grafikkarte tut hier jede Funktion nichts, dann sieht alles aus wie zuvor.
//
// Richtungen im Bild: x nach rechts, y nach oben, z zum Betrachter.
// Licht: { x, y, z, color, power } mit r = Reichweite als Lampe an einem Bildpunkt (y nach unten, z = Abstand vor der Fläche), ohne r als ferne Richtung.
(function (root) {
  const MOST = 8, MARKS = 48, WARM = '#fff0d0';
  const KEEP = 160, ROOM = 6e6; // so viele fertige Lichtbilder bleiben höchstens liegen, und so viele Bildpunkte haben sie zusammen (24 MB)
  const DAYLIGHT = [{ x: -0.55, y: 0.6, z: 0.58, color: WARM, power: 0.8 }]; // Tafeln und Listen: Licht von links oben
  const VERTEX = '#version 300 es\nin vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }';
  const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D image;
uniform vec2 size;           // Größe des Ausschnitts, er liegt oben links
uniform float tall;          // Höhe der ganzen Zeichenfläche
uniform bool derive;         // true: image ist ein Bild, false: eine Normal Map
uniform float strength, ambient, gain, gloss;
uniform int count;
uniform vec4 light[${MOST}];
uniform vec3 lamp[${MOST}];
uniform int marks;
uniform vec4 mark[${MARKS}];   // flache und erhabene Stellen, siehe flat. Die letzte gilt
uniform bool drawn;          // Die Stellen stehen fertig in plan. Das spart bei Räumen mit vielen Schildern die Suche je Bildpunkt
uniform sampler2D plan;
uniform float calm;          // Wie viel Lampenlicht helle flache Stellen bekommen, 0 lässt alles Flache unverändert
out vec4 color;
float bayer(ivec2 p) { p &= 3; int a = p.x ^ p.y; return float(((a & 1) << 3) | ((p.y & 1) << 2) | (a & 2) | ((p.y & 2) >> 1)) / 16. - .47; }
float bright(vec4 c) { return dot(c.rgb, vec3(.3, .55, .15)) + c.a * .12; }
float soft(vec2 p) { return bright(texture(image, p / vec2(textureSize(image, 0)))); }
float one(ivec2 p) { return bright(texelFetch(image, clamp(p, ivec2(0), ivec2(size) - 1), 0)); }
// Mittel über 4 × 4 Bildpunkte: Darin hebt sich die Rasterung der Pixelgrafik genau auf
float block(vec2 p) { return (soft(p + vec2(-1., -1.)) + soft(p + vec2(1., -1.)) + soft(p + vec2(-1., 1.)) + soft(p + vec2(1., 1.))) * .25; }
bool isFlat(vec2 p) {
  for (int i = marks - 1; i >= 0; i--) {
    vec4 m = mark[i]; vec2 d = p - m.xy, s = abs(m.zw);
    if (m.w == 0. ? dot(d, d) <= s.x * s.x + s.x : d.x >= 0. && d.y >= 0. && d.x < s.x && d.y < s.y) return m.z > 0.;
  }
  return false;
}
void main() {
  ivec2 cell = ivec2(int(gl_FragCoord.x), int(tall - gl_FragCoord.y));
  vec4 c = texelFetch(image, cell, 0);
  if (c.a < .5) { color = vec4(0.); return; }
  vec3 n; bool even = drawn ? texelFetch(plan, cell, 0).r > .5 : isFlat(vec2(cell));
  if (even && calm <= 0.) { color = vec4(0.); return; }
  if (even) n = vec3(0., 0., 1.);
  else if (derive) {
    // Leuchtende Fenster, Lampen und Flammen bleiben hell
    vec3 q = c.rgb * 255.; if (q.r > 250. && q.g > 90. && q.b < 235. && q.r - q.b > 50.) { color = vec4(0.); return; }
    vec2 p = vec2(cell);
    vec2 wide = vec2(block(p + vec2(-1.5, .5)) - block(p + vec2(2.5, .5)), block(p + vec2(.5, 2.5)) - block(p + vec2(.5, -1.5)));
    vec2 fine = vec2(one(cell - ivec2(1, 0)) - one(cell + ivec2(1, 0)), one(cell + ivec2(0, 1)) - one(cell - ivec2(0, 1)));
    n = normalize(vec3((wide * 2.6 + fine * smoothstep(.1, .3, abs(fine)) * .9) * strength, 1.));
  } else { n = normalize(c.xyz * 2. - 1.); n = normalize(vec3(n.xy * strength, n.z)); }
  vec3 sum = vec3(ambient); float grain = bayer(cell) / 14.;
  for (int i = 0; i < count; i++) {
    vec3 way = light[i].xyz; float near = 1.;
    if (light[i].w > 0.) { way = vec3(light[i].x - float(cell.x), float(cell.y) - light[i].y, light[i].z); float d = length(way.xy) / light[i].w; near = 1. / (1. + d * d); }
    way = normalize(way);
    float shine = gloss * pow(max(0., dot(n, normalize(way + vec3(0., 0., 1.)))), 24.) * step(.2, length(n.xy));
    sum += lamp[i] * near * (gain * max(0., dot(n, way)) + shine);
  }
  if (even) { color = vec4(clamp(mix(vec3(.5), sum, mix(1., calm, smoothstep(.45, .75, bright(c)))), .12, .88), 1.); return; } // ohne Raster und Stufen. Dunkle Tafeln sind so hell wie das Relief daneben, Papier bleibt sauber
  sum = clamp(floor((sum + grain) * 14. + .5) / 14., 0.12, .88);
  color = vec4(sum, 1.);
}`;

  const browser = typeof document !== 'undefined';
  let gl = null, canvas = null, at = null, off = !browser, scratch = null, given = null, open = null;
  let fixed = new WeakMap(), plans = new WeakMap();
  const cache = new Map(), NAMES = ['image', 'size', 'tall', 'derive', 'strength', 'ambient', 'gain', 'gloss', 'count', 'light', 'lamp', 'marks', 'mark', 'calm', 'drawn', 'plan'];
  function build() {
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    at = {}; for (const id of NAMES) at[id] = gl.getUniformLocation(program, id);
    gl.uniform1i(at.plan, 1);
    fixed = new WeakMap(); plans = new WeakMap(); scratch = texture();
  }
  function texture() {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  // Flache Stellen als Bild, 255 = flach, wie isFlat im Shader. Zeile für Zeile, das Letzte übermalt das Frühere
  function planOf(marks, w, h) {
    const out = new Uint8Array(w * h);
    for (const [x, y, a, b] of marks) {
      const r = Math.abs(a), high = Math.abs(b), on = a > 0 ? 255 : 0;
      for (let j = Math.max(0, b ? y : y - r - 1), end = Math.min(h, b ? y + high : y + r + 2); j < end; j++) {
        const half = b ? 0 : r * r + r - (j - y) ** 2; if (half < 0) continue;
        const wide = Math.floor(Math.sqrt(half)), from = Math.max(0, b ? x : x - wide), to = Math.min(w, b ? x + r : x + wide + 1);
        if (to > from) out.fill(on, j * w + from, j * w + to);
      }
    }
    return out;
  }
  // Legt den Plan einer festen Liste auf die zweite Textur
  function usePlan(marks, w, h) {
    const q = plans.get(marks); gl.activeTexture(gl.TEXTURE1);
    if (q?.w === w && q.h === h && q.n === marks.length) gl.bindTexture(gl.TEXTURE_2D, q.at);
    else {
      if (q) gl.deleteTexture(q.at);
      const at = texture(); plans.set(marks, { at, w, h, n: marks.length });
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, planOf(marks.slice(-MARKS), w, h)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  function ready() {
    if (off) return false;
    if (!canvas) {
      try {
        canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
        gl = canvas.getContext('webgl2', { antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
        if (!gl) { off = true; return false; }
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); at = null; });
        canvas.addEventListener('webglcontextrestored', () => { try { build(); } catch { off = true; } });
        build();
      } catch (e) { console.warn('Relief', e.message); off = true; at = null; }
    }
    return !!at && !gl.isContextLost();
  }

  // Farbe einer Normalen für fillStyle. x nach rechts, y nach oben, je -1 bis 1
  const tones = new Map();
  function tone(x, y) {
    x = Math.round(Math.max(-0.95, Math.min(0.95, x)) * 20) / 20; y = Math.round(Math.max(-0.95, Math.min(0.95, y)) * 20) / 20;
    const id = x * 100 + y; let c = tones.get(id);
    if (!c) { const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y)), l = Math.hypot(x, y, z), b = (v) => Math.round(v / l * 127.5 + 127.5); tones.set(id, c = `rgb(${b(x)},${b(y)},${b(z)})`); }
    return c;
  }

  // Rechnet das Licht für die linke obere Ecke (w × h) von image aus. Danach steht es oben links in canvas.
  function shine(image, w, h, lights, { derive = false, strength = 1, ambient = 0.42, gain = 0.3, gloss = 0, keep = false, marks = [], calm = 0.6, still = false }) {
    if (w < 1 || h < 1 || !ready()) return false;
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
    const known = keep && fixed.get(image);
    gl.bindTexture(gl.TEXTURE_2D, known || (keep ? texture() : scratch));
    if (!known) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); if (keep) fixed.set(image, gl.getParameter(gl.TEXTURE_BINDING_2D)); }
    const list = lights.slice(0, MOST);
    gl.viewport(0, canvas.height - h, w, h);
    gl.uniform2f(at.size, w, h); gl.uniform1f(at.tall, canvas.height); gl.uniform1i(at.derive, derive ? 1 : 0);
    gl.uniform1f(at.strength, strength); gl.uniform1f(at.ambient, ambient); gl.uniform1f(at.gain, gain); gl.uniform1f(at.gloss, gloss); gl.uniform1i(at.count, list.length);
    if (list.length) {
      gl.uniform4fv(at.light, list.flatMap((q) => [q.x, q.y, q.z, q.r || 0]));
      // Die Farbe des Lichts nur halb, sonst kippen die Farben der Pixelgrafik
      gl.uniform3fv(at.lamp, list.flatMap((q) => { const c = ART.rgb(q.color), m = (c[0] + c[1] + c[2]) / 3 || 1; return c.map((v) => (0.5 + 0.5 * v / m) * q.power); }));
    }
    const planned = still && marks.length > 0; if (planned) usePlan(marks, w, h);
    const spots = planned ? [] : marks.slice(-MARKS); gl.uniform1i(at.drawn, planned ? 1 : 0); gl.uniform1i(at.marks, spots.length); gl.uniform1f(at.calm, calm); if (spots.length) gl.uniform4fv(at.mark, spots.flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !!at && !gl.isContextLost();
  }
  function lay(g, from, w, h, x, y) { const before = g.globalCompositeOperation; g.globalCompositeOperation = 'hard-light'; g.drawImage(from, 0, 0, w, h, x, y, w, h); g.globalCompositeOperation = before; }
  const sign = (lights) => lights.map((q) => [q.x, q.y, q.z, q.power].map((v) => v.toFixed(2)) + (q.r || '') + q.color).join('|');
  let kept = 0; // Bildpunkte in cache
  // Fertiges Licht aufheben, damit gleiche Bilder nicht jedes Mal neu berechnet werden
  function held(id, w, h, make) {
    let c = cache.get(id);
    if (c) { cache.delete(id); cache.set(id, c); return c; }
    if (!make()) return null;
    kept += w * h;
    for (const [old, q] of cache) { if (cache.size < KEEP && kept <= ROOM) break; cache.delete(old); kept -= q.width * q.height; } // das älteste zuerst
    c = ART.layer(w, h); c.getContext('2d').drawImage(canvas, 0, 0, w, h, 0, 0, w, h); cache.set(id, c);
    return c;
  }

  // Alles, was draw zeichnet, bekommt dieses Licht
  function lit(lights, draw) { const before = given; given = lights; try { return draw(); } finally { given = before; } }
  // Beleuchtet ein Bild, das sich nicht mehr ändert, an Ort und Stelle. Für Bilder, die das Spiel ohnehin aufhebt
  function bake(g, lights, options = {}) {
    const c = g.canvas; if (!ready()) return;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (shine(options.map || c, c.width, c.height, lights, { derive: !options.map, marks: c.marks, ...options })) lay(g, canvas, c.width, c.height, 0, 0);
    g.restore();
  }
  // Legt Licht über ein festes Bild, das schon in g steht. map: seine Normal Map, sonst wird sie aus image abgeleitet
  function stamp(g, id, image, x, y, lights = given, options = {}) {
    if (!lights?.length || !ready()) return;
    const w = image.width, h = image.height, c = held(id + '#' + sign(lights), w, h, () => shine(options.map || image, w, h, lights, { derive: !options.map, keep: true, ...options }));
    if (c) lay(g, c, w, h, x, y);
  }
  // Beleuchtet einen ganzen Raum so, wie er gerade im Bild steht, mit allem Beweglichen. In jedem Bild neu
  // still: options.marks bleibt dieselbe Liste
  function room(g, w, h, lights, options = {}) {
    w = Math.min(g.canvas.width, Math.round(w)); h = Math.min(g.canvas.height, Math.round(h));
    if (shine(g.canvas, w, h, lights, { derive: true, ambient: 0.38, gain: 0.3, gloss: 0.1, ...options })) lay(g, canvas, w, h, 0, 0);
  }

  // Meldet beim Zeichnen eines festen Bildes an, was flach ist: Rechteck, ohne h eine Scheibe mit Radius w. Die Liste steht dann in g.canvas.marks.
  // raised nimmt eine Stelle darin wieder aus, etwa einen Griff auf einer Tafel. Wie beim Malen gilt das Letzte
  function flat(g, x, y, w, h = 0) { (g.canvas.marks ||= []).push([x, y, w, h].map(Math.round)); }
  function raised(g, x, y, w, h = 0) { flat(g, x, y, -w, -h); }

  // --- Form: Normal Map, die beim Zeichnen eines Schiffs nebenher entsteht. id: alles, wovon die Form abhängt
  let form = null;
  function begin(g, id, x, y, w, h, lights = given || DAYLIGHT) {
    if (open || !lights.length || !ready()) return null;
    // Stark vergrößert nur der sichtbare Teil
    const m = g.getTransform(), left = Math.max(x, -Math.round(m.e)), top = Math.max(y, -Math.round(m.f)), right = Math.min(x + w, g.canvas.width - Math.round(m.e)), low = Math.min(y + h, g.canvas.height - Math.round(m.f));
    if (right <= left || low <= top || m.a !== 1) return null;
    w = right - left; h = low - top;
    const q = { g, x: left, y: top, w, h, lights, id: [id, left - x, top - y, w, h, sign(lights)].join('/') };
    if (!cache.has(q.id)) {
      form = mold(w, h, form); q.k = form.getContext('2d'); q.k.setTransform(1, 0, 0, 1, -left, -top);
    }
    return open = q;
  }
  // Leere Normal Map, mindestens w × h. c: alte Fläche zum Weiterverwenden
  function mold(w, h, c = null) {
    if (!c || c.width < w || c.height < h) return ART.layer(Math.max(w, c?.width || 0), Math.max(h, c?.height || 0));
    const k = c.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); return c;
  }
  function face(x, y, w, h, nx, ny) { const k = open?.k; if (!k) return; k.fillStyle = tone(nx, ny); k.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
  function hole(x, y, w, h) { open?.k?.clearRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
  // Senkrechter Zylinder: Schornstein, Turm, Rumpf von vorn
  function round(x, y, w, h, bend = 0.9) {
    if (!open?.k) return;
    const n = Math.min(24, Math.max(1, Math.round(w)));
    for (let i = 0; i < n; i++) { const a = Math.round(w * i / n); face(x + a, y, Math.round(w * (i + 1) / n) - a, h, ((i + 0.5) / n * 2 - 1) * bend, 0.05); }
  }
  // Ein Bauteil aus ART.part
  function part(x, y, w, h, style) {
    if (!open?.k || style === 'r') return;
    if (w < 4 || h < 3) return face(x, y, w, h, 0, 0.1);
    if (style === 'f' || style === 't') return round(x, y, w, h);
    const edge = Math.max(1, Math.round(Math.min(w, h) * 0.12));
    face(x, y, w, h, 0, 0); face(x, y, edge, h, -0.6, 0); face(x + w - edge, y, edge, h, 0.6, 0); face(x, y, w, edge, 0, 0.8);
    if (h > 4) face(x, y + h - 1, w, 1, 0, -0.6);
    if (style === 'k' && w > 7) for (let i = 1; i < 4; i++) { face(x + w * i / 4, y + 1, 1, h - 2, -0.6, 0); if (w > 16) face(x + w * i / 4 - 1, y + 1, 1, h - 2, 0.6, 0); }
  }
  function end() {
    const q = open; open = null; if (!q) return;
    const c = held(q.id, q.w, q.h, () => shine(form, q.w, q.h, q.lights, { ambient: 0.38, gain: 0.29, gloss: 0.12 }));
    if (c) { const a = q.g.globalAlpha; q.g.globalAlpha = 1; lay(q.g, c, q.w, q.h, q.x, q.y); q.g.globalAlpha = a; }
  }

  // Ferne Lichter aus der Welt ({ bearing, up, color, power }) für etwas, das man in Richtung bearing sieht.
  // turn: So weit ist die Fläche gegenüber dem Blick nach rechts gedreht, floor: Sie liegt flach wie ein Deck
  function toward(lamps, bearing, { turn = 0, floor = false, step = 10 } = {}) {
    return lamps.filter((q) => q.power > 0.03).map((q) => {
      const a = (Math.round((q.bearing - bearing + turn) / step) * step) * Math.PI / 180, u = Math.max(12, Math.round(q.up / 4) * 4) * Math.PI / 180;
      const x = Math.sin(a) * Math.cos(u), ahead = Math.cos(a) * Math.cos(u), y = Math.sin(u);
      return { x, y: floor ? ahead : y, z: floor ? y : -ahead, color: q.color, power: Math.round(q.power * 20) / 20 };
    });
  }
  const turned = (lights, turn) => { const a = turn * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); return lights.map((q) => (q.r ? q : { ...q, x: q.x * c - q.z * s, z: q.x * s + q.z * c })); };
  root.RELIEF = { DAYLIGHT, planOf, ready, tone, lit, get given() { return given; }, bake, stamp, room, flat, raised, mold, begin, end, face, hole, round, part, toward, turned };
})(globalThis);
