'use strict';

const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const WebSocket = require('ws');
const { createServer } = require('../src/server');

const hostKey = randomBytes(32).toString('hex');
const catalog = { revision: 'test-build', trackIds: ['track-demo'], pilotIds: ['pilot-demo', 'pilot-two'] };
const config = { trackId: 'track-demo', physics: 'classic', difficulty: 'normal', laps: 3, items: true };
const admission = { build: catalog.revision, pilotId: 'pilot-demo' };

function waitFor(socket, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('message', receive);
      reject(new Error('Evento esperado não chegou.'));
    }, 1500);
    function receive(raw) {
      const message = JSON.parse(raw);
      if (!predicate(message)) return;
      clearTimeout(timeout);
      socket.off('message', receive);
      resolve(message);
    }
    socket.on('message', receive);
  });
}

async function fixture(t, options = {}) {
  const server = createServer({ hostKey, catalog, ...options });
  server.http.listen(0, '127.0.0.1');
  await once(server.http, 'listening');
  const address = `127.0.0.1:${server.http.address().port}`;
  t.after(() => server.close());

  async function client() {
    const socket = new WebSocket(`ws://${address}/ws`);
    await once(socket, 'open');
    let messageId = 0;
    return {
      socket,
      request(type, payload) {
        const id = `msg-${++messageId}`;
        return new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            socket.off('message', receive);
            reject(new Error(`Sem resposta para ${type}`));
          }, 1500);
          function receive(data) {
            const message = JSON.parse(data);
            if (message.id !== id) return;
            clearTimeout(timeout);
            socket.off('message', receive);
            resolve(message);
          }
          socket.on('message', receive);
          socket.send(JSON.stringify({ v: 1, type, id, ...payload }));
        });
      }
    };
  }

  return { address, client, sweep: server.sweep };
}

test('saúde pública e rota HTTP desconhecida', async t => {
  const { address } = await fixture(t);
  const response = await fetch(`http://${address}/healthz`);
  assert.deepEqual(await response.json(), { status: 'ok', protocol: 1 });
  assert.equal((await fetch(`http://${address}/`)).status, 404);
});

test('anfitrião cria sala, convidado entra e pronto chega às duas conexões', async t => {
  const { client } = await fixture(t);
  const host = await client();
  const guest = await client();
  const room = await host.request('room.create', { ...admission, hostKey, config });
  assert.equal(room.type, 'session');
  assert.equal(room.room.hostId, room.participantId);
  assert.equal(room.room.visibility, 'private');
  assert.match(room.room.roomId, /^[a-f0-9]{32}$/);
  assert.deepEqual(room.room, {
    v: 1, type: 'room', roomId: room.room.roomId, revision: 1,
    mode: 'online', visibility: 'private', phase: 'lobby',
    hostId: room.participantId, config,
    participants: [{ id: room.participantId, kind: 'human', pilotId: admission.pilotId, slot: 0 }]
  });
  const join = await guest.request('room.join', { ...admission, invite: room.invite });
  assert.equal(join.room.participants.length, 2);
  assert.equal(join.room.participants[1].pilotId, join.room.participants[0].pilotId);
  assert.notEqual(join.participantId, room.participantId);
  assert.equal(join.invite, undefined);
  const broadcast = waitFor(host.socket, data =>
    data.type === 'lobby.status' && data.members.some(member => member.ready)
  );
  assert.equal((await guest.request('lobby.ready', { ready: true })).type, 'ok');
  const status = await broadcast;
  assert.equal(status.members.find(member => member.participantId === join.participantId).ready, true);
  assert.doesNotMatch(JSON.stringify(status), /invite|token|hostKey/);
  assert.equal((await guest.request('room.close')).code, 'host_required');
  assert.equal((await guest.request('result', { standings: [] })).code, 'unsupported_type');
  assert.equal((await host.request('room.close')).type, 'ok');
});

test('sala recusa criação sem autorização, revisão, piloto e pista incompatíveis', async t => {
  const { client } = await fixture(t);
  const host = await client();
  assert.equal((await host.request('room.create', { ...admission, hostKey: 'wrong', config })).code, 'unauthorized');
  assert.equal((await host.request('room.create', { ...admission, v: 2, hostKey, config })).code, 'invalid_message');
  assert.equal((await host.request('room.create', { ...admission, build: 'other', hostKey, config })).code, 'build_mismatch');
  assert.equal((await host.request('room.create', { ...admission, pilotId: 'other', hostKey, config })).code, 'invalid_pilot');
  assert.equal((await host.request('room.create', { ...admission, hostKey, config: { ...config, trackId: 'grand-final' } })).code, 'invalid_room');
});

