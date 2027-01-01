// Wasseroberfläche mit Normal Maps. Zwei kachelbare Karten entstehen beim ersten Bild im Code: Dünung und Kräuselung.
// Jeder Bildpunkt speichert, wohin die Welle dort geneigt ist (Rot, Grün, Blau) und wie hoch sie steht (Alpha).
// Die Grafikkarte legt vier Schichten davon in echten Metern auf das Meer, beleuchtet sie und rundet auf wenige Farbstufen.
// Ohne WebGL 2 oder ohne Grafikkarte meldet draw() false, dann zeichnet water.js die einfachere See.
(function (root) {
  const TAU = Math.PI * 2, SIZE = 256, STEEP = 1.6; // STEEP: größte Steigung, die eine Karte speichern kann
  const EYE = 5; // Augenhöhe in m wie bei Schiffen und Bojen in views.js
  // [Karte, Kachel in m, Drehung in Grad, Tempo in m/s, Stärke bei ruhiger See, Zuwachs je Seegangsstufe, Anteil am Schaum]
  const LAYERS = [[0, 118, 0, 5.2, 0.55, 0.32, 0.62], [0, 43, 38, 3.3, 0.6, 0.2, 0.38], [1, 17, -21, 1.7, 0.6, 0.1, 0], [1, 5.3, 64, 0.9, 0.5, 0.05, 0]];
  // Wellen je Karte: Anzahl, kleinste und größte Zahl der Wellen je Kachel, Fächerung um die Windrichtung, mittlere Steigung
  const KINDS = [{ n: 22, from: 2, to: 11, fan: 0.75, slope: 0.2, seed: 3 }, { n: 30, from: 3, to: 21, fan: 1.25, slope: 0.22, seed: 91 }];

  // Normal Map als RGBA-Bytes, size: Zweierpotenz. Alle Wellen gehen ganzzahlig in die Kachel, darum passen die Ränder nahtlos aneinander.
  function map(kind, size = SIZE) {
    const { n, from, to, fan, slope, seed } = KINDS[kind], hash = ART.hash, sx = new Float32Array(size * size), sy = new Float32Array(size * size), up = new Float32Array(size * size);
    const wave = new Float32Array(size), rise = new Float32Array(size); // spitzer Kamm, breites Tal, dazu die Ableitung
    for (let i = 0; i < size; i++) { const a = i / size * TAU; wave[i] = Math.sin(a) - 0.22 * Math.cos(2 * a); rise[i] = Math.cos(a) + 0.44 * Math.sin(2 * a); }
    for (let i = 0; i < n; i++) {
      const k = from * (to / from) ** ((i + hash(seed + i)) / n), turn = (hash(seed + i + 40) + hash(seed + i + 80) - 1) * fan * Math.PI / 2;
      const kx = Math.round(k * Math.sin(turn)), ky = Math.round(k * Math.cos(turn)), long = Math.hypot(kx, ky); if (!long) continue;
      const start = Math.floor(hash(seed + i + 120) * size), high = long ** -0.25;
      for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o++) {
        const a = (kx * x + ky * y + start) & (size - 1), r = rise[a] * high;
        sx[o] += r * kx / long; sy[o] += r * ky / long; up[o] += wave[a] * high / long;
      }
    }
    let steep = 0, tall = 0; for (let o = 0; o < up.length; o++) { steep += sx[o] ** 2 + sy[o] ** 2; tall += up[o] ** 2; }
    const ks = slope / Math.sqrt(steep / up.length), ku = 1 / Math.sqrt(tall / up.length), out = new Uint8Array(size * size * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 127.5 + 127.5)));
    for (let o = 0; o < up.length; o++) {
      const a = Math.max(-STEEP, Math.min(STEEP, -sx[o] * ks)), b = Math.max(-STEEP, Math.min(STEEP, -sy[o] * ks)), l = Math.hypot(a, b, 1);
      out[o * 4] = byte(a / l); out[o * 4 + 1] = byte(b / l); out[o * 4 + 2] = byte(1 / l); out[o * 4 + 3] = byte(up[o] * ku / 4);
    }
    return out;
  }

  const VERTEX = '#version 300 es\nin vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }';
  const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D swellMap, rippleMap;
