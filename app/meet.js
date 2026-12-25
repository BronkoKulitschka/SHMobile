// Treffpunkt für den Raumcode: bringt Einladung und Antwort zweier Handys zusammen.
// Danach spielt der Treffpunkt keine Rolle mehr, die Handys reden direkt miteinander.
// Genutzt wird der öffentliche, kostenlose Vermittler von PeerJS (peerjs.com). Er sieht Raumcode und Netzadressen, aber nichts vom Spiel.
(function (root) {
  const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ', LENGTH = 4; // ohne leicht verwechselbare Zeichen
  const PREFIX = 'nebelsund-', BEAT = 5000, RETRY = 4000, PATIENCE = 12000;
  const pickLetters = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => LETTERS[v % LETTERS.length]).join('');
  const clean = (text) => [...String(text).toUpperCase()].filter((c) => LETTERS.includes(c)).join('').slice(0, LENGTH);

  // Der Dienst reicht nur echte Verbindungsangebote im Format von PeerJS weiter und trennt sonst die Leitung.
  // offer und answer sind { sdp, v }: Verbindungsbeschreibung und Fassung des Spiels.
  const wrap = (type, { sdp, v }, connectionId) => ({ sdp: { type, sdp }, type: 'data', connectionId, label: 'nebelsund', reliable: true, serialization: 'json', metadata: { v } });
  const unwrap = (p) => (typeof p?.sdp?.sdp === 'string' ? { sdp: p.sdp.sdp, v: p.metadata?.v } : null);

  // Meldet sich unter einem Namen beim Vermittler an. on: { message(m), closed() }
  function connect(id, token, on) {
    const ws = new WebSocket(`${MEET.server}?key=peerjs&id=${id}&token=${token}&version=1.5.5`);
    let done = false;
    const send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
    const beat = setInterval(() => send({ type: 'HEARTBEAT' }), BEAT);
    const close = () => { if (done) return false; done = true; clearInterval(beat); clearTimeout(slow); ws.close(); return true; };
    const slow = setTimeout(() => { if (close()) on.closed(); }, PATIENCE);
    ws.onclose = ws.onerror = () => { if (close()) on.closed(); };
    ws.onmessage = (e) => {
      if (done) return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m?.type === 'OPEN') clearTimeout(slow);
      if (m) on.message(m);
    };
    return { send, close };
  }

  // Hält einen Raum offen und meldet sich nach Aussetzern von selbst wieder an.
  // events: onopen(code), onfail(), onguest(einladung, antworten)
  function host(events) {
    let code = pickLetters(LENGTH), line = null, timer = 0, ended = false;
    const token = pickLetters(12);
    const start = () => {
      if (ended) return;
      line = connect(PREFIX + code, token, {
        message(m) {
          if (m.type === 'OPEN') events.onopen(code);
          if (m.type === 'ID-TAKEN') { line.close(); code = pickLetters(LENGTH); start(); }
          if (m.type === 'ERROR') { line.close(); again(); }
          const offer = m.type === 'OFFER' && m.src ? unwrap(m.payload) : null, via = line;
          if (offer) events.onguest(offer, (answer) => via.send({ type: 'ANSWER', dst: m.src, payload: wrap('answer', answer, m.payload.connectionId) }));
        },
        closed: again,
      });
    };
    const again = () => { if (ended) return; events.onfail(); clearTimeout(timer); timer = setTimeout(start, RETRY); };
    start();
    return { close() { ended = true; clearTimeout(timer); line?.close(); } };
  }

  // Liefert die Antwort des Gastgebers. Fehler: 'offline' ohne Vermittler, 'missing' ohne Raum
  function join(code, offer) {
    return new Promise((done, failed) => {
      const room = PREFIX + code;
      let timer = 0;
      const end = (act, value) => { clearTimeout(timer); line.close(); act(value); };
      const line = connect(PREFIX + 'gast-' + pickLetters(12), pickLetters(12), {
        message(m) {
          if (m.type === 'OPEN') { line.send({ type: 'OFFER', dst: room, payload: wrap('offer', offer, 'dc_' + pickLetters(10)) }); timer = setTimeout(() => end(failed, new Error('missing')), PATIENCE); }
          if (m.type === 'ANSWER' && m.src === room && unwrap(m.payload)) end(done, unwrap(m.payload));
          if (m.type === 'EXPIRE' || m.type === 'LEAVE') end(failed, new Error('missing'));
          if (m.type === 'ERROR' || m.type === 'ID-TAKEN') end(failed, new Error('offline'));
        },
        closed() { clearTimeout(timer); failed(new Error('offline')); },
      });
    });
  }
  const MEET = { LENGTH, server: 'wss://0.peerjs.com/peerjs', clean, host, join };
  root.MEET = MEET;
  if (typeof module !== 'undefined') module.exports = MEET;
})(globalThis);