test('oito vagas, convite revogável, saída libera vaga e não promove convidados', async t => {
  const { client } = await fixture(t);
  const host = await client();
  const created = await host.request('room.create', { ...admission, hostKey, config });
  const guests = await Promise.all(Array.from({ length: 8 }, client));
  const attempts = await Promise.all(guests.map(guest => guest.request('room.join', { ...admission, invite: created.invite })));
  assert.equal(attempts.filter(message => message.type === 'session').length, 7);
  assert.equal(attempts.filter(message => message.code === 'room_full').length, 1);
  const member = attempts.findIndex(message => message.type === 'session');
  const spare = attempts.findIndex(message => message.code === 'room_full');
  assert.equal((await guests[member].request('room.leave')).type, 'ok');
  const rotated = await host.request('room.invite');
  assert.notEqual(rotated.invite, created.invite);
  assert.equal((await guests[spare].request('room.join', { ...admission, invite: created.invite })).code, 'invite_unavailable');
  const entered = await guests[spare].request('room.join', { ...admission, invite: rotated.invite });
  assert.equal(entered.room.participants.length, 8);
  assert.equal(entered.room.hostId, created.participantId);
});

test('configuração v1 rejeita dados extras e inválidos sem ocupar a vaga de anfitrião', async t => {
  const { client } = await fixture(t, { maxRooms: 1 });
  const host = await client();
  for (const badConfig of [
    null,
    [config],
    { ...config, extra: true },
    { ...config, physics: 'other' },
    { ...config, difficulty: 'other' },
    { ...config, laps: 0 },
    { ...config, laps: 100 },
    { ...config, laps: 1.5 },
    { ...config, items: 1 },
    { ...config, trackId: 'unknown' }
  ]) {
    const rejected = await host.request('room.create', { ...admission, hostKey, config: badConfig });
    assert.equal(rejected.code, 'invalid_room');
  }
  const accepted = await host.request('room.create', { ...admission, hostKey, config });
  assert.equal(accepted.type, 'session');
});

test('reconexão preserva vaga e troca a credencial. A perda do anfitrião encerra a sala', async t => {
  let now = 1000;
  const { client, sweep } = await fixture(t, { now: () => now, reserveMs: 100 });
  const host = await client();
  const guest = await client();
  const created = await host.request('room.create', { ...admission, hostKey, config });
  const joined = await guest.request('room.join', { ...admission, invite: created.invite });
  const replacement = await client();
  const details = { build: admission.build, roomId: created.room.roomId, token: joined.token };
  assert.equal((await replacement.request('room.resume', details)).code, 'resume_unavailable');
  guest.socket.close();
  await once(guest.socket, 'close');
  const resumed = await replacement.request('room.resume', details);
  assert.equal(resumed.participantId, joined.participantId);
  assert.notEqual(resumed.token, joined.token);
  const probe = await client();
  assert.equal((await probe.request('room.resume', details)).code, 'resume_unavailable');
  const disconnected = waitFor(replacement.socket, data => data.type === 'lobby.status'
    && data.members.some(member => member.participantId === created.participantId && !member.connected));
  host.socket.close();
  await disconnected;
  now += 100;
  sweep();
  assert.equal((await probe.request('room.join', { ...admission, invite: created.invite })).code, 'invite_unavailable');
  assert.equal((await replacement.request('lobby.ready', { ready: true })).code, 'not_joined');
});

test('convite e sala expiram e o limite de salas é liberado', async t => {
  let now = 1000;
  const { client } = await fixture(t, { now: () => now, inviteMs: 50, roomMs: 100, maxRooms: 1 });
  const host = await client();
  const guest = await client();
  const create = { ...admission, hostKey, config };
  const room = await host.request('room.create', create);
  assert.equal((await guest.request('room.create', create)).code, 'capacity');
  now += 50;
  assert.equal((await guest.request('room.join', { ...admission, invite: room.invite })).code, 'invite_unavailable');
  now += 50;
  assert.equal((await guest.request('room.create', create)).type, 'session');
});
