const test = require('node:test');
const assert = require('node:assert');
const NET = require('../app/net.js');

const print = Array.from({ length: 32 }, (_, i) => (i * 7 % 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
const sdp = ['v=0', 'a=ice-ufrag:aB+/', 'a=ice-pwd:abcdefghijklmnopqrstuv+/', `a=fingerprint:sha-256 ${print}`,
  'a=candidate:1 1 udp 2113937151 192.168.178.23 50123 typ host generation 0',
  'a=candidate:2 1 udp 2113937150 0f8fad5b-d9cb-469f-a165-70867728950e.local 50124 typ host',
  'a=candidate:3 1 udp 2113937149 fd00::1:2 50125 typ host',
  'a=candidate:4 1 tcp 1518280447 192.168.178.23 9 typ host tcptype active', ''].join('\r\n');

test('Verbindungsdaten überstehen den Weg durch den QR-Code', () => {
  const code = NET.encode('answer', 4711, sdp), back = NET.decode(code);
  assert.match(code, /^[\w-]+$/);
  assert.ok(code.length < 220);
  assert.equal(back.type, 'answer'); assert.equal(back.id, 4711);
  for (const s of ['a=ice-ufrag:aB+/', 'a=ice-pwd:abcdefghijklmnopqrstuv+/', print, '192.168.178.23 50123', '0f8fad5b-d9cb-469f-a165-70867728950e.local 50124', 'fd00:0000:0000:0000:0000:0000:0001:0002 50125', 'a=setup:active']) assert.ok(back.sdp.includes(s), s);
  assert.equal(back.sdp.match(/a=candidate/g).length, 3);
});

test('Fremde oder beschädigte Codes werden abgelehnt', () => {
  const code = NET.encode('offer', 1, sdp);
  assert.throws(() => NET.decode('%%%'), /code/);
  assert.throws(() => NET.decode(code.slice(0, 40)), /code/);
  assert.throws(() => NET.decode('_' + code.slice(1)), /version/);
  assert.throws(() => NET.encode('offer', 1, sdp.replace(/a=candidate.*\r\n/g, '')), /no-address/);
});
