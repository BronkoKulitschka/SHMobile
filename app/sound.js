// Alle Geräusche entstehen im Code, es gibt keine Tondateien.
// Browser erlauben Ton erst nach der ersten Berührung, deshalb startet hier alles mit dem ersten Tippen.
(function (root) {
  const KEY = 'nebelsund-ton';
  let on = true, ctx = null, master = null, noise = null, bed = null;
  try { on = localStorage.getItem(KEY) !== 'aus'; } catch { /* kein Speicher */ }

  function wake() {
    if (!on || document.hidden) return;
    if (!ctx) {
      const Audio = root.AudioContext || root.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = ctx.createGain(); master.gain.value = 0.7;
      const limit = ctx.createDynamicsCompressor(); master.connect(limit).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      bed = background();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, wake, true);
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else wake(); });

  // --- Bausteine ---
  function shape(at, peak, attack, length) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    g.connect(master);
    return g;
  }
  function tone(type, from, to, peak, length, delay = 0, attack = 0.01) {
    const at = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
    o.connect(shape(at, peak, attack, length)); o.start(at); o.stop(at + length + 0.05);
  }
  function hiss(from, to, peak, length, delay = 0, attack = 0.01, type = 'lowpass') {
    const at = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + length);
    s.connect(f).connect(shape(at, peak, attack, length)); s.start(at, Math.random()); s.stop(at + length + 0.05);
  }

  const SOUNDS = {
    ping() { tone('sine', 1150, 1080, 0.35, 1.6); tone('sine', 1150, 1080, 0.1, 1.2, 0.35); },
    echo() { for (const d of [0.9, 1.25]) tone('sine', 1080, 1040, 0.16, 0.7, d, 0.03); },
    pinged() { for (const d of [0, 0.5]) tone('sine', 860, 820, 0.4, 0.8, d); },
    launch() { hiss(1800, 250, 0.5, 0.9, 0, 0.03); tone('sine', 130, 55, 0.4, 0.5); },
    boom() { hiss(900, 60, 0.9, 2.4); tone('sine', 85, 28, 0.9, 1.6); hiss(300, 120, 0.25, 3, 0.8, 0.5); },
    far() { hiss(220, 50, 0.4, 2, 0, 0.05); tone('sine', 55, 28, 0.35, 1.4); },
    miss() { hiss(500, 150, 0.15, 0.6, 0, 0.1); },
    contact() { tone('square', 520, 520, 0.09, 0.12); tone('square', 780, 780, 0.09, 0.2, 0.14); },
    hear() { for (const d of [0, 0.22, 0.44]) hiss(420, 300, 0.3, 0.14, d, 0.03, 'bandpass'); },
    lock() { tone('triangle', 880, 880, 0.22, 0.1); tone('triangle', 1320, 1320, 0.22, 0.2, 0.09); },
    warn() { for (const d of [0, 0.28]) tone('sawtooth', 330, 250, 0.13, 0.24, d); },
    done() { tone('triangle', 660, 660, 0.2, 0.25); },
    horn() { tone('sawtooth', 165, 160, 0.14, 1.1, 0, 0.08); tone('sawtooth', 208, 202, 0.1, 1.1, 0, 0.08); },
    win() { [392, 523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.24, i === 3 ? 0.9 : 0.25, i * 0.16)); },
    lose() { [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.98, 0.22, i === 2 ? 1 : 0.35, i * 0.28)); },
  };
  function play(name) { if (on && ctx && ctx.state === 'running' && SOUNDS[name]) SOUNDS[name](); }

  // Welche Meldung wie klingt. Schlüssel aus i18n.js
  const NEWS = {
    evHit: 'boom', arcSunk: 'boom', arcOther: 'far', evMiss: 'miss', evSeen: 'contact', arcSeen: 'contact', evHeard: 'hear',
    evAlert: 'warn', evBattery: 'warn', evAground: 'warn', arcEdge: 'warn', evRefill: 'done', evWaypoint: 'done', evStep: 'done', arcNewBoat: 'done', arcGo: 'horn', arcEcho: 'echo', arcPinged: 'pinged',
  };
  const news = (key) => play(NEWS[key]);

  // --- Dauergeräusche: Wasser und Maschine ---
  function background() {
    const water = ctx.createBufferSource(), cut = ctx.createBiquadFilter(), waterGain = ctx.createGain();
    water.buffer = noise; water.loop = true; cut.type = 'lowpass'; cut.frequency.value = 300; waterGain.gain.value = 0;
    water.connect(cut).connect(waterGain).connect(master); water.start();
    const engine = ctx.createGain(), soft = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(), beat = ctx.createOscillator(), depth = ctx.createGain(), pulse = ctx.createGain();
    engine.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 420; a.type = 'sawtooth'; b.type = 'triangle'; beat.type = 'sine'; depth.gain.value = 0.35; pulse.gain.value = 0.65;
    beat.connect(depth).connect(pulse.gain);
    a.connect(soft); b.connect(soft); soft.connect(pulse).connect(engine).connect(master);
    a.start(); b.start(); beat.start();
    return { cut, waterGain, engine, a, b, beat };
  }
  // In jedem Bild: Maschine und Wasser folgen dem Boot, Abschuss und Zielerfassung klingen von selbst. null = Menü
  let before = null;
  function follow(game) {
    const now = game && { game, ammo: game.ammo, locked: Object.values(game.recorded).filter((v) => v >= 1).length };
    if (now && before && before.game === game) {
      if (now.ammo < before.ammo) play('launch');
      if (now.locked > before.locked) play('lock');
    }
    before = now;
    if (!bed || ctx.state !== 'running') return;
    const t = ctx.currentTime, set = (p, v, k = 0.25) => p.setTargetAtTime(v, t, k);
    const v = game && !game.arcade?.down ? Math.abs(game.boat.speed) : 0, up = !!game && game.boat.depth < 4;
    set(bed.waterGain.gain, game ? (up ? 0.05 + 0.02 * Math.sin(t * 0.8) : 0.07) : 0);
    set(bed.cut.frequency, up ? 900 : 220);
    set(bed.engine.gain, v > 0.1 ? 0.05 + v * 0.012 : 0);
    set(bed.a.frequency, 34 + v * 5); set(bed.b.frequency, 51 + v * 7.5); set(bed.beat.frequency, 1.5 + v * 1.1);
  }
  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'an' : 'aus'); } catch { /* kein Speicher */ }
    if (on) { wake(); setTimeout(() => play('lock'), 60); } else ctx?.suspend().catch(() => {});
  }
  root.SOUND = { play, news, follow, toggle, names: Object.keys(SOUNDS), NEWS, get on() { return on; }, get context() { return ctx; } };
})(globalThis);
