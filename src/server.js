'use strict';

const { createServer: createHttpServer } = require('node:http');
const { WebSocket, WebSocketServer } = require('ws');
const { VERSION, createLobby, LobbyError } = require('./lobby');

const MAX_PAYLOAD = 16_384;
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(id);

function send(socket, message) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount >= MAX_PAYLOAD * 4) {
    socket.terminate();
    return;
  }
  socket.send(JSON.stringify({ v: VERSION, ...message }));
}

function createServer({ maxSockets = 64, ...options }) {
  let closing = false;
  const http = createHttpServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/healthz') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(closing ? 503 : 200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }).end(JSON.stringify({ status: closing ? 'closing' : 'ok', protocol: VERSION }));
  });

  http.headersTimeout = 10_000;
  http.requestTimeout = 15_000;
  const websocket = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });
  const lobby = createLobby({ ...options, send, isOpen: socket => socket.readyState === WebSocket.OPEN });

  http.on('upgrade', (request, socket, head) => {
    if (request.url !== '/ws') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    if (closing || websocket.clients.size >= maxSockets) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }
    websocket.handleUpgrade(request, socket, head, client => websocket.emit('connection', client));
  });

  const live = new WeakSet();
  websocket.on('connection', socket => {
    let limitWindow = 0;
    let count = 0;
    live.add(socket);
    socket.on('pong', () => live.add(socket));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => lobby.disconnect(socket));
    socket.on('message', (buffer, binary) => {
      const time = Date.now();
      if (time >= limitWindow) {
        limitWindow = time + 10_000;
        count = 0;
      }
      if (++count > 30) {
        socket.close(1008, 'rate_limit');
        return;
      }
      if (binary) {
        socket.close(1003, 'use_json_text');
        return;
      }
      let message;
      try {
        message = JSON.parse(buffer.toString());
      } catch {
        send(socket, { type: 'error', code: 'invalid_message' });
        return;
      }
      const id = validId(message?.id) ? message.id : undefined;
      if (message?.v !== VERSION || typeof message.type !== 'string' || !id) {
        send(socket, { type: 'error', id, code: 'invalid_message' });
        return;
      }
      try {
        send(socket, { ...lobby.dispatch(socket, message), id });
      } catch (error) {
        const code = error instanceof LobbyError ? error.message : 'internal_error';
        if (code === 'internal_error') console.error('Falha interna no processamento do lobby.');
        send(socket, { type: 'error', id, code });
      }
    });
  });

  const cleanup = setInterval(lobby.sweep, 1000).unref();
  const heartbeat = setInterval(() => {
    for (const socket of websocket.clients) {
      if (socket.readyState !== WebSocket.OPEN || !live.delete(socket)) {
        socket.terminate();
      } else {
        socket.ping();
      }
    }
  }, 30_000).unref();

  function close() {
    closing = true;
    clearInterval(cleanup);
    clearInterval(heartbeat);
    for (const socket of websocket.clients) socket.terminate();
    return Promise.all([
      new Promise(resolve => websocket.close(resolve)),
      new Promise(resolve => http.close(resolve))
    ]);
  }

  return { http, close, sweep: lobby.sweep };
}

module.exports = { createServer };
