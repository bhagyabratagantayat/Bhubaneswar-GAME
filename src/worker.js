import { CONFIG } from './core/config.js';
export { GameRoom } from './server/room-do.js';

// Per-isolate IP rate limiter for bad room codes (5 per minute).
const badRoomAttempts = new Map();

function getClientIp(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '127.0.0.1';
}

function isRateLimited(ip, now = Date.now()) {
  const windowMs = 60_000;
  const list = (badRoomAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
  badRoomAttempts.set(ip, list);
  return list.length >= CONFIG.BAD_ROOM_RATE_LIMIT_PER_MIN;
}

function recordBadAttempt(ip, now = Date.now()) {
  const windowMs = 60_000;
  const list = (badRoomAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
  list.push(now);
  badRoomAttempts.set(ip, list);
}

export function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.replace(/[<>&"'`\x00-\x1F\x7F]/g, '').trim().slice(0, CONFIG.MAX_NICKNAME_LENGTH);
  return cleaned || 'Player';
}

function isAllowedOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true; // Non-browser clients / same-origin navigation
  const url = new URL(request.url);
  if (origin === url.origin) return true;
  // Allow localhost / 127.0.0.1 in local dev
  try {
    const o = new URL(origin);
    if (
      (o.hostname === 'localhost' || o.hostname === '127.0.0.1') &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(CONFIG.ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < CONFIG.ROOM_CODE_LENGTH; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith('/api/') || path.startsWith('/ws/')) {
      if (!isAllowedOrigin(request)) {
        return Response.json({ error: 'Forbidden origin' }, { status: 403 });
      }
    }

    // Match history from D1 (M6)
    if (path === '/api/history' && request.method === 'GET') {
      if (!env.DB) {
        return Response.json({ matches: [] });
      }
      const { results } = await env.DB.prepare(
        `SELECT m.id, m.room_code, m.status, m.winner, m.cancel_reason, m.player_count, m.created_at, m.ended_at,
                (SELECT COUNT(*) FROM moves mv WHERE mv.match_id = m.id) AS move_count
         FROM matches m
         ORDER BY m.ended_at DESC
         LIMIT 20`
      ).all();
      return Response.json({ matches: results || [] });
    }

    // Create room
    if (path === '/api/rooms' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const nickname = sanitizeNickname(body.nickname);
      const rawCap = Number(body.capacity);
      const capacity =
        Number.isInteger(rawCap) && rawCap >= CONFIG.MIN_PLAYERS && rawCap <= CONFIG.MAX_PLAYERS
          ? rawCap
          : CONFIG.MAX_PLAYERS;
      const isPrivate = body.isPrivate !== undefined ? Boolean(body.isPrivate) : true;
      const roomCode = generateRoomCode();
      const id = env.ROOM.idFromName(roomCode);
      const stub = env.ROOM.get(id);
      return stub.fetch('https://room/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode, nickname, capacity, isPrivate }),
      });
    }

    // Join room
    const joinMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/join$/);
    if (joinMatch && request.method === 'POST') {
      const ip = getClientIp(request);
      if (isRateLimited(ip)) {
        return Response.json({ error: 'Too many invalid room attempts. Wait 1 minute.' }, { status: 429 });
      }
      const roomCode = joinMatch[1].toUpperCase();
      if (roomCode.length !== CONFIG.ROOM_CODE_LENGTH) {
        recordBadAttempt(ip);
        return Response.json({ error: 'Invalid room code' }, { status: 404 });
      }
      const body = await request.json().catch(() => ({}));
      const nickname = sanitizeNickname(body.nickname);
      const id = env.ROOM.idFromName(roomCode);
      const stub = env.ROOM.get(id);
      const res = await stub.fetch('https://room/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomCode, nickname }),
      });
      if (res.status === 404) {
        recordBadAttempt(ip);
      }
      return res;
    }

    // Private photo endpoint (M4)
    const photoMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/photo\/(\d+)$/);
    if (photoMatch && request.method === 'GET') {
      const roomCode = photoMatch[1].toUpperCase();
      const round = Number(photoMatch[2]);
      const token =
        url.searchParams.get('token') ||
        (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const photoId = url.searchParams.get('photoId') || '';

      if (!token) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const id = env.ROOM.idFromName(roomCode);
      const stub = env.ROOM.get(id);
      return stub.fetch(`https://room/photo?round=${round}&token=${encodeURIComponent(token)}&photoId=${encodeURIComponent(photoId)}`);
    }

    // WebSocket upgrade
    const wsMatch = path.match(/^\/ws\/([A-Za-z0-9]+)$/);
    if (wsMatch) {
      const roomCode = wsMatch[1].toUpperCase();
      const token = url.searchParams.get('token') || '';
      if (!token) {
        return new Response('Missing token', { status: 401 });
      }
      const id = env.ROOM.idFromName(roomCode);
      const stub = env.ROOM.get(id);
      return stub.fetch(request);
    }

    // Static assets fallback
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
