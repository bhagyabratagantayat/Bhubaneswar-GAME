import { Room } from 'colyseus';
import { Schema, MapSchema, defineTypes } from '@colyseus/schema';
import { randomBytes, randomUUID } from 'node:crypto';
import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { LEVEL_DATA } from '../../../src/game/level/bhubaneswar-level.js';
import { stepPlayerSimulation } from '../simulation/movement.js';
import { stepVehicleSimulation } from '../simulation/vehicle-physics.js';
import { validateCapture } from '../simulation/capture.js';
import { hasLineOfSight } from '../simulation/collision.js';
import { recordMatchSummary } from '../persistence/mysql.js';

export class PlayerState extends Schema {
  constructor() {
    super();
    this.sessionId = '';
    this.playerId = '';
    this.nickname = 'Player';
    this.isHost = false;
    this.connected = true;
    this.ready = true;
    this.publicRole = 'waiting'; // 'waiting' | 'police' | 'hidden' (Chor masked while active!)
    this.x = 0;
    this.y = -999;
    this.z = 0;
    this.yaw = 0;
    this.animState = 'idle';
  }
}
defineTypes(PlayerState, {
  sessionId: 'string',
  playerId: 'string',
  nickname: 'string',
  isHost: 'boolean',
  connected: 'boolean',
  ready: 'boolean',
  publicRole: 'string',
  x: 'number',
  y: 'number',
  z: 'number',
  yaw: 'number',
  animState: 'string',
});

export class VehicleState extends Schema {
  constructor() {
    super();
    this.id = '';
    this.type = 'car';
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.speed = 0;
    this.driverSessionId = '';
  }
}
defineTypes(VehicleState, {
  id: 'string',
  type: 'string',
  x: 'number',
  z: 'number',
  yaw: 'number',
  speed: 'number',
  driverSessionId: 'string',
});

export class ChaseRoomState extends Schema {
  constructor() {
    super();
    this.roomCode = '';
    this.capacity = GAME_CONFIG.MAX_PLAYERS;
    this.isPrivate = true;
    this.status = 'waiting'; // 'waiting' | 'active' | 'completed' | 'cancelled'
    this.hostSessionId = '';
    this.timeRemaining = GAME_CONFIG.MATCH_DURATION_SEC;
    this.winner = '';
    this.endReason = '';
    this.players = new MapSchema();
    this.vehicles = new MapSchema();
  }
}
defineTypes(ChaseRoomState, {
  roomCode: 'string',
  capacity: 'number',
  isPrivate: 'boolean',
  status: 'string',
  hostSessionId: 'string',
  timeRemaining: 'number',
  winner: 'string',
  endReason: 'string',
  players: { map: PlayerState },
  vehicles: { map: VehicleState },
});

export const activeRoomCodes = new Map(); // roomCode -> roomId

export function generateUniqueRoomCode() {
  const alpha = GAME_CONFIG.ROOM_CODE_ALPHABET;
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = randomBytes(GAME_CONFIG.ROOM_CODE_LENGTH);
    let code = '';
    for (let i = 0; i < GAME_CONFIG.ROOM_CODE_LENGTH; i++) {
      code += alpha[bytes[i] % alpha.length];
    }
    if (!activeRoomCodes.has(code)) return code;
  }
  throw new Error('Could not generate unique room code');
}

