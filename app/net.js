// Direkte Verbindung zwischen Handys im selben WLAN, ohne Server.
// Beide Seiten tauschen ihre Verbindungsdaten über zwei QR-Codes aus: Einladung hin, Antwort zurück.
(function (root) {
  const PROTOCOL = 10; // erhöhen, sobald sich Nachrichten oder QR-Inhalt ändern
  const MAX_ADDRESSES = 5;

  // --- Verbindungsdaten: nur das Nötige aus dem SDP, damit der QR-Code grob und gut lesbar bleibt ---
  const toText = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const hex = (b) => b.toString(16).padStart(2, '0');

  function v6Bytes(ip) {
    const [head, tail] = ip.split('::');
    const part = (s) => (s ? s.split(':').map((x) => parseInt(x, 16)) : []);
    const a = part(head), b = part(tail);
    const words = tail === undefined ? a : [...a, ...Array(8 - a.length - b.length).fill(0), ...b];
    return words.length === 8 && words.every((w) => w >= 0 && w < 65536) ? words.flatMap((w) => [w >> 8, w & 255]) : null;
  }
  // Adresse als [Art, Bytes]: 4 = IPv4, 6 = IPv6, 1 = verschleierter Name (<uuid>.local)
  function packAddress(ip) {
    if (/^\d+(\.\d+){3}$/.test(ip)) return [4, ip.split('.').map(Number)];
    if (/^[0-9a-f-]{36}\.local$/i.test(ip)) return [1, ip.slice(0, 36).replace(/-/g, '').match(/../g).map((x) => parseInt(x, 16))];
    if (/^[0-9a-f:]+$/i.test(ip)) { const b = v6Bytes(ip); return b && [6, b]; }
    return null;
  }
  function unpackAddress(kind, b) {
    if (kind === 4) return b.join('.');
    const h = [...b].map(hex).join('');
    return kind === 6 ? h.match(/.{4}/g).join(':') : h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5.local');
  }

  function encode(type, id, sdp) {
    const ascii = (key) => { const s = sdp.match(new RegExp(`^a=${key}:(\\S+)`, 'm'))[1]; return [s.length, ...[...s].map((c) => c.charCodeAt(0))]; };
    const print = sdp.match(/^a=fingerprint:sha-256 (\S+)/mi)[1].split(':').map((x) => parseInt(x, 16));
    const seen = new Set(), list = [];
    for (const [, ip, port] of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gmi)) {
      const a = packAddress(ip);
      if (!a || seen.has(ip + port)) continue;
      seen.add(ip + port); list.push([a[0], ...a[1], port >> 8, port & 255]);
    }
    if (!list.length) throw new Error('no-address');
    list.sort((a, b) => Number(a[0] === 6) - Number(b[0] === 6));
    return toText([PROTOCOL, type === 'offer' ? 0 : 1, id >> 8, id & 255, ...ascii('ice-ufrag'), ...ascii('ice-pwd'), ...print, ...list.slice(0, MAX_ADDRESSES).flat()]);
  }

  // Gibt { type, id, sdp } zurück. Fehler: 'version' bei anderer Spielfassung, 'code' bei fremdem QR-Code.
  function decode(text) {
    let b;
    try { b = toBytes(text); } catch { throw new Error('code'); }
    if (b.length > 3 && b[0] !== PROTOCOL) throw new Error('version');
    let i = 4;
    const take = (n) => { if (!(n > 0) || i + n > b.length) throw new Error('code'); i += n; return b.subarray(i - n, i); };
    const ascii = () => { const s = String.fromCharCode(...take(take(1)[0])); if (!/^[\w+/-]+$/.test(s)) throw new Error('code'); return s; };
    const type = b[1] === 0 ? 'offer' : 'answer', id = b[2] << 8 | b[3];
    const ufrag = ascii(), pwd = ascii(), print = [...take(32)].map(hex).join(':').toUpperCase();
    const lines = [];
    while (i < b.length) {
      const kind = take(1)[0];
      if (![1, 4, 6].includes(kind)) throw new Error('code');
      const ip = unpackAddress(kind, take(kind === 4 ? 4 : 16)), port = take(2);
      lines.push(`a=candidate:${lines.length + 1} 1 udp ${2113937151 - lines.length * 256} ${ip} ${port[0] << 8 | port[1]} typ host`);
    }
    if (!lines.length) throw new Error('code');
    const sdp = ['v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`,
      `a=fingerprint:sha-256 ${print}`, `a=setup:${type === 'offer' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
      ...lines, ''].join('\r\n');
    return { type, id, sdp };
  }

  // --- Leitung ---
  // Ereignisse: onopen(), onmessage(daten), onclose()
  function createLink() {
    const pc = new RTCPeerConnection();
    const sure = pc.createDataChannel('sure', { negotiated: true, id: 0 }); // Befehle und Ereignisse
    const fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); // laufender Spielstand
    let closed = false, nudge = 0;
    const link = {
      onopen() {}, onmessage() {}, onclose() {},
      lastHeard: 0,
      get open() { return !closed && sure.readyState === 'open'; },
      send(data) { if (link.open) sure.send(JSON.stringify(data)); },
      // Veraltete Stände lieber auslassen als aufstauen
      sendFast(data) { if (!closed && fast.readyState === 'open' && fast.bufferedAmount < 16000) fast.send(JSON.stringify(data)); },
      close() {
        if (closed) return;
        closed = true; clearInterval(nudge); pc.close(); link.onclose();
      },
      async invite(id) {
        await pc.setLocalDescription(await pc.createOffer());
        await gathered();
        return encode('offer', id, pc.localDescription.sdp);
      },
      async accept(offer) {
        await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered();
        // Bis die Antwort gescannt ist, können Minuten vergehen. So lange weiter anklopfen, denn der Browser gibt sonst auf.
        const targets = offer.sdp.match(/candidate:.*/g);
        nudge = setInterval(() => {
          for (const candidate of targets) pc.addIceCandidate({ candidate, sdpMid: '0', sdpMLineIndex: 0 }).catch(() => {});
        }, 4000);
        return encode('answer', offer.id, pc.localDescription.sdp);
      },
      complete(answer) { return pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp }); },
      pc,
    };
    const gathered = () => new Promise((done) => {
      if (pc.iceGatheringState === 'complete') return done();
      const timer = setTimeout(done, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); done(); } });
    });
    const receive = (e) => {
      link.lastHeard = performance.now();
      let data;
      try { data = JSON.parse(e.data); } catch { return; }
      if (data && typeof data === 'object') link.onmessage(data);
    };
    sure.onmessage = receive; fast.onmessage = receive;
    sure.onopen = () => { clearInterval(nudge); link.lastHeard = performance.now(); link.onopen(); };
    sure.onclose = () => link.close();
    return link;
  }

  root.NET = { PROTOCOL, encode, decode, createLink };
  if (typeof module !== 'undefined') module.exports = root.NET;
})(globalThis);
