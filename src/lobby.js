'use strict';

const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { createRoomConfigValidator } = require('./config');

const VERSION = 1;
const MAX_PLAYERS = 8;
const digest = value => createHash('sha256').update(value).digest();
const matches = (value, expected) => typeof value === 'string' && timingSafeEqual(digest(value), expected);
const token = () => randomBytes(32).toString('base64url');
const identifier = () => randomBytes(16).toString('hex');

class LobbyError extends Error {}

function requireValue(condition, code) {
  if (!condition) throw new LobbyError(code);
}

function createLobby({
  catalog, hostKey, send, isOpen, now = Date.now, maxRooms = 8,
  reserveMs = 60_000, inviteMs = 600_000, roomMs = 1_800_000
}) {
  const validRoomConfig = createRoomConfigValidator(catalog.trackIds);
  const pilots = new Set(catalog.pilotIds);
  const password = digest(hostKey);
  const rooms = new Map();
  const sessions = new Map();

  function roomData(room) {
    return {
      v: VERSION, type: 'room', roomId: room.id, revision: room.revision,
      mode: 'online', visibility: 'private', phase: 'lobby', hostId: room.hostId,
      config: room.config, participants: [...room.members].sort((a, b) => a.slot - b.slot)
        .map(({ id, pilotId, slot }) => ({ id, kind: 'human', pilotId, slot }))
    };
  }

  function changed(room) {
    room.revision++;
    const data = roomData(room);
    const status = {
      type: 'lobby.status', roomId: room.id, revision: room.revision,
      members: room.members.map(member => ({
        participantId: member.id, connected: Boolean(member.socket), ready: member.ready
      }))
    };
    for (const { socket } of room.members) {
      if (!socket) continue;
      send(socket, data);
      send(socket, status);
    }
  }

  function issueInvite(room) {
    room.invite = randomBytes(6).toString('hex').toUpperCase();
    room.inviteExpires = Math.min(now() + inviteMs, room.expires);
    return { invite: room.invite, inviteExpiresAt: room.inviteExpires };
  }

  function addMember(room, pilotId) {
    const occupied = new Set(room.members.map(member => member.slot));
    const slot = Array.from({ length: MAX_PLAYERS }, (_, index) => index).find(index => !occupied.has(index));
    requireValue(slot !== undefined, 'room_full');
    const member = { id: identifier(), pilotId, slot, ready: false };
    room.members.push(member);
    return member;
  }

  function attach(room, member, socket) {
    const reconnectToken = token();
    member.socket = socket;
    member.resumeUntil = 0;
    member.resumeDigest = digest(reconnectToken);
    sessions.set(socket, { room, member });
    changed(room);
    const result = { type: 'session', room: roomData(room), participantId: member.id, token: reconnectToken };
    if (member.id === room.hostId) {
      Object.assign(result, { invite: room.invite, inviteExpiresAt: room.inviteExpires });
    }
    return result;
  }

  function removeRoom(room, reason) {
    rooms.delete(room.id);
    for (const { socket } of room.members) {
      if (!socket) continue;
      sessions.delete(socket);
      send(socket, { type: 'room.closed', roomId: room.id, reason });
    }
  }

  function sweep() {
    const time = now();
    for (const room of rooms.values()) {
      if (time >= room.expires) {
        removeRoom(room, 'room_expired');
        continue;
      }
      const present = room.members.filter(member => member.socket || member.resumeUntil > time);
      if (!present.some(member => member.id === room.hostId)) {
        removeRoom(room, 'host_disconnected');
      } else if (present.length !== room.members.length) {
        room.members = present;
        changed(room);
      }
    }
  }

  function disconnect(socket) {
    const active = sessions.get(socket);
    if (!active) return;
    const { room, member } = active;
    sessions.delete(socket);
    member.socket = null;
    member.ready = false;
    member.resumeUntil = now() + reserveMs;
    changed(room);
  }

  const actions = {
    'room.create'(socket, message) {
      requireValue(matches(message.hostKey, password), 'unauthorized');
      requireValue(rooms.size < maxRooms, 'capacity');
      requireValue(validRoomConfig(message.config), 'invalid_room');
      const room = {
        id: identifier(), config: message.config, revision: 0, members: [], expires: now() + roomMs
      };
      const member = addMember(room, message.pilotId);
      room.hostId = member.id;
      issueInvite(room);
      rooms.set(room.id, room);
      return attach(room, member, socket);
    },
    'room.join'(socket, message) {
      const code = typeof message.invite === 'string' ? message.invite.trim().toUpperCase() : '';
      const room = [...rooms.values()].find(item => item.invite === code && item.inviteExpires > now());
      requireValue(room, 'invite_unavailable');
      return attach(room, addMember(room, message.pilotId), socket);
    },
    'room.resume'(socket, message) {
      const room = rooms.get(message.roomId);
      const member = room?.members.find(item =>
        (!item.socket || !isOpen(item.socket)) && matches(message.token, item.resumeDigest)
      );
      requireValue(member, 'resume_unavailable');
      if (member.socket) disconnect(member.socket);
      return attach(room, member, socket);
    },
    'room.invite'(_socket, _message, { room, member }) {
      requireValue(member.id === room.hostId, 'host_required');
      return { type: 'ok', ...issueInvite(room) };
    },
    'lobby.ready'(_socket, message, { room, member }) {
      requireValue(typeof message.ready === 'boolean', 'invalid_message');
      if (member.ready !== message.ready) {
        member.ready = message.ready;
        changed(room);
      }
      return { type: 'ok' };
    },
    'room.close'(_socket, _message, { room, member }) {
      requireValue(member.id === room.hostId, 'host_required');
      removeRoom(room, 'host_closed');
      return { type: 'ok' };
    },
    'room.leave'(socket, _message, { room, member }) {
      if (member.id === room.hostId) {
        removeRoom(room, 'host_closed');
      } else {
        sessions.delete(socket);
        room.members = room.members.filter(item => item !== member);
        changed(room);
      }
      return { type: 'ok' };
    }
  };

  const admissions = new Set(['room.create', 'room.join', 'room.resume']);

  function dispatch(socket, message) {
    sweep();
    const { type } = message;
    requireValue(Object.hasOwn(actions, type), 'unsupported_type');
    const active = sessions.get(socket);
    if (admissions.has(type)) {
      requireValue(!active, 'already_joined');
      requireValue(message.build === catalog.revision, 'build_mismatch');
      if (type !== 'room.resume') requireValue(pilots.has(message.pilotId), 'invalid_pilot');
    } else {
      requireValue(active, 'not_joined');
    }
    return actions[type](socket, message, active);
  }

  return { dispatch, disconnect, sweep };
}

module.exports = { VERSION, createLobby, LobbyError };
