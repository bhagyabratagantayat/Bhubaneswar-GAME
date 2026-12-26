import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import WebSocket, { WebSocketServer } from 'ws';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';

// Node 26 ESM compatibility for ws@8 used by @colyseus/ws-transport
if (!WebSocket.Server) {
  WebSocket.Server = WebSocketServer;
}
import { ChaseRoom, activeRoomCodes, sanitizeNickname, generateUniqueRoomCode } from './rooms/ChaseRoom.js';
import { initMysqlPool } from './persistence/mysql.js';
import { GAME_CONFIG } from '../../src/game/config/game-config.js';

const PORT = Number(process.env.PORT || 2567);
const HOST = process.env.HOST || '0.0.0.0';

initMysqlPool();

const app = express();
app.use(cors());
app.use(express.json({ limit: '16kb' }));

// IP rate limiter for bad room code lookups (5 per minute)
const badLookupByIp = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const list = (badLookupByIp.get(ip) || []).filter((t) => now - t < 60_000);
  badLookupByIp.set(ip, list);
  return list.length >= GAME_CONFIG.BAD_ROOM_RATE_LIMIT_PER_MIN;
}
function recordBadLookup(ip) {
  const now = Date.now();
  const list = (badLookupByIp.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now);
  badLookupByIp.set(ip, list);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chor-dhara-v3', rooms: activeRoomCodes.size });
});

app.post('/api/rooms/create', async (req, res) => {
  try {
    const nickname = sanitizeNickname(req.body?.nickname);
    const capacity = Number(req.body?.capacity) || GAME_CONFIG.MAX_PLAYERS;
    const isPrivate = req.body?.isPrivate !== undefined ? Boolean(req.body.isPrivate) : true;
    const roomCode = generateUniqueRoomCode();
    const seat = await matchMaker.create('chase', { nickname, capacity, isPrivate, roomCode });
    res.json({
      roomId: seat.room.roomId,
      roomCode,
      capacity,
      seatReservation: seat,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to create room' });
  }
});

app.post('/api/rooms/join', async (req, res) => {
  const ip = req.ip || '127.0.0.1';
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many invalid room attempts. Wait 1 minute.' });
  }

  const code = String(req.body?.roomCode || '').trim().toUpperCase();
  if (code.length !== GAME_CONFIG.ROOM_CODE_LENGTH) {
    recordBadLookup(ip);
    return res.status(400).json({ error: 'Invalid room code format' });
  }

  const roomId = activeRoomCodes.get(code);
  if (!roomId) {
    recordBadLookup(ip);
    return res.status(404).json({ error: 'Room not found' });
  }

  const room = matchMaker.getLocalRoomById(roomId);
  if (!room) {
    activeRoomCodes.delete(code);
    recordBadLookup(ip);
    return res.status(404).json({ error: 'Room expired' });
  }

  if (room.state.status !== 'waiting') {
    return res.status(400).json({ error: 'Match already started' });
  }
  if (room.state.players.size >= room.state.capacity) {
    return res.status(400).json({ error: 'Room is full' });
  }

  try {
    const nickname = sanitizeNickname(req.body?.nickname);
    const seat = await matchMaker.joinById(roomId, { nickname });
    res.json({
      roomId,
      roomCode: code,
      capacity: room.state.capacity,
      seatReservation: seat,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Unable to join room' });
  }
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define('chase', ChaseRoom);

httpServer.listen(PORT, HOST, () => {
  console.log(`[CHOR DHARA V3 Server] Listening on http://${HOST}:${PORT}`);
});
