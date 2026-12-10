'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const WebSocket = require('ws');
const { loadConfig } = require('../src/config');

async function open(url) {
  const socket = new WebSocket(url, { handshakeTimeout: 5000 });
  try {
    await once(socket, 'open');
  } catch {
    socket.terminate();
    throw new Error('O endpoint WSS recusou a conexão.');
  }
  socket.on('error', () => socket.terminate());
  return socket;
}

async function command(socket, type, data = {}) {
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('message', receive);
      reject(new Error(`Tempo limite em ${type}.`));
    }, 5000);
    function receive(buffer) {
      const message = JSON.parse(buffer);
      if (message.id !== id) return;
      clearTimeout(timer);
      socket.off('message', receive);
      if (message.type === 'error') {
        reject(new Error(`Falha em ${type} (${message.code}).`));
      } else {
        resolve(message);
      }
    }
    socket.on('message', receive);
    socket.send(JSON.stringify({ v: 1, id, type, ...data }));
  });
}

async function main() {
  const origin = new URL(process.argv[2]);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash
    || origin.username || origin.password) {
    throw new Error('Uso: node scripts/testar-vps.js https://DOMINIO');
  }
  const { catalog, hostKey } = loadConfig(process.env);
  const result = await fetch(new URL('/healthz', origin), { signal: AbortSignal.timeout(5000), redirect: 'error' });
  assert.ok(result.ok, `A verificação HTTPS retornou ${result.status}.`);
  assert.deepEqual(await result.json(), { status: 'ok', protocol: 1 });
  const outside = await fetch(origin, { signal: AbortSignal.timeout(5000), redirect: 'error' });
  assert.equal(outside.status, 404);
  await outside.body?.cancel();
  const url = new URL('/ws', origin);
  url.protocol = 'wss:';
  const clients = [];
  try {
    const host = await open(url);
    clients.push(host);
    const guest = await open(url);
    clients.push(guest);
    const shared = { build: catalog.revision, pilotId: catalog.pilotIds[0] };
    const room = await command(host, 'room.create', {
      ...shared, hostKey,
      config: { trackId: catalog.trackIds[0], physics: 'classic', difficulty: 'normal', laps: 3, items: true }
    });
    const entered = await command(guest, 'room.join', { ...shared, invite: room.invite });
    assert.equal(entered.room.v, 1);
    assert.equal(entered.room.type, 'room');
    assert.equal(entered.room.roomId, room.room.roomId);
    assert.equal(entered.room.visibility, 'private');
    assert.deepEqual(entered.room.participants.map(participant => participant.id), [
      room.participantId, entered.participantId
    ]);
    assert.equal((await command(guest, 'lobby.ready', { ready: true })).type, 'ok');
    assert.equal((await command(host, 'room.close')).type, 'ok');
    console.log('HTTPS, WSS, convite, sala v1, dois participantes, pronto e encerramento aprovados.');
  } finally {
    for (const socket of clients) socket.terminate();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
