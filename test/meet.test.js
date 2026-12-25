const test = require('node:test');
const assert = require('node:assert');
const MEET = require('../app/meet.js');

// Nachgebauter Vermittler mit den Regeln des PeerJS-Servers
function broker() {
  const clients = new Map();
  let blocked = false, first = true;
  globalThis.WebSocket = class {
    constructor(url) {
      const q = new URL(url).searchParams; this.id = q.get('id'); this.readyState = 0;
      setTimeout(() => {
        if (blocked) return this.onerror();
        this.readyState = 1;
        if (first && !this.id.includes('gast')) { first = false; return this.get({ type: 'ID-TAKEN' }); }
        clients.set(this.id, this); this.get({ type: 'OPEN' });
      });
    }
    get(m) { this.onmessage({ data: JSON.stringify(m) }); }
    send(text) {
      const m = { ...JSON.parse(text), src: this.id };
      if (m.type === 'HEARTBEAT') return;
      // Wie der öffentliche Dienst: Nur vollständige Verbindungsangebote kommen durch
      if (!m.payload?.sdp?.sdp || m.payload.type !== 'data' || !m.payload.connectionId) { this.close(); return this.onclose(); }
      setTimeout(() => { const to = clients.get(m.dst); to ? to.get(m) : this.get({ type: 'EXPIRE', src: m.dst }); });
    }
    close() { this.readyState = 3; if (clients.get(this.id) === this) clients.delete(this.id); }
  };
  return { block() { blocked = true; } };
}

test('Raumcode: belegter Code wird ersetzt, Einladung und Antwort kommen an', async () => {
  broker();
  let room;
  const code = await new Promise((done) => { room = MEET.host({ onopen: done, onfail() {}, onguest: (offer, reply) => reply({ sdp: offer.sdp + '!', v: offer.v }) }); });
  assert.equal(code.length, MEET.LENGTH);
  assert.deepEqual(await MEET.join(code, { sdp: 'hallo', v: 3 }), { sdp: 'hallo!', v: 3 });
  room.close();
  await assert.rejects(MEET.join(code, { sdp: 'hallo', v: 3 }), /missing/);
});

test('Raumcode: ohne Vermittler gibt es eine klare Meldung', async () => {
  broker().block();
  await assert.rejects(MEET.join('ABCD', { sdp: 'x', v: 3 }), /offline/);
  let room;
  await new Promise((done) => { room = MEET.host({ onopen() {}, onfail: done, onguest() {} }); });
  room.close();
});

test('Raumcode: Eingaben werden bereinigt', () => {
  assert.equal(MEET.clean(' k r-m1t '), 'KRMT');
  assert.equal(MEET.clean('abcdefg'), 'ABCD');
});