export function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.replace(/[<>&"'`\x00-\x1F\x7F]/g, '').trim().slice(0, GAME_CONFIG.MAX_NICKNAME_LENGTH);
  return cleaned || 'Player';
}

export class ChaseRoom extends Room {
  onCreate(options) {
    this.setState(new ChaseRoomState());
    const cap = Number(options?.capacity);
    this.state.capacity =
      Number.isInteger(cap) && cap >= GAME_CONFIG.MIN_PLAYERS && cap <= GAME_CONFIG.MAX_PLAYERS
        ? cap
        : GAME_CONFIG.MAX_PLAYERS;
    this.state.isPrivate = options?.isPrivate !== undefined ? Boolean(options.isPrivate) : true;
    this.state.roomCode = options?.roomCode || generateUniqueRoomCode();
    activeRoomCodes.set(this.state.roomCode, this.roomId);

    this.maxClients = this.state.capacity;
    this.privateSim = new Map(); // sessionId -> authoritative sim state
    this.playerTokens = new Map(); // token -> sessionId
    this.lastChorIndex = -1;
    this.matchId = null;
    this.createdAt = Date.now();
    this.startedAt = null;
    this.chorDisconnectTimer = null;

    this.onMessage('room:start', (client) => {
      if (client.sessionId !== this.state.hostSessionId) {
        return client.send('error', { message: 'Only host can start match' });
      }
      if (this.state.status !== 'waiting') {
        return client.send('error', { message: 'Match already started' });
      }
      if (this.state.players.size < GAME_CONFIG.MIN_PLAYERS) {
        return client.send('error', { message: `Need at least ${GAME_CONFIG.MIN_PLAYERS} players` });
      }
      this.startMatch(null);
    });

    this.onMessage('room:rematch', () => {
      if (this.state.status !== 'completed' && this.state.status !== 'cancelled') return;
      const nextChor = (this.lastChorIndex + 1) % this.state.players.size;
      this.startMatch(nextChor);
    });

    this.onMessage('player:input', (client, input) => {
      if (this.state.status !== 'active') return;
      const sim = this.privateSim.get(client.sessionId);
      if (!sim) return;
      const seq = Number(input?.seq) || 0;
      if (seq <= sim.lastSeq) return; // Ignore duplicate or stale input
      sim.lastSeq = seq;
      sim.latestInput = input;
    });

    this.onMessage('vehicle:toggle', (client) => {
      if (this.state.status !== 'active') return;
      const sim = this.privateSim.get(client.sessionId);
      if (!sim) return;

      if (sim.drivingVehicleId) {
        const v = this.state.vehicles.get(sim.drivingVehicleId);
        if (v) {
          v.driverSessionId = '';
          v.speed = 0;
          sim.x = v.x + Math.cos(v.yaw) * 1.8;
          sim.z = v.z - Math.sin(v.yaw) * 1.8;
          sim.y = 0;
        }
        sim.drivingVehicleId = '';
        return;
      }

      // Find nearest unoccupied vehicle within VEHICLE_ENTER_RADIUS
      let bestV = null;
      let bestD = GAME_CONFIG.VEHICLE_ENTER_RADIUS;
      this.state.vehicles.forEach((v) => {
        if (v.driverSessionId) return;
        const d = Math.hypot(v.x - sim.x, v.z - sim.z);
        if (d <= bestD) {
          bestD = d;
          bestV = v;
        }
      });
      if (bestV) {
        bestV.driverSessionId = client.sessionId;
        sim.drivingVehicleId = bestV.id;
        sim.x = bestV.x;
        sim.z = bestV.z;
      }
    });
  }

  onJoin(client, options) {
    // Prevent joining active match unless reconnecting
    if (this.state.status !== 'waiting') {
      throw new Error('Match already started');
    }
    const nickname = sanitizeNickname(options?.nickname);
    const token = options?.token || randomBytes(16).toString('hex');
    const p = new PlayerState();
    p.sessionId = client.sessionId;
    p.playerId = randomUUID();
    p.nickname = nickname;
    p.connected = true;
    p.isHost = this.state.players.size === 0;
    if (p.isHost) {
      this.state.hostSessionId = client.sessionId;
    }

    this.state.players.set(client.sessionId, p);
    this.playerTokens.set(token, client.sessionId);
    client.send('session:token', { token, roomCode: this.state.roomCode, playerId: p.playerId });
  }

  async onLeave(client, consented) {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;

    if (this.state.status === 'waiting' && consented) {
      this.state.players.delete(client.sessionId);
      this.transferHostIfNeeded(client.sessionId);
      return;
    }

    p.connected = false;
    this.transferHostIfNeeded(client.sessionId);

    const sim = this.privateSim.get(client.sessionId);
    if (sim?.drivingVehicleId) {
      const v = this.state.vehicles.get(sim.drivingVehicleId);
      if (v) {
        v.driverSessionId = '';
        v.speed = 0;
      }
      sim.drivingVehicleId = '';
    }
    if (this.state.status === 'active' && sim?.role === 'chor') {
      this.chorDisconnectTimer = this.clock.setTimeout(() => {
        if (this.state.status === 'active' && !p.connected) {
          this.finishMatch('', 'chor_disconnect', 'cancelled');
        }
      }, 60_000);
    }

    try {
      if (consented) throw new Error('consented');
      await this.allowReconnection(client, 60);
      p.connected = true;
      if (sim?.role === 'chor' && this.chorDisconnectTimer) {
        this.chorDisconnectTimer.clear();
        this.chorDisconnectTimer = null;
      }
      if (this.state.status === 'active' && sim) {
        client.send('role:assigned', {
          role: sim.role,
          spawn: { x: sim.x, y: sim.y, z: sim.z },
          matchId: this.matchId,
        });
      }
    } catch {
      if (this.state.status === 'waiting') {
        this.state.players.delete(client.sessionId);
        this.transferHostIfNeeded(client.sessionId);
      }
    }
  }

  transferHostIfNeeded(leftSessionId) {
    if (this.state.hostSessionId !== leftSessionId) return;
    for (const [sid, pl] of this.state.players.entries()) {
      if (pl.connected && sid !== leftSessionId) {
        pl.isHost = true;
        this.state.hostSessionId = sid;
        return;
      }
    }
  }

  startMatch(forcedChorIndex) {
    this.matchId = randomUUID();
    this.startedAt = Date.now();
    this.state.status = 'active';
    this.state.winner = '';
    this.state.endReason = '';
    this.state.timeRemaining = GAME_CONFIG.MATCH_DURATION_SEC;
    this.privateSim.clear();
    this.state.vehicles.clear();

    for (const iv of LEVEL_DATA.initialVehicles || []) {
      const vs = new VehicleState();
      vs.id = iv.id;
      vs.type = iv.type;
      vs.x = iv.x;
      vs.z = iv.z;
      vs.yaw = iv.yaw;
      vs.speed = 0;
      vs.driverSessionId = '';
      this.state.vehicles.set(iv.id, vs);
    }

    const sids = [...this.state.players.keys()];
    const chorIdx =
      forcedChorIndex !== null && forcedChorIndex >= 0
        ? forcedChorIndex % sids.length
        : Math.floor(Math.random() * sids.length);
    this.lastChorIndex = chorIdx;

    let policeSlot = 0;
    sids.forEach((sid, idx) => {
      const p = this.state.players.get(sid);
      const isChor = idx === chorIdx;
      const role = isChor ? 'chor' : 'police';
      const spawn = isChor
        ? LEVEL_DATA.spawns.chor
        : LEVEL_DATA.spawns.police[policeSlot++ % LEVEL_DATA.spawns.police.length];

      const sim = {
        sessionId: sid,
        playerId: p.playerId,
        nickname: p.nickname,
        role,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        vy: 0,
        yaw: isChor ? 0 : Math.PI,
        grounded: true,
        stamina: GAME_CONFIG.MAX_STAMINA,
        isCrouching: false,
        isSliding: false,
        slideUntil: 0,
        slideCooldownUntil: 0,
        captureCooldownUntil: 0,
        captureHoldStartAt: 0,
        drivingVehicleId: '',
        animState: 'idle',
        lastSeq: 0,
        latestInput: {},
        joinedAt: this.startedAt,
      };
      this.privateSim.set(sid, sim);

      // Mask Chor coordinates in shared Schema!
      if (isChor) {
        p.publicRole = 'hidden';
        p.x = 0;
        p.y = -999;
        p.z = 0;
      } else {
        p.publicRole = 'police';
        p.x = spawn.x;
        p.y = spawn.y;
        p.z = spawn.z;
      }
      p.yaw = sim.yaw;
      p.animState = 'idle';

      const client = this.clients.find((c) => c.sessionId === sid);
      client?.send('role:assigned', {
        role,
        spawn: { x: spawn.x, y: spawn.y, z: spawn.z },
        matchId: this.matchId,
      });
    });

    this.setSimulationInterval((dtMs) => this.tick(dtMs), 1000 / GAME_CONFIG.TICK_RATE_HZ);
  }

  tick(dtMs) {
    if (this.state.status !== 'active') return;
    const dtSec = Math.min(0.1, dtMs / 1000);
    const now = Date.now();

    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dtSec);
    if (this.state.timeRemaining <= 0) {
      this.finishMatch('chor', 'time_expired');
      return;
    }

    let chorSim = null;
    for (const sim of this.privateSim.values()) {
      if (sim.drivingVehicleId) {
        const v = this.state.vehicles.get(sim.drivingVehicleId);
        if (v) {
          stepVehicleSimulation(
            v,
            { throttle: sim.latestInput?.rawZ || 0, steer: sim.latestInput?.rawX || 0 },
            dtSec,
            Array.from(this.state.vehicles.values())
          );
          sim.x = v.x;
          sim.y = 0;
          sim.z = v.z;
          sim.yaw = v.yaw;
          sim.animState = 'drive';
        }
      } else {
        stepPlayerSimulation(sim, sim.latestInput, dtSec, now);
      }
      if (sim.role === 'chor') {
        chorSim = sim;
      } else {
        const p = this.state.players.get(sim.sessionId);
        if (p) {
          p.x = sim.x;
          p.y = sim.y;
          p.z = sim.z;
          p.yaw = sim.yaw;
          p.animState = sim.animState;
        }
      }
    }

    // Send authoritative self state and line-of-sight-filtered Chor visibility to Police
    for (const client of this.clients) {
      const sim = this.privateSim.get(client.sessionId);
      if (!sim) continue;
      client.send('self:state', {
        x: sim.x,
        y: sim.y,
        z: sim.z,
        vy: sim.vy,
        yaw: sim.yaw,
        stamina: sim.stamina,
        grounded: sim.grounded,
        animState: sim.animState,
        drivingVehicleId: sim.drivingVehicleId || '',
        seq: sim.lastSeq,
      });

      if (sim.role === 'police' && chorSim) {
        const visible = hasLineOfSight(sim, chorSim);
        if (visible) {
          const capCheck = validateCapture(sim, chorSim, now);
          const inRange = capCheck.ok;
          let captureProgress = 0;

          if (sim.latestInput?.capture && inRange) {
            if (!sim.captureHoldStartAt) sim.captureHoldStartAt = now;
            captureProgress = Math.min(1, (now - sim.captureHoldStartAt) / GAME_CONFIG.CAPTURE_HOLD_MS);
            if (captureProgress >= 1) {
              this.finishMatch('police', 'captured');
              return;
            }
          } else {
            sim.captureHoldStartAt = 0;
          }

          client.send('chor:sight', {
            visible: true,
            x: chorSim.x,
            y: chorSim.y,
            z: chorSim.z,
            yaw: chorSim.yaw,
            animState: chorSim.animState,
            captureInRange: inRange,
            captureProgress,
          });
        } else {
          sim.captureHoldStartAt = 0;
          client.send('chor:sight', { visible: false, captureInRange: false, captureProgress: 0 });
        }
      }
    }
  }

  finishMatch(winner, endReason, status = 'completed') {
    if (this.state.status !== 'active') return;
    this.setSimulationInterval(null);
    if (this.chorDisconnectTimer) {
      this.chorDisconnectTimer.clear();
      this.chorDisconnectTimer = null;
    }
    this.state.status = status;
    this.state.winner = winner;
    this.state.endReason = endReason;

    // Reveal Chor final position on result
    const chorSim = [...this.privateSim.values()].find((s) => s.role === 'chor');
    if (chorSim) {
      const p = this.state.players.get(chorSim.sessionId);
      if (p) {
        p.publicRole = 'chor';
        p.x = chorSim.x;
        p.y = chorSim.y;
        p.z = chorSim.z;
      }
    }

    const summaryPlayers = [...this.privateSim.values()].map((s) => ({
      id: s.playerId,
      nickname: s.nickname,
      role: s.role,
      joinedAt: s.joinedAt,
    }));

    recordMatchSummary({
      matchId: this.matchId,
      roomCode: this.state.roomCode,
      mapVersion: LEVEL_DATA.version,
      status,
      winner: winner || null,
      endReason,
      players: summaryPlayers,
      createdAt: this.createdAt,
      startedAt: this.startedAt,
      endedAt: Date.now(),
    });
  }

  onDispose() {
    if (this.state?.roomCode) {
      activeRoomCodes.delete(this.state.roomCode);
    }
  }
}
