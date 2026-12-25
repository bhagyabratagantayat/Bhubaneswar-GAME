import { DurableObject } from 'cloudflare:workers';
import { CONFIG } from '../core/config.js';
import { BHUBANESWAR_GRAPH } from '../core/bhubaneswar-graph.js';
import {
  createMatch,
  applyChorMove,
  applyPoliceMove,
  applyTurnTimeout,
  setPlayerConnection,
  cancelMatch,
  getViewForPlayer,
} from '../core/engine.js';
import { renderDemoSpotSvg } from './demo-photo.js';

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.room = null;
  }

  async loadRoom() {
    if (!this.room) {
      this.room = (await this.ctx.storage.get('room')) || null;
    }
    return this.room;
  }

  async saveRoom() {
    await this.ctx.storage.put('room', this.room);
  }

  async scheduleNextAlarm() {
    if (!this.room || !this.room.match || this.room.match.status !== 'active') {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const deadlines = [];
    if (this.room.match.deadlineAt) deadlines.push(this.room.match.deadlineAt);
    if (this.room.chorDisconnectDeadlineAt) deadlines.push(this.room.chorDisconnectDeadlineAt);
    if (deadlines.length > 0) {
      await this.ctx.storage.setAlarm(Math.min(...deadlines));
    }
  }

  syncPhotoTokens() {
    if (!this.room?.match) return;
    if (!this.room.photoTokens) this.room.photoTokens = {};
    for (const ph of this.room.match.photoHistory) {
      if (!this.room.photoTokens[ph.round]) {
        this.room.photoTokens[ph.round] = {
          photoId: crypto.randomUUID(),
          shownSpotId: ph.shownSpotId,
        };
      }
    }
  }

  buildClientPayload(playerId) {
    const room = this.room;
    if (!room.match) {
      return {
        type: 'lobby',
        roomCode: room.roomCode,
        capacity: room.capacity || CONFIG.MAX_PLAYERS,
        isPrivate: room.isPrivate !== undefined ? room.isPrivate : true,
        status: room.status,
        myPlayerId: playerId,
        players: room.players.map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          connected: p.connected,
        })),
      };
    }

    const view = getViewForPlayer(room.match, playerId);
    // Attach opaque random photoIds (never spotId!)
    view.photoRoundsAvailable = (view.photoRoundsAvailable || []).map((pr) => ({
      round: pr.round,
      photoId: room.photoTokens?.[pr.round]?.photoId || null,
    }));
    return {
      type: 'state',
      roomCode: room.roomCode,
      view,
    };
  }

  broadcastState() {
    if (!this.room) return;
    const sockets = this.ctx.getWebSockets();
    for (const ws of sockets) {
      const tags = this.ctx.getTags(ws);
      const playerId = tags[0];
      if (!playerId) continue;
      try {
        ws.send(JSON.stringify(this.buildClientPayload(playerId)));
      } catch {
        // Ignore closed socket
      }
    }
  }

  async persistMatchResultToD1() {
    if (!this.env.DB || !this.room?.match || this.room.d1Saved) return;
    const m = this.room.match;
    if (m.status !== 'completed' && m.status !== 'cancelled') return;

    for (let attempt = 1; attempt <= CONFIG.D1_WRITE_MAX_RETRIES; attempt++) {
      try {
        const stmts = [
          this.env.DB.prepare(
            `INSERT OR REPLACE INTO matches (id, room_code, status, winner, cancel_reason, player_count, created_at, ended_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            this.room.matchId,
            this.room.roomCode,
            m.status,
            m.winner,
            m.cancelReason,
            m.players.length,
            this.room.matchCreatedAt,
            Date.now()
          ),
        ];

        for (const p of m.players) {
          stmts.push(
            this.env.DB.prepare(
              `INSERT OR REPLACE INTO match_players (match_id, player_id, nickname, role, is_host)
               VALUES (?, ?, ?, ?, ?)`
            ).bind(this.room.matchId, p.id, p.name, p.role, p.isHost ? 1 : 0)
          );
        }

        for (const mv of m.moveLog) {
          stmts.push(
            this.env.DB.prepare(
              `INSERT INTO moves (match_id, round, side, player_id, piece_id, from_spot, to_spot, transport, move_type, is_fake_photo, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              this.room.matchId,
              mv.round,
              mv.side,
              mv.playerId,
              mv.pieceId,
              mv.from,
              mv.to,
              mv.transport,
              mv.moveType,
              mv.isFakePhoto ? 1 : 0,
              mv.timestamp
            )
          );
        }

        await this.env.DB.batch(stmts);
        this.room.d1Saved = true;
        await this.saveRoom();
        return;
      } catch (err) {
        if (attempt === CONFIG.D1_WRITE_MAX_RETRIES) {
          console.error('D1 write failed after retries:', err);
        }
      }
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    await this.loadRoom();

    if (url.pathname === '/init' && request.method === 'POST') {
      const { roomCode, nickname, capacity, isPrivate } = await request.json();
      const playerId = crypto.randomUUID();
      const token = randomToken();
      this.room = {
        roomCode,
        capacity: capacity || CONFIG.MAX_PLAYERS,
        isPrivate: isPrivate !== undefined ? Boolean(isPrivate) : true,
        status: 'waiting',
        matchId: null,
        matchCreatedAt: null,
        d1Saved: false,
        lastChorIndex: null,
        lastTimeoutKey: null,
        chorDisconnectDeadlineAt: null,
        photoTokens: {},
        players: [{ id: playerId, name: nickname, token, isHost: true, connected: false }],
        match: null,
      };
      await this.saveRoom();
      return Response.json({
        roomCode,
        playerId,
        token,
        capacity: this.room.capacity,
        isPrivate: this.room.isPrivate,
      });
    }

    if (url.pathname === '/join' && request.method === 'POST') {
      if (!this.room) {
        return Response.json({ error: 'Room not found' }, { status: 404 });
      }
      if (this.room.status !== 'waiting') {
        return Response.json({ error: 'Match already started' }, { status: 400 });
      }
      const maxCap = this.room.capacity || CONFIG.MAX_PLAYERS;
      if (this.room.players.length >= maxCap) {
        return Response.json({ error: 'Room is full' }, { status: 400 });
      }
      const { nickname } = await request.json();
      const playerId = crypto.randomUUID();
      const token = randomToken();
      this.room.players.push({ id: playerId, name: nickname, token, isHost: false, connected: false });
      await this.saveRoom();
      this.broadcastState();
      return Response.json({ roomCode: this.room.roomCode, playerId, token });
    }

    if (url.pathname === '/photo' && request.method === 'GET') {
      if (!this.room || !this.room.match) {
        return Response.json({ error: 'No active match' }, { status: 404 });
      }
      const token = url.searchParams.get('token') || '';
      const round = Number(url.searchParams.get('round'));
      const photoId = url.searchParams.get('photoId') || '';

      const player = this.room.players.find((p) => p.token === token);
      if (!player) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
      }
      const entry = this.room.photoTokens?.[round];
      if (!entry || entry.photoId !== photoId) {
        return Response.json({ error: 'Photo not available' }, { status: 403 });
      }
      const spot = BHUBANESWAR_GRAPH.spots.find((s) => s.id === entry.shownSpotId);
      if (!spot) {
        return Response.json({ error: 'Spot not found' }, { status: 404 });
      }

      const svg = renderDemoSpotSvg(spot, round);
      return new Response(svg, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'private, no-store',
        },
      });
    }

    // WebSocket upgrade
    if (request.headers.get('Upgrade') === 'websocket') {
      if (!this.room) {
        return new Response('Room not found', { status: 404 });
      }
      const token = url.searchParams.get('token') || '';
      const player = this.room.players.find((p) => p.token === token);
      if (!player) {
        return new Response('Unauthorized', { status: 401 });
      }

      // Enforce one socket per token
      for (const existing of this.ctx.getWebSockets(player.id)) {
        try {
          existing.close(1000, 'replaced_by_reconnect');
        } catch {
          // ignore
        }
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, [player.id]);

      player.connected = true;
      if (this.room.match) {
        this.room.match = setPlayerConnection(this.room.match, BHUBANESWAR_GRAPH, {
          playerId: player.id,
          connected: true,
        });
        if (player.id === this.room.match.chorPlayerId) {
          this.room.chorDisconnectDeadlineAt = null;
        }
      }

      await this.saveRoom();
      await this.scheduleNextAlarm();

      // Send initial state to reconnected client and broadcast to others
      server.send(JSON.stringify(this.buildClientPayload(player.id)));
      this.broadcastState();

      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws, message) {
    await this.loadRoom();
    if (!this.room) return;

    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (new TextEncoder().encode(raw).length > CONFIG.MAX_WS_MESSAGE_BYTES) {
      ws.close(1009, 'Message too large');
      return;
    }

    const playerId = this.ctx.getTags(ws)[0];
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
      return;
    }

    const now = Date.now();

    try {
      if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', now }));
        return;
      }

      if (data.type === 'room:leave' && this.room.status === 'waiting') {
        const idx = this.room.players.findIndex((p) => p.id === playerId);
        if (idx !== -1) {
          const wasHost = this.room.players[idx].isHost;
          this.room.players.splice(idx, 1);
          if (wasHost && this.room.players.length > 0) {
            this.room.players[0].isHost = true;
          }
          await this.saveRoom();
          this.broadcastState();
        }
        ws.close(1000, 'left_room');
        return;
      }

      if (data.type === 'start_match') {
        if (!player.isHost) throw new Error('Only host can start match');
        if (this.room.status !== 'waiting') throw new Error('Match already started');
        if (this.room.players.length < CONFIG.MIN_PLAYERS) {
          throw new Error(`Need at least ${CONFIG.MIN_PLAYERS} players`);
        }
        this.startNewMatch(null, now);
        await this.saveRoom();
        await this.scheduleNextAlarm();
        this.broadcastState();
        return;
      }

      if (data.type === 'rematch') {
        if (!this.room.match || this.room.match.status === 'active') {
          throw new Error('Match is still active');
        }
        const nextChorIdx =
          this.room.lastChorIndex !== null
            ? (this.room.lastChorIndex + 1) % this.room.players.length
            : 0;
        this.startNewMatch(nextChorIdx, now);
        await this.saveRoom();
        await this.scheduleNextAlarm();
        this.broadcastState();
        return;
      }

      if (data.type === 'chor_move') {
        if (!this.room.match) throw new Error('Match not active');
        const res = applyChorMove(this.room.match, BHUBANESWAR_GRAPH, {
          playerId,
          to: data.to,
          transport: data.transport,
          fakePhoto: Boolean(data.fakePhoto),
          fakeSpotId: data.fakeSpotId || null,
          moveId: data.moveId || null,
          now,
        });
        if (res.ignored) {
          ws.send(JSON.stringify({ type: 'ack', moveId: data.moveId, ignored: true }));
          return;
        }
        this.room.match = res.state;
        this.syncPhotoTokens();
        if (this.room.match.status !== 'active') {
          this.room.status = this.room.match.status;
          await this.persistMatchResultToD1();
        }
        await this.saveRoom();
        await this.scheduleNextAlarm();
        this.broadcastState();
        return;
      }

      if (data.type === 'police_move') {
        if (!this.room.match) throw new Error('Match not active');
        const res = applyPoliceMove(this.room.match, BHUBANESWAR_GRAPH, {
          playerId,
          pieceId: data.pieceId,
          to: data.to,
          transport: data.transport,
          moveId: data.moveId || null,
          now,
        });
        if (res.ignored) {
          ws.send(JSON.stringify({ type: 'ack', moveId: data.moveId, ignored: true }));
          return;
        }
        this.room.match = res.state;
        if (this.room.match.status !== 'active') {
          this.room.status = this.room.match.status;
          await this.persistMatchResultToD1();
        }
        await this.saveRoom();
        await this.scheduleNextAlarm();
        this.broadcastState();
        return;
      }
    } catch (err) {
      // Never leak Chor position or photo mapping in error messages
      ws.send(JSON.stringify({ type: 'error', message: err.message || 'Action rejected' }));
    }
  }

  startNewMatch(forcedChorIndex, now) {
    this.room.matchId = crypto.randomUUID();
    this.room.matchCreatedAt = now;
    this.room.d1Saved = false;
    this.room.lastTimeoutKey = null;
    this.room.chorDisconnectDeadlineAt = null;
    this.room.photoTokens = {};
    this.room.match = createMatch({
      players: this.room.players,
      graph: BHUBANESWAR_GRAPH,
      forcedChorIndex,
      now,
    });
    this.room.lastChorIndex = this.room.match.chorIndex;
    this.room.status = 'active';
  }

  async handleDisconnect(ws) {
    await this.loadRoom();
    if (!this.room) return;
    const playerId = this.ctx.getTags(ws)[0];
    if (!playerId) return;

    // Only mark disconnected if no other active socket for this playerId
    const remaining = this.ctx.getWebSockets(playerId).filter((s) => s !== ws);
    if (remaining.length > 0) return;

    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;

    if (player.isHost) {
      const replacement = this.room.players.find((p) => p.connected && p.id !== player.id);
      if (replacement) {
        player.isHost = false;
        replacement.isHost = true;
      }
    }

    const now = Date.now();
    if (this.room.match && this.room.match.status === 'active') {
      this.room.match = setPlayerConnection(this.room.match, BHUBANESWAR_GRAPH, {
        playerId,
        connected: false,
        now,
      });
      if (playerId === this.room.match.chorPlayerId) {
        this.room.chorDisconnectDeadlineAt = now + CONFIG.CHOR_DISCONNECT_GRACE_MS;
      }
      if (this.room.match.status !== 'active') {
        this.room.status = this.room.match.status;
        await this.persistMatchResultToD1();
      }
    }

    await this.saveRoom();
    await this.scheduleNextAlarm();
    this.broadcastState();
  }

  async webSocketClose(ws) {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this.handleDisconnect(ws);
  }

  async alarm() {
    await this.loadRoom();
    if (!this.room || !this.room.match || this.room.match.status !== 'active') return;

    const now = Date.now();

    // 1. Check Chor 60s disconnect cancellation
    if (this.room.chorDisconnectDeadlineAt && now >= this.room.chorDisconnectDeadlineAt) {
      this.room.match = cancelMatch(this.room.match, { reason: 'chor_disconnect' });
      this.room.status = 'cancelled';
      await this.persistMatchResultToD1();
      await this.saveRoom();
      this.broadcastState();
      return;
    }

    // 2. Check turn timeout (must never run twice for same round+turn)
    if (this.room.match.deadlineAt && now >= this.room.match.deadlineAt) {
      const key = `${this.room.matchId}:${this.room.match.round}:${this.room.match.turn}`;
      if (this.room.lastTimeoutKey !== key) {
        this.room.lastTimeoutKey = key;
        this.room.match = applyTurnTimeout(this.room.match, BHUBANESWAR_GRAPH, { now });
        this.syncPhotoTokens();
        if (this.room.match.status !== 'active') {
          this.room.status = this.room.match.status;
          await this.persistMatchResultToD1();
        }
        await this.saveRoom();
        await this.scheduleNextAlarm();
        this.broadcastState();
      }
    }
  }
}