uniform vec2 size, look;      // Bildgröße, Blickrichtung als (sin, cos)
uniform float focal, turn, time, rough;
uniform vec4 layer[4];        // Verschiebung in Kacheln, Kachelgröße, Stärke
uniform vec3 spin[4];         // Drehung (sin, cos), Anteil am Schaum
uniform vec3 tone[5], foam, lamp[2];
uniform vec4 light[2];        // Richtung (Ost, Nord, oben), Kraft
out vec4 color;
const float LEVELS = 14.;
float bayer(ivec2 p) { p &= 3; int a = p.x ^ p.y; return float(((a & 1) << 3) | ((p.y & 1) << 2) | (a & 2) | ((p.y & 2) >> 1)) / 16. - .47; }
vec4 wave(sampler2D m, int i, vec2 p, float wide, float deep) {
  vec2 q = spin[i].xy; mat2 r = mat2(q.y, q.x, -q.x, q.y);
  // Unschärfe nach der Größe des Bildpunkts auf dem Wasser. In die Tiefe ist er viel länger als breit.
  float lod = log2(max(1e-4, pow(wide, .3) * pow(deep, .7) / layer[i].z * ${SIZE}.));
  vec4 v = textureLod(m, r * p / layer[i].z + layer[i].xy, max(0., lod)) * 2. - 1.;
  return vec4((v.xy / max(v.z, .3)) * r, v.z, v.a) * vec4(vec2(layer[i].w), 1., 1.);
}
vec3 ramp(float v) { float a = clamp(v / LEVELS, 0., 1.) * 4.; int k = min(3, int(a)); return mix(tone[k], tone[k + 1], a - float(k)); }
void main() {
  ivec2 cell = ivec2(int(gl_FragCoord.x), int(size.y - gl_FragCoord.y));
  float x = (gl_FragCoord.x - size.x * .5) / focal, y = float(cell.y) + 1., d = ${EYE}. * focal / y;
  vec2 ahead = look, right = vec2(look.y, -look.x), ray = ahead + right * x, p = ray * d;
  float wide = d / focal, deep = d / y;
  vec4 a = wave(swellMap, 0, p, wide, deep), b = wave(swellMap, 1, p, wide, deep), c = wave(rippleMap, 2, p, wide, deep), e = wave(rippleMap, 3, p, wide, deep);
  vec3 n = normalize(vec3(a.xy + b.xy + c.xy + e.xy, 1.));
  vec3 view = normalize(vec3(-ray, y / focal));
  float near = clamp(y / size.y, 0., 1.), bump = bayer(cell);
  // Flächen, die zum Betrachter zeigen, lassen ins dunkle Wasser blicken, flache und abgewandte spiegeln den Himmel
  float flatTo = view.z, facing = dot(n, view) - flatTo;
  float level = .8 + 11.5 * pow(near, .6) + facing * (15. + 9. * smoothstep(0., .5, near));
  // Seitliches Licht von Sonne oder Mond formt die Wellen
  for (int i = 0; i < 2; i++) level += light[i].w * 5. * dot(n.xy, normalize(light[i].xy + 1e-5));
  // Helle Flanken weich begrenzen, sonst werden große Wellen im Sturm zu einfarbigen Flecken
  float soft = 2. * smoothstep(8., 60., y) + 2.5;
  if (level < soft) level = soft - 2.5 + 2.5 * exp((level - soft) / 2.5);
  // Ferne: Einzelne Wellen sind kleiner als ein Bildpunkt, es bleiben flache Lichtstriche
  float distant = 1. - smoothstep(8., 60., y);
  if (distant > 0.) level += distant * 2.6 * (textureLod(rippleMap, vec2((turn + atan(x)) * focal / (110. + y * 2.), y * .137 + time * .012), 0.).a * 2. - 1.);
  vec3 c3 = ramp(floor(clamp(level + bump * .8, 0., LEVELS) + .5));
  // Schaum auf den höchsten Kämmen, am Rand von der feinen Kräuselung zerrissen
  float crest = a.a * 4. * spin[0].z + b.a * 4. * spin[1].z , limit = 1.6 - .45 * rough;
  float white = smoothstep(limit, limit + .6, crest) * smoothstep(-.05, .4, c.a + e.a) * 1.6 * smoothstep(10., 50., y);
  if (white > 0.) c3 = mix(c3, foam, floor(clamp(white + bump * .35, 0., 1.) * 3. + .5) / 3. * .9);
  // Glanz: Wo die Normale Sonne oder Mond ins Auge spiegelt
  for (int i = 0; i < 2; i++) if (light[i].w > 0.) {
    vec3 h = normalize(view + light[i].xyz);
    // Je weiter weg, desto mehr Neigungen stecken in einem Bildpunkt und desto breiter streut der Glanz
    float sharp = mix(90., 420., sqrt(near)), hit = pow(max(0., dot(n, h)), sharp);
    float shine = floor(clamp(hit * 1.5 * light[i].w * (1. - .45 * near) + bump * .3, 0., 1.) * 4. + .5) / 4.;
    c3 = mix(c3, lamp[i], shine * .92);
  }
  color = vec4(c3, 1.);
}`;

  let gl = null, canvas = null, at = null, off = false;
  function build() {
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    KINDS.forEach((_, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, map(i)); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    });
    at = {}; for (const id of ['swellMap', 'rippleMap', 'size', 'look', 'focal', 'turn', 'time', 'rough', 'layer', 'spin', 'tone', 'foam', 'lamp', 'light']) at[id] = gl.getUniformLocation(program, id);
    gl.uniform1i(at.swellMap, 0); gl.uniform1i(at.rippleMap, 1);
    gl.uniform3fv(at.spin, LAYERS.flatMap(([, , turn, , , , white]) => [Math.sin(turn / 360 * TAU), Math.cos(turn / 360 * TAU), white]));
    gl.uniform3fv(at.foam, unit(ART.C.foam));
  }
  const unit = (c) => ART.rgb(c).map((v) => v / 255);
  function ready() {
    if (off) return false;
    if (!canvas) {
      try {
        canvas = document.createElement('canvas');
        gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
        if (!gl) { off = true; return false; }
        // Das Handy darf die Grafikkarte jederzeit entziehen, etwa im Hintergrund. Danach wird alles neu aufgebaut.
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); at = null; });
        canvas.addEventListener('webglcontextrestored', () => { try { build(); } catch { off = true; } });
        build();
      } catch (e) { console.warn('Normal Maps', e.message); off = true; at = null; }
    }
    return !!at && !gl.isContextLost();
  }
  // Verschiebung einer Schicht in Kacheln, immer zwischen 0 und 1, damit die Rechengenauigkeit auch nach Stunden reicht
  function drift([, tile, turn, speed], x, north, t) {
    const s = Math.sin(turn / 360 * TAU), c = Math.cos(turn / 360 * TAU), wrap = (v) => v - Math.floor(v);
    return [wrap((c * x - s * north) / tile), wrap((s * x + c * north + speed * t) / tile)];
  }
  // eye: { f: Brennweite in Bildpunkten, bearing: Blick in Grad, x, y: Ort in m (y nach Süden), rows: so viele Zeilen von oben sind zu sehen, lights: [{ bearing, up: Höhe in Grad, color, power }] }
  function draw(g, W, h, y, t, colors, swell, eye) {
    if (W < 1 || h < 1 || !ready()) return false;
    if (canvas.width !== W || canvas.height !== h) { canvas.width = W; canvas.height = h; }
    const a = eye.bearing / 360 * TAU, lights = [0, 1].map((i) => eye.lights?.[i] || { bearing: 0, up: 0, color: '#000000', power: 0 });
    const rows = Math.min(h, Math.max(1, Math.ceil(eye.rows ?? h))); // Was Gehäuse oder Turm verdecken, muss niemand ausrechnen
    gl.viewport(0, 0, W, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, h - rows, W, rows);
    gl.uniform2f(at.size, W, h); gl.uniform2f(at.look, Math.sin(a), Math.cos(a)); gl.uniform1f(at.focal, eye.f); gl.uniform1f(at.turn, a); gl.uniform1f(at.time, t % 1000); gl.uniform1f(at.rough, swell);
    gl.uniform4fv(at.layer, LAYERS.flatMap((q) => [...drift(q, eye.x || 0, -(eye.y || 0), t), q[1], q[4] + q[5] * swell]));
    gl.uniform3fv(at.tone, colors.flatMap(unit)); gl.uniform3fv(at.lamp, lights.flatMap((q) => unit(q.color)));
    gl.uniform4fv(at.light, lights.flatMap((q) => { const b = q.bearing / 360 * TAU, u = q.up / 360 * TAU; return [Math.sin(b) * Math.cos(u), Math.cos(b) * Math.cos(u), Math.sin(u), q.power]; }));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!at || gl.isContextLost()) return false;
    g.drawImage(canvas, 0, 0, W, rows, 0, y, W, rows);
    return true;
  }
  root.NORMALS = { SIZE, LAYERS, map, drift, draw };
})(globalThis);
