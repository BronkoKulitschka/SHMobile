// Klangerzeugung: Alle Geräusche entstehen im Code, es gibt keine Tondateien.
// Was wann zu hören ist, entscheidet soundscape.js. Browser erlauben Ton erst nach der ersten Berührung.
(function (root) {
  const KEY = 'nebelsund-ton';
  const VOICES = 16; // so viele einmalige Klänge dürfen gleichzeitig laufen
  const rand = (a, b) => a + Math.random() * (b - a);

  // --- Schleifen für Motoren und Schrauben: einmal berechnet, danach ändert sich nur noch die Drehzahl ---
  // Jede Schleife hat ganze Schwingungen und läuft am Ende in den Anfang über, damit die Naht nicht knackt.
  function noiseRing(n, rate, low, high) {
    const raw = new Float32Array(n), out = new Float32Array(n), a = 1 - Math.exp(-6.283 * high / rate), b = 1 - Math.exp(-6.283 * low / rate);
    for (let i = 0; i < n; i++) raw[i] = Math.random() * 2 - 1;
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < n * 2; i++) { x += a * (raw[i % n] - x); y += a * (x - y); z += b * (y - z); out[i % n] = y - z; }
    return out;
  }
  // Zündungen: hits = [[Zeitpunkt 0…1, Stärke]], tones = [[Hz, Stärke]]
  function strokes(rate, seconds, hits, tones, decay, hissing) {
    const n = Math.round(rate * seconds), out = new Float32Array(n), air = noiseRing(n, rate, 250, 2600), len = Math.min(n, Math.round(rate * decay * 5));
    for (const [at, power] of hits) {
      const start = Math.round(at * n);
      for (let i = 0; i < len; i++) {
        const t = i / rate, env = Math.exp(-t / decay) * Math.min(1, t / 0.002) * power;
        let v = air[(start + i) % n] * hissing;
        for (const [f, k] of tones) v += Math.sin(6.2832 * f * t) * k;
        out[(start + i) % n] += v * env;
      }
    }
    return out;
  }
  // Schraube: Rauschen, das im Takt der Blätter anschwillt. first: Ein Blatt schlägt stärker
  function blades(rate, seconds, count, low, high, sharp, first) {
    const n = Math.round(rate * seconds), out = noiseRing(n, rate, low, high);
    for (let i = 0; i < n; i++) {
      const p = (i / n) * count, k = Math.floor(p) % 4 === 0 ? 1 : first;
      out[i] *= 0.15 + k * (0.5 + 0.5 * Math.cos(6.2832 * (p - Math.floor(p) - 0.5))) ** sharp;
    }
    return out;
  }
  // Summen aus festen Tönen, ganze Hz bei einer Sekunde Länge. wobble: Schwebung in Hz
  function hum(rate, tones, wobble, depth, hissing) {
    const n = rate, out = noiseRing(n, rate, 400, 3000);
    for (let i = 0; i < n; i++) {
      const t = i / rate; let v = out[i] * hissing;
      for (const [f, k] of tones) v += Math.sin(6.283185307 * f * t) * k;
      out[i] = v * (1 - depth + depth * Math.sin(6.283185307 * wobble * t));
    }
    return out;
  }
  const evenly = (powers) => powers.map((p, i) => [i / powers.length, p]);
  const LOOPS = {
    diesel: (r) => strokes(r, 1, evenly([1, 0.8, 0.95, 0.7, 1.05, 0.85, 0.95, 0.75, 0.9]), [[62, 0.7], [124, 0.6], [310, 0.5], [540, 0.22]], 0.035, 1.6),
    petrol: (r) => strokes(r, 0.5, evenly([1, 0.75, 0.9, 0.8, 1, 0.7, 0.95, 0.85, 1.05, 0.7, 0.9, 0.8]), [[118, 0.7], [236, 0.6], [470, 0.5], [940, 0.25]], 0.018, 1.3),
    steam: (r) => strokes(r, 1.2, [[0, 1], [0.17, 0.35], [0.34, 0.8], [0.5, 0.3], [0.67, 0.85], [0.84, 0.3]], [[74, 0.9], [148, 0.5], [390, 0.25]], 0.06, 2.6),
    bulb: (r) => strokes(r, 1, [[0, 1], [0.34, 0.85], [0.67, 0.95]], [[88, 0.8], [265, 0.7], [610, 0.45]], 0.04, 1),
    electric: (r) => hum(r, [[100, 0.5], [200, 0.4], [300, 0.3], [303, 0.2], [600, 0.16], [1180, 0.05], [1187, 0.04]], 5, 0.12, 0.25),
    cargo: (r) => blades(r, 2, 8, 90, 900, 2, 0.65),
    escort: (r) => blades(r, 1, 12, 250, 2200, 1.5, 0.75),
    sub: (r) => blades(r, 1, 4, 180, 1100, 1.2, 0.8),
    plane: (r) => strokes(r, 1, evenly(Array.from({ length: 36 }, (_, i) => [1, 0.8, 0.92][i % 3])), [[108, 0.5], [216, 0.6], [432, 0.45], [756, 0.2]], 0.012, 0.9),
    torpedo: (r) => hum(r, [[620, 0.14], [930, 0.11], [937, 0.09], [1550, 0.06], [2180, 0.03]], 34, 0.4, 2),
  };
  // Gleiche mittlere Lautstärke für alle Schleifen, Spitzen bleiben unter 1
  function level(data) {
    let sum = 0, peak = 0;
    for (const v of data) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    const k = Math.min(0.2 / Math.sqrt(sum / data.length), 0.98 / peak);
    for (let i = 0; i < data.length; i++) data[i] *= k;
    return data;
  }

  // --- Tonstudio: baut alles für einen Audio-Kontext auf. Der Test nutzt dasselbe mit einem Offline-Kontext. ---
  function studio(ctx) {
    const rate = ctx.sampleRate, buffers = {};
    const gain = (value, ...to) => { const g = ctx.createGain(); g.gain.value = value; for (const t of to) g.connect(t); return g; };
    const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    const panner = (to) => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); p.connect(to); return p; };
    const buffer = (channels) => { const b = ctx.createBuffer(channels.length, channels[0].length, rate); channels.forEach((c, i) => b.getChannelData(i).set(c)); return b; };
    const loop = (name) => (buffers[name] ||= buffer([level(LOOPS[name](rate))]));

    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.18;
    const master = gain(0.8, filter('highpass', 38, 0.5, limit)); // tiefer gibt kein Handy wieder
    limit.connect(ctx.destination);
    // Hall: unter Wasser lang und dumpf, an der Luft fast unhörbar
    const hall = ctx.createConvolver(), tail = Math.round(rate * 2.4);
    hall.buffer = buffer([0, 1].map(() => {
      const d = new Float32Array(tail); let x = 0;
      for (let i = 0; i < tail; i++) { const t = i / tail; x += (0.5 - 0.42 * t) * (Math.random() * 2 - 1 - x); d[i] = x * Math.exp(-5 * t) * Math.min(1, i / 400); }
      return d;
    }));
    hall.connect(master);
    const wet = gain(0.12, hall), bed = gain(1, master), room = gain(0.06, hall);
    const buses = { out: filter('lowpass', 9000, 0.3), in: gain(1, master, room), ui: gain(1, master) };
    buses.out.connect(master); buses.out.connect(wet);

    const white = buffer([noiseRing(rate * 3, rate, 20, rate / 2.2)]), brown = buffer([level(noiseRing(rate * 5, rate, 25, 260))]);
    function run(buf, to, at = 0) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); s.start(at, Math.random() * buf.duration); return s; }

    // --- Bausteine für einmalige Klänge. o: Stimme mit Ziel und Startzeit ---
    function shape(o, at, peak, attack, length) {
      const g = ctx.createGain(); g.gain.value = 0;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(length, attack + 0.02));
      g.connect(o.to); o.end = Math.max(o.end, at + length + 0.1);
      return g;
    }
    function tone(o, type, from, to, peak, length, delay = 0, attack = 0.01) {
      const at = o.at + delay, s = ctx.createOscillator();
      s.type = type; s.frequency.setValueAtTime(from, at); s.frequency.exponentialRampToValueAtTime(to, at + length);
      s.connect(shape(o, at, peak, attack, length)); s.start(at); s.stop(at + length + 0.05);
      return s;
    }
    function hiss(o, from, to, peak, length, delay = 0, attack = 0.01, type = 'lowpass', q = 0.7) {
      const at = o.at + delay, s = ctx.createBufferSource(), f = filter(type, from, q);
      s.buffer = white; s.loop = true; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + length);
      s.connect(f).connect(shape(o, at, peak, attack, length)); s.start(at, Math.random() * 2.9); s.stop(at + length + 0.05);
    }
    // Schwebung für Hupen und Ächzen
    function shake(o, param, hz, amount, length, delay = 0) {
      const s = ctx.createOscillator(), g = gain(amount, param); s.frequency.value = hz; s.connect(g); s.start(o.at + delay); s.stop(o.at + delay + length);
    }
    const BELL = [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.12]];
    const metal = (o, f, peak, length, delay = 0) => { for (const [k, p] of BELL) tone(o, 'sine', f * k * rand(0.99, 1.01), f * k, peak * p, length / k ** 0.6, delay, 0.002); };
    const clank = (o, f, peak, delay = 0) => { metal(o, f, peak, 0.22, delay); hiss(o, 2400, 700, peak * 1.2, 0.07, delay, 0.002, 'bandpass'); };
    function bubbles(o, count, span, peak, delay = 0) {
      for (let i = 0; i < count; i++) { const f = rand(280, 950); tone(o, 'sine', f, f * rand(1.4, 2.1), peak * rand(0.3, 1), rand(0.05, 0.13), delay + span * Math.random() ** 1.4, 0.012); }
    }
    function groan(o, f, peak, length, delay = 0) {
      const at = o.at + delay, s = ctx.createOscillator(), g = shape(o, at, peak, length * 0.35, length);
      s.type = 'sawtooth'; s.frequency.setValueAtTime(f, at); s.frequency.linearRampToValueAtTime(f * rand(1.15, 1.5), at + length * 0.4); s.frequency.linearRampToValueAtTime(f * rand(0.7, 0.9), at + length);
      shake(o, s.frequency, rand(9, 17), f * 0.06, length, delay);
      for (const k of [rand(330, 460), rand(800, 1150)]) s.connect(filter('bandpass', k, 7, g));
      s.start(at); s.stop(at + length + 0.05);
    }

    // [Weg, Pegel, Aufbau]. out: draußen, richtungsabhängig und getaucht gedämpft. in: im Boot. ui: Bedienung und Musik
    const SOUNDS = {
      // Sonar
      ping: ['out', 1, (o) => { tone(o, 'sine', 1180, 1150, 0.4, 1.5, 0, 0.004); tone(o, 'sine', 1770, 1720, 0.07, 0.7, 0, 0.004); tone(o, 'sine', 2360, 2300, 0.05, 0.25, 0, 0.002); }],
      echo: ['out', 1.4, (o) => { for (const [d, p] of [[0.9, 0.2], [1.2, 0.13], [1.55, 0.07]]) { tone(o, 'sine', 1150, 1115, p, 0.7, d, 0.03); hiss(o, 1150, 1100, p * 0.5, 0.5, d, 0.03, 'bandpass', 12); } }],
      pinged: ['out', 1, (o) => { for (const d of [0, 0.5]) { tone(o, 'sine', 880, 850, 0.4, 0.9, d, 0.004); tone(o, 'triangle', 440, 425, 0.12, 0.5, d, 0.01); } }],
      search: ['out', 1.4, (o) => { tone(o, 'sine', 1420, 1390, 0.3, 0.9, 0, 0.005); tone(o, 'sine', 1420, 1390, 0.06, 0.6, 0.32, 0.03); }],
      ready: ['ui', 3.9, (o) => { tone(o, 'sine', 1180, 1180, 0.1, 0.12); tone(o, 'sine', 1180, 1180, 0.05, 0.18, 0.12); }],
      // Waffen
      launch: ['in', 1.4, (o) => {
        clank(o, 310, 0.16); hiss(o, 3200, 320, 0.55, 0.75, 0.05, 0.02); hiss(o, 700, 180, 0.3, 1.3, 0.1, 0.1, 'bandpass'); tone(o, 'sine', 170, 55, 0.5, 0.45, 0.05);
        bubbles(o, 12, 1.1, 0.1, 0.35); for (const f of [620, 933]) tone(o, 'sawtooth', f * 0.5, f, 0.02, 1.6, 0.4, 0.3);
      }],
      loaded: ['in', 1.9, (o) => { hiss(o, 900, 500, 0.12, 0.35, 0, 0.1, 'bandpass', 2); clank(o, 240, 0.16, 0.3); clank(o, 360, 0.13, 0.46); }],
      boom: ['out', 1, (o) => {
        hiss(o, 6500, 400, 0.6, 0.28, 0, 0.002); hiss(o, 1500, 70, 1, 2.6, 0.01, 0.01); tone(o, 'sine', 110, 28, 0.9, 1.5); tone(o, 'triangle', 420, 80, 0.6, 0.5);
        hiss(o, 420, 130, 0.35, 3.4, 0.5, 0.5); for (let i = 0; i < 6; i++) clank(o, rand(160, 620), rand(0.03, 0.09), rand(0.35, 1.9)); bubbles(o, 14, 2.4, 0.09, 0.7); duck(0.35, 2.2);
      }],
      wreck: ['in', 1, (o) => {
        hiss(o, 7000, 300, 0.8, 0.4, 0, 0.002); hiss(o, 1800, 60, 1, 2.8, 0.01, 0.01); tone(o, 'sine', 95, 26, 1, 1.9); hiss(o, 2600, 700, 0.3, 3.4, 0.5, 0.6, 'bandpass', 0.8);
        for (const d of [0.7, 1.7]) groan(o, rand(65, 90), 0.5, 1.5, d); bubbles(o, 18, 3, 0.12, 0.8); duck(0.2, 3);
      }],
      depthcharge: ['out', 1, (o) => { tone(o, 'sine', 1900, 700, 0.1, 0.04, 0, 0.002); hiss(o, 3200, 110, 1, 1.7, 0.05, 0.004); tone(o, 'sine', 130, 30, 1, 1.2, 0.05); hiss(o, 520, 150, 0.4, 2.8, 0.3, 0.3); bubbles(o, 16, 2, 0.1, 0.5); clank(o, rand(170, 230), 0.12, 0.09); duck(0.45, 1.6); }],
      burst: ['out', 1.6, (o) => { hiss(o, 5200, 260, 0.7, 0.8, 0, 0.003); tone(o, 'sine', 170, 45, 0.6, 0.5); hiss(o, 1800, 700, 0.2, 1.2, 0.15, 0.1, 'bandpass'); duck(0.65, 0.8); }],
      gun: ['out', 2.7, (o) => { hiss(o, 8000, 500, 0.8, 0.22, 0, 0.001); tone(o, 'triangle', 260, 55, 0.7, 0.28, 0, 0.002); hiss(o, 900, 160, 0.3, 1.1, 0.05, 0.02); }],
      hurt: ['in', 1, (o) => { hiss(o, 6000, 300, 0.7, 0.35, 0, 0.002); clank(o, 190, 0.3); clank(o, 330, 0.16, 0.12); tone(o, 'sine', 120, 38, 0.7, 0.6); groan(o, 80, 0.4, 0.9, 0.3); hiss(o, 3200, 2000, 0.08, 1.4, 0.4, 0.2, 'bandpass', 2); duck(0.5, 1); }],
      strike: ['out', 1.6, (o) => { hiss(o, 3600, 250, 0.5, 0.6, 0, 0.003); clank(o, 260, 0.2, 0.04); tone(o, 'sine', 140, 45, 0.4, 0.5); }],
      splash: ['out', 2.2, (o) => { hiss(o, 700, 2600, 0.35, 0.12, 0, 0.01, 'bandpass'); hiss(o, 3400, 700, 0.3, 0.7, 0.08, 0.02, 'bandpass'); tone(o, 'sine', 210, 90, 0.3, 0.2, 0.03); bubbles(o, 9, 0.9, 0.12, 0.25); }],
      miss: ['out', 4.2, (o) => { tone(o, 'sawtooth', 460, 120, 0.05, 1, 0, 0.05); hiss(o, 600, 180, 0.14, 0.8, 0.2, 0.15); bubbles(o, 7, 0.8, 0.07, 0.5); }],
      // Boot und Besatzung
      klaxon: ['in', 3.7, (o) => { for (const d of [0, 0.62]) for (const f of [233, 311]) { const s = tone(o, 'sawtooth', f, f * 1.12, 0.09, 0.5, d, 0.04); shake(o, s.frequency, 27, f * 0.05, 0.55, d); } }],
      flood: ['in', 2, (o) => { hiss(o, 1500, 500, 0.24, 2.4, 0.1, 0.4, 'bandpass', 0.8); hiss(o, 380, 200, 0.2, 2.8, 0.2, 0.6); bubbles(o, 16, 2.2, 0.09, 0.4); }],
      blow: ['in', 1.6, (o) => { clank(o, 420, 0.09); hiss(o, 5200, 1500, 0.2, 2, 0.05, 0.05, 'bandpass', 0.6); hiss(o, 700, 300, 0.2, 2.4, 0.3, 0.4); bubbles(o, 14, 2, 0.09, 0.5); }],
      under: ['out', 1.4, (o) => { hiss(o, 2200, 260, 0.35, 1.5, 0, 0.1); bubbles(o, 18, 1.6, 0.1, 0.1); }],
      emerge: ['out', 1, (o) => { hiss(o, 380, 3200, 0.3, 0.9, 0, 0.3, 'bandpass'); hiss(o, 3600, 900, 0.28, 1.9, 0.6, 0.1, 'bandpass', 0.5); }],
      hoist: ['in', 2.2, (o, { step = 1 }) => { const [a, b] = step > 0 ? [170, 255] : [255, 170]; tone(o, 'sawtooth', a, b, 0.07, 0.8, 0, 0.08); tone(o, 'triangle', a * 3, b * 3, 0.05, 0.8, 0, 0.08); hiss(o, 1400, 1900, 0.05, 0.8, 0, 0.1, 'bandpass', 3); clank(o, 520, 0.08, 0.78); }],
      telegraph: ['in', 1.6, (o, { step = 2 }) => { hiss(o, 2000, 1200, 0.1, 0.09, 0, 0.004, 'bandpass', 2); for (let i = 0; i < clampStep(step); i++) metal(o, 1250, 0.11, 0.55, 0.08 + i * 0.17); }],
      // Maschinenraum
      crank: ['in', 1.7, (o) => { hiss(o, 3800, 900, 0.3, 0.7, 0, 0.02, 'bandpass'); for (let i = 0; i < 5; i++) tone(o, 'triangle', 62 + i * 9, 40, 0.4, 0.16, 0.15 + i * (0.24 - i * 0.02), 0.01); clank(o, 210, 0.12, 0.05); }],
      clutch: ['in', 2, (o) => { clank(o, 230, 0.2); clank(o, 340, 0.14, 0.18); tone(o, 'sawtooth', 90, 300, 0.05, 1.1, 0.2, 0.3); }],
      ratchet: ['in', 5, (o) => { hiss(o, 2300, 1500, 0.08, 0.03, 0, 0.002, 'bandpass', 3); tone(o, 'triangle', 480, 360, 0.05, 0.04, 0, 0.002); }],
      wrench: ['in', 2.4, (o) => { groan(o, 210, 0.14, 0.25); clank(o, 520, 0.1, 0.12); }],
      // Torpedoraum: Klappe, Kettenzug, Wasser läuft ins Rohr
      door: ['in', 2, (o) => { groan(o, 150, 0.12, 0.3); clank(o, 170, 0.26, 0.22); clank(o, 290, 0.12, 0.3); }],
      chain: ['in', 1.8, (o) => { for (let i = 0; i < 7; i++) clank(o, rand(620, 880), 0.05, i * 0.07); hiss(o, 700, 300, 0.14, 0.5, 0.4, 0.1, 'bandpass', 2); clank(o, 150, 0.24, 0.8); }],
      soak: ['in', 1.8, (o) => { clank(o, 360, 0.12); hiss(o, 1500, 420, 0.24, 2.4, 0.08, 0.15); bubbles(o, 18, 2.2, 0.09, 0.3); }],
      fuse: ['in', 3, (o) => { clank(o, 760, 0.08); hiss(o, 5200, 3000, 0.06, 0.08, 0.05, 0.002, 'bandpass', 2); }],
      steam: ['in', 1.8, (o) => { hiss(o, 5600, 3600, 0.1, 1.2, 0, 0.15, 'bandpass', 0.8); }],
      spark: ['in', 2.6, (o) => { for (let i = 0; i < 4; i++) hiss(o, 6500, 2500, 0.1, 0.03, i * rand(0.04, 0.1), 0.001, 'bandpass', 1.5); }],
      scrape: ['in', 1.4, (o) => { hiss(o, 900, 420, 0.5, 1.7, 0, 0.05, 'bandpass', 1.4); hiss(o, 2600, 1500, 0.14, 1.3, 0.1, 0.1, 'bandpass', 3); groan(o, 74, 0.6, 1.4, 0.1); tone(o, 'sine', 100, 42, 0.5, 0.5); }],
      power: ['in', 4, (o) => { for (const d of [0, 0.35, 0.7]) tone(o, 'square', 440 - d * 180, 420 - d * 180, 0.07, 0.24, d); }],
      warn: ['in', 3.5, (o) => { for (const d of [0, 0.3, 0.6]) { tone(o, 'sawtooth', 392, 294, 0.12, 0.26, d); tone(o, 'square', 196, 147, 0.06, 0.26, d); } }],
      contact: ['in', 2.1, (o) => { metal(o, 880, 0.11, 0.35); metal(o, 1175, 0.12, 0.6, 0.14); }],
      hear: ['out', 3.7, (o) => { for (let i = 0; i < 4; i++) { hiss(o, 520, 320, 0.34 - i * 0.05, 0.17, i * 0.21, 0.05, 'bandpass', 1.5); tone(o, 'sine', 150, 105, 0.12, 0.13, i * 0.21, 0.03); } }],
      // Suchflugzeug: Katapultstart, Funkmeldung, Landung auf dem Wasser
      takeoff: ['out', 1.7, (o) => { hiss(o, 5200, 900, 0.3, 0.5, 0, 0.01, 'bandpass'); clank(o, 280, 0.16); for (const f of [108, 216, 432]) tone(o, 'sawtooth', f * 0.6, f * 1.1, 0.07, 1.8, 0.1, 0.4); hiss(o, 900, 1700, 0.14, 1.8, 0.15, 0.5, 'bandpass'); }],
      radio: ['in', 2.1, (o) => { let d = 0.06; hiss(o, 2600, 2200, 0.05, 1.5, 0, 0.03, 'bandpass', 2); for (const l of [0.06, 0.06, 0.06, 0.18, 0.06, 0.18]) { tone(o, 'triangle', 820, 820, 0.22, l + 0.03, d, 0.004); d += l + 0.09; } }],
      morse: ['in', 1.6, (o) => { let d = 0; for (let i = 0; i < 4; i++) { const l = Math.random() < 0.5 ? 0.05 : 0.15; tone(o, 'triangle', 820, 820, 0.12, l + 0.02, d, 0.004); d += l + 0.05; } }],
      landing: ['out', 1.8, (o) => { for (const f of [108, 216, 432]) tone(o, 'sawtooth', f, f * 0.4, 0.06, 1.3, 0, 0.1); hiss(o, 3200, 700, 0.28, 1.2, 0.5, 0.15, 'bandpass'); bubbles(o, 6, 0.8, 0.06, 0.8); }],
      // Bedienung und Musik
      tick: ['ui', 9.9, (o) => { hiss(o, 2800, 1700, 0.09, 0.035, 0, 0.002, 'bandpass', 2); tone(o, 'triangle', 620, 420, 0.05, 0.04, 0, 0.002); }],
      aim: ['ui', 10, (o, { step = 1 }) => { tone(o, 'triangle', 560 + step * 110, 560 + step * 110, 0.11, 0.07, 0, 0.003); }],
      lock: ['ui', 2.1, (o) => { tone(o, 'triangle', 990, 990, 0.2, 0.1); tone(o, 'triangle', 1485, 1485, 0.2, 0.32, 0.09); tone(o, 'sine', 2970, 2970, 0.03, 0.25, 0.09); }],
      done: ['ui', 2.1, (o) => { metal(o, 660, 0.12, 0.35); metal(o, 990, 0.1, 0.5, 0.1); }],
      away: ['ui', 2.7, (o) => { tone(o, 'triangle', 520, 520, 0.13, 0.16); tone(o, 'triangle', 390, 385, 0.13, 0.3, 0.15); }],
      horn: ['out', 1.7, (o) => { for (const f of [165, 208, 247]) { tone(o, 'sawtooth', f * 0.97, f, 0.1, 1.3, 0, 0.09); tone(o, 'triangle', f * 2, f * 2, 0.05, 1.2, 0, 0.12); } hiss(o, 900, 700, 0.05, 1.2, 0, 0.1, 'bandpass'); }],
      win: ['ui', 1, (o) => { [392, 523, 659, 784].forEach((f, i) => { const l = i === 3 ? 1.3 : 0.3, d = i * 0.16; tone(o, 'triangle', f, f, 0.2, l, d); tone(o, 'square', f / 2, f / 2, 0.035, l, d); tone(o, 'sine', f * 2, f * 2, 0.05, l * 0.7, d); }); for (const f of [523, 659]) tone(o, 'triangle', f, f, 0.1, 1.3, 0.48); }],
      lose: ['ui', 1, (o) => { [392, 330, 262].forEach((f, i) => { const l = i === 2 ? 1.4 : 0.4, d = i * 0.28; tone(o, 'triangle', f, f * 0.98, 0.2, l, d); tone(o, 'sawtooth', f / 2, f * 0.49, 0.045, l, d); }); tone(o, 'triangle', 311, 305, 0.1, 1.4, 0.56); }],
      // Stimmung, soundscape.js streut diese zufällig ein
      gull: ['out', 3.3, (o) => { const f = rand(1150, 1500), n = Math.floor(rand(2, 5)); for (let i = 0; i < n; i++) { tone(o, 'triangle', f * 1.25, f * 0.8, 0.035, 0.24, i * 0.3, 0.04); tone(o, 'sawtooth', f * 1.26, f * 0.81, 0.008, 0.22, i * 0.3, 0.05); } }],
      foghorn: ['out', 1, (o) => { for (const [f, d, l] of [[147, 0, 1.6], [110, 1.5, 2.2]]) { tone(o, 'sawtooth', f, f * 0.98, 0.05, l, d, 0.25); tone(o, 'triangle', f * 2, f * 1.96, 0.05, l, d, 0.25); } }],
      lap: ['out', 2.2, (o) => { hiss(o, 500, rand(1100, 1800), 0.09, rand(0.4, 0.9), 0, 0.15, 'bandpass'); bubbles(o, 4, 0.5, 0.03, 0.1); }],
      drip: ['in', 4.9, (o) => { const f = rand(900, 1500); tone(o, 'sine', f, f * 1.7, 0.07, 0.06, 0, 0.003); tone(o, 'sine', f * 1.2, f * 1.9, 0.025, 0.05, 0.13, 0.003); }],
      gauge: ['in', 13, (o) => { for (let i = 0; i < 3; i++) hiss(o, 3400, 2600, 0.035, 0.03, i * rand(0.12, 0.2), 0.002, 'bandpass', 4); }],
      bubbles: ['out', 2.2, (o) => bubbles(o, 9, 1.2, 0.05)],
      creak: ['in', 1.5, (o) => { groan(o, rand(55, 105), 0.4, rand(0.7, 1.6)); if (Math.random() < 0.4) metal(o, rand(180, 320), 0.05, 0.5, rand(0.3, 1)); }],
      groan: ['out', 1, (o) => { groan(o, rand(50, 90), 0.8, rand(1.2, 2.2)); hiss(o, 420, 200, 0.12, 1.6, 0.2, 0.4); bubbles(o, 8, 1.6, 0.07); if (Math.random() < 0.5) clank(o, rand(140, 300), 0.08, rand(0.4, 1.4)); }],
      pulse: ['ui', 1.6, (o) => { for (const [d, p] of [[0, 0.3], [0.17, 0.2]]) { tone(o, 'sine', 96, 48, p, 0.16, d, 0.008); tone(o, 'triangle', 390, 190, p * 0.5, 0.1, d, 0.006); } }],
    };
    const clampStep = (n) => Math.max(1, Math.min(4, n));
    // Große Explosionen drücken die Dauergeräusche kurz weg
    function duck(to, seconds) {
      const t = ctx.currentTime; bed.gain.cancelScheduledValues(t); bed.gain.setTargetAtTime(to, t, 0.02); bed.gain.setTargetAtTime(1, t + 0.25, seconds / 3);
    }
    let live = [], last = {};
    function play(name, opts = {}) {
      const sound = SOUNDS[name], now = ctx.currentTime;
      // Dieselbe Sache kann über Meldung und Spielzustand zugleich ankommen
      if (!sound || now - last[name] < 0.08) return false;
      live = live.filter((o) => { if (o.end > now) return true; o.top.disconnect(); return false; });
      if (live.length >= VOICES) return false;
      last[name] = now;
      // Stimme: Lautstärke, Dämpfung nach Entfernung, Richtung
      const pan = panner(buses[sound[0]]), top = gain((opts.gain ?? 1) * sound[1], opts.cut ? filter('lowpass', opts.cut, 0.3, pan) : pan);
      if (pan.pan) pan.pan.value = opts.pan || 0;
      const o = { to: top, at: now + 0.005, end: now + 0.05, top: pan };
      sound[2](o, opts); live.push(o);
      return true;
    }

    // --- Dauergeräusche ---
    const params = new Map();
    // Nur echte Änderungen weitergeben, sonst sammeln sich in jedem Bild neue Einträge
    function set(param, value, k = 0.25) {
      const old = params.get(param);
      if (old !== undefined && Math.abs(value - old) <= Math.abs(old) * 0.004 + 1e-5) return;
      params.set(param, value); param.setTargetAtTime(value, ctx.currentTime, k);
    }
    // Eine Schleife mit Drehzahl, Dämpfung und Richtung. Ein anderer Motor löst den alten weich ab.
    function looper(to) {
      let now = null;
      function drop(old) { set(old.gain.gain, 0, 0.12); old.source.stop(ctx.currentTime + 1); old.source.onended = () => old.pan.disconnect(); for (const p of old.params) params.delete(p); }
      return (want) => {
        if (now && (!want || want.loop !== now.loop)) { drop(now); now = null; }
        if (!want) return;
        if (!now) {
          const pan = panner(to), g = gain(0, pan), cut = filter('lowpass', want.cut || 9000, 0.4, g), source = run(loop(want.loop), cut);
          source.playbackRate.value = want.rate; if (pan.pan) pan.pan.value = want.pan || 0;
          now = { loop: want.loop, pan, gain: g, cut, source, params: [g.gain, cut.frequency, source.playbackRate, pan.pan] };
        }
        set(now.source.playbackRate, want.rate, 0.35); set(now.gain.gain, want.gain, 0.3); set(now.cut.frequency, want.cut || 9000);
        if (now.pan.pan) set(now.pan.pan, want.pan || 0, 0.12);
      };
    }
    let sea = null;
    function water() {
      const layer = (buf, type, f, q) => { const g = gain(0, bed), cut = filter(type, f, q, g); run(buf, cut); return { g: g.gain, f: cut.frequency }; };
      return { waves: layer(white, 'lowpass', 700, 0.3), wind: layer(white, 'bandpass', 480, 2.2), deep: layer(brown, 'lowpass', 420, 0.5), wash: layer(white, 'bandpass', 1100, 0.6), vent: layer(white, 'bandpass', 340, 1.2), hum: looper(bed) };
    }
    const outBed = gain(1, bed); outBed.connect(wet);
    const engine = looper(bed), torpedo = looper(outBed), plane = looper(outBed), screws = [0, 1, 2].map(() => ({ id: null, set: looper(outBed) })), due = new Map();
    function update(m) {
      sea ||= water();
      const t = ctx.currentTime, swell = 0.62 + 0.28 * Math.sin(t * 0.7) + 0.16 * Math.sin(t * 1.13 + 1), gust = 0.6 + 0.3 * Math.sin(t * 0.31) + 0.2 * Math.sin(t * 0.83 + 2);
      set(sea.waves.g, m.waves * 0.1 * swell); set(sea.waves.f, 420 + 620 * swell);
      set(sea.wind.g, m.wind * 0.07 * gust); set(sea.wind.f, 340 + 260 * gust);
      set(sea.deep.g, m.deep * 0.1 * (0.85 + 0.15 * swell)); set(sea.wash.g, m.wash * 0.05 * (0.8 + 0.3 * swell)); set(sea.vent.g, m.room * 0.028);
      sea.hum(m.room ? { loop: 'electric', rate: 0.5, gain: m.room * 0.05, cut: 700 } : null);
      set(buses.out.frequency, m.cut); set(wet.gain, m.wet);
      engine(m.engine && { ...m.engine, gain: m.engine.gain * 0.36 });
      torpedo(m.torpedo && { loop: 'torpedo', ...m.torpedo, gain: m.torpedo.gain * 0.22, cut: 4200 });
      plane(m.plane && { loop: 'plane', ...m.plane, gain: m.plane.gain * 0.5 });
      // Jedes Schiff behält seine Schleife, solange es zu hören ist
      for (const s of screws) if (!m.screws.some((w) => w.id === s.id)) s.id = null;
      for (const w of m.screws) if (!screws.some((s) => s.id === w.id)) { const free = screws.find((s) => s.id === null); if (free) free.id = w.id; }
      for (const s of screws) { const w = m.screws.find((x) => x.id === s.id); s.set(w ? { ...w, gain: w.gain * 0.5, cut: 700 + 3300 * Math.min(1, w.gain * 1.5) } : null); }
      const wanted = new Set();
      for (const a of m.ambient) {
        const key = a.name + (a.id || ''); wanted.add(key);
        const wait = a.steady ? a.every : a.every * rand(0.5, 1.5);
        if (!due.has(key)) due.set(key, t + (a.steady ? 0.3 : wait * 0.6));
        // Wird der Takt schneller, gilt das sofort
        else if (a.steady && due.get(key) > t + a.every) due.set(key, t + a.every);
        if (t >= due.get(key)) { due.set(key, t + wait); if (live.length < VOICES / 2 || a.steady) play(a.name, a.opts); } // Stimmung lässt Platz für Wichtiges
      }
      for (const key of due.keys()) if (!wanted.has(key)) due.delete(key);
    }
    return { play, update, names: Object.keys(SOUNDS), get voices() { return live.length; } };
  }

  // --- Anschluss an das Spiel ---
  let on = true, ctx = null, desk = null, before = null, scene = null, mixed = 0, quiet = null;
  try { on = localStorage.getItem(KEY) !== 'aus'; } catch { /* kein Speicher */ }
  const ready = () => on && ctx && ctx.state === 'running';

  function wake() {
    if (!on || document.hidden) return;
    clearTimeout(quiet);
    if (!ctx) {
      const Audio = root.AudioContext || root.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio(); desk = studio(ctx);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  const play = (name, opts) => { if (ready()) desk.play(name, opts); };
  // ship: Kennung des betroffenen Schiffs, damit der Klang aus der richtigen Richtung kommt
  function news(key, ship) { const hit = SCAPE.news(key, ship, before?.game, scene); if (hit) play(...hit); }
  // In jedem Bild. game: null = Menü oder Pause, where: { station, bearing, menu }
  function follow(game, where) {
    const now = game ? SCAPE.snapshot(game) : null;
    for (const [name, opts] of SCAPE.cues(before, now, where)) play(name, opts);
    before = now; scene = where;
    if (!ready()) return;
    const t = ctx.currentTime;
    if (t - mixed < 0.07) return; // die Dauergeräusche brauchen keine 60 Bilder pro Sekunde
    mixed = t; desk.update(SCAPE.mix(game, where));
  }
  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'an' : 'aus'); } catch { /* kein Speicher */ }
    if (on) { wake(); quiet = setTimeout(() => play('lock'), 60); } else { clearTimeout(quiet); ctx?.suspend().catch(() => {}); }
  }
  if (root.document) {
    for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, wake, true);
    addEventListener('click', (e) => { if (e.target.closest?.('button')) play('tick'); }, true);
    document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else wake(); });
  }
  root.SOUND = { play, news, follow, toggle, studio, get on() { return on; }, get context() { return ctx; }, get voices() { return desk?.voices ?? 0; } };
})(globalThis);
