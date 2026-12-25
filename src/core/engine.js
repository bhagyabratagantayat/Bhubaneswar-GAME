import { CONFIG } from './config.js';
import {
  buildAdjacency,
  findValidStartPositions,
  getAdjacentSpots,
  getEdgesFrom,
  hasEdge,
} from './graph.js';

function cloneState(state) {
  return structuredClone(state);
}

function getPoliceSpotSet(state, excludePieceId = null) {
  const set = new Set();
  for (const p of state.policePieces) {
    if (p.id !== excludePieceId) {
      set.add(p.spotId);
    }
  }
  return set;
}

function hasTicket(tickets, transport) {
  if (transport === 'walk') return true;
  return (tickets[transport] ?? 0) > 0;
}

function spendTicket(tickets, transport) {
  if (transport === 'walk') return;
  if ((tickets[transport] ?? 0) <= 0) {
    throw new Error(`No ${transport} tickets remaining`);
  }
  tickets[transport] -= 1;
}

/**
 * Creates a new active match state.
 * @param {object} opts
 * @param {Array<{id: string, name: string, connected?: boolean, isHost?: boolean}>} opts.players
 * @param {object} opts.graph
 * @param {Function} [opts.rng]
 * @param {number} [opts.forcedChorIndex] - used for rematch rotation or deterministic tests
 * @param {number} [opts.now]
 */
export function createMatch({
  players,
  graph,
  rng = Math.random,
  forcedChorIndex = null,
  now = Date.now(),
}) {
  if (!Array.isArray(players) || players.length < CONFIG.MIN_PLAYERS || players.length > CONFIG.MAX_PLAYERS) {
    throw new Error(`Player count must be between ${CONFIG.MIN_PLAYERS} and ${CONFIG.MAX_PLAYERS}`);
  }

  const policePieceCount = CONFIG.POLICE_PIECES_BY_PLAYER_COUNT[players.length];
  if (!policePieceCount) {
    throw new Error(`Unsupported player count: ${players.length}`);
  }

  const chorIndex =
    forcedChorIndex !== null
      ? ((forcedChorIndex % players.length) + players.length) % players.length
      : Math.floor(rng() * players.length);

  const chorPlayer = players[chorIndex];
  const policePlayers = players.filter((_, idx) => idx !== chorIndex);

  const { chorSpotId, policeSpotIds } = findValidStartPositions(graph, policePieceCount, rng);

  const policePieces = [];
  if (players.length === 2) {
    // 1 police user controls 2 pieces
    for (let i = 0; i < policePieceCount; i++) {
      policePieces.push({
        id: `police_${i + 1}`,
        ownerPlayerId: policePlayers[0].id,
        spotId: policeSpotIds[i],
        movedThisTurn: false,
      });
    }
  } else {
    // 3 players -> 2 police (1 each), 4 players -> 3 police (1 each)
    for (let i = 0; i < policePieceCount; i++) {
      policePieces.push({
        id: `police_${i + 1}`,
        ownerPlayerId: policePlayers[i].id,
        spotId: policeSpotIds[i],
        movedThisTurn: false,
      });
    }
  }

  const normalizedPlayers = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    role: idx === chorIndex ? 'chor' : 'police',
    connected: p.connected !== undefined ? Boolean(p.connected) : true,
    isHost: Boolean(p.isHost),
  }));

  if (!normalizedPlayers.some((p) => p.isHost)) {
    normalizedPlayers[0].isHost = true;
  }

  return {
    status: 'active',
    round: 1,
    turn: 'chor',
    winner: null,
    cancelReason: null,
    chorIndex,
    chorPlayerId: chorPlayer.id,
    chorSpotId,
    chorDisconnectedAt: null,
    players: normalizedPlayers,
    policePieces,
    tickets: {
      chor: { ...CONFIG.TICKETS_INITIAL.chor },
      police: { ...CONFIG.TICKETS_INITIAL.police },
    },
    fakePhotoUsed: false,
    photoHistory: [],
    chorHistory: [
      {
        round: 0,
        spotId: chorSpotId,
        transport: null,
        moveType: 'start',
      },
    ],
    chorTransportHistory: [],
    moveLog: [],
    seenMoveIds: [],
    deadlineAt: now + CONFIG.TURN_DURATION_MS,
  };
}

/**
 * Returns legal moves for the Chor from current state.
 */
export function getLegalChorMoves(state, graph, adj = null) {
  if (state.status !== 'active') return [];
  const policeSpots = getPoliceSpotSet(state);
  const edges = getEdgesFrom(graph, state.chorSpotId, adj);
  const moves = [];
  for (const edge of edges) {
    if (policeSpots.has(edge.to)) continue;
    if (!hasTicket(state.tickets.chor, edge.transport)) continue;
    moves.push({ to: edge.to, transport: edge.transport });
  }
  return moves;
}

/**
 * Returns valid fake photo spot IDs for a Chor move to newChorSpotId.
 * Must be adjacent to newChorSpotId and free of police.
 */
export function getLegalFakePhotoSpots(state, graph, newChorSpotId, adj = null) {
  const policeSpots = getPoliceSpotSet(state);
  const neighbors = getAdjacentSpots(graph, newChorSpotId, adj);
  const valid = [];
  for (const spotId of neighbors) {
    if (!policeSpots.has(spotId)) {
      valid.push(spotId);
    }
  }
  return valid;
}

/**
 * Returns legal moves for a specific police piece.
 */
export function getLegalPoliceMoves(state, graph, pieceId, adj = null) {
  if (state.status !== 'active') return [];
  const piece = state.policePieces.find((p) => p.id === pieceId);
  if (!piece || piece.movedThisTurn) return [];

  const otherPoliceSpots = getPoliceSpotSet(state, pieceId);
  const edges = getEdgesFrom(graph, piece.spotId, adj);
  const moves = [];
  for (const edge of edges) {
    if (otherPoliceSpots.has(edge.to)) continue;
    if (!hasTicket(state.tickets.police, edge.transport)) continue;
    moves.push({ to: edge.to, transport: edge.transport });
  }
  return moves;
}

function isPlayerConnected(state, playerId) {
  const p = state.players.find((pl) => pl.id === playerId);
  return Boolean(p && p.connected);
}

/**
 * Returns true if at least one unmoved, connected police piece has a legal move.
 */
export function anyPolicePieceCanMove(state, graph, adj = null) {
  for (const piece of state.policePieces) {
    if (piece.movedThisTurn) continue;
    if (!isPlayerConnected(state, piece.ownerPlayerId)) continue;
    if (getLegalPoliceMoves(state, graph, piece.id, adj).length > 0) {
      return true;
    }
  }
  return false;
}

function finishRoundAndAdvanceToChor(next, graph, adj, now) {
  if (next.round >= CONFIG.MAX_ROUNDS) {
    next.status = 'completed';
    next.winner = 'chor';
    next.turn = null;
    next.deadlineAt = null;
    return next;
  }

  next.round += 1;
  next.turn = 'chor';
  for (const p of next.policePieces) {
    p.movedThisTurn = false;
  }

  // Check if Chor has any legal move at start of their turn
  if (getLegalChorMoves(next, graph, adj).length === 0) {
    next.status = 'completed';
    next.winner = 'police';
    next.turn = null;
    next.deadlineAt = null;
    return next;
  }

  next.deadlineAt = now + CONFIG.TURN_DURATION_MS;
  return next;
}

function transitionToPoliceTurn(next, graph, adj, now) {
  next.turn = 'police';
  for (const p of next.policePieces) {
    p.movedThisTurn = false;
  }

  if (!anyPolicePieceCanMove(next, graph, adj)) {
    // Skip police turn if no police piece can move
    return finishRoundAndAdvanceToChor(next, graph, adj, now);
  }

  next.deadlineAt = now + CONFIG.TURN_DURATION_MS;
  return next;
}

function recordPhotoIfNeeded(next, graph, adj, { fakePhoto = false, fakeSpotId = null, isTimeout = false }) {
  if (!CONFIG.PHOTO_ROUNDS.includes(next.round)) return;

  let shownSpotId = next.chorSpotId;
  let isFake = false;

  if (!isTimeout && fakePhoto) {
    if (next.fakePhotoUsed) {
      throw new Error('Fake photo already used in this match');
    }
    const validFakeSpots = getLegalFakePhotoSpots(next, graph, next.chorSpotId, adj);
    if (!validFakeSpots.includes(fakeSpotId)) {
      throw new Error('Fake photo spot must be adjacent to new Chor spot and free of police');
    }
    shownSpotId = fakeSpotId;
    isFake = true;
    next.fakePhotoUsed = true;
  }

  next.photoHistory.push({
    round: next.round,
    realSpotId: next.chorSpotId,
    shownSpotId,
    isFake,
  });
}

function checkDuplicateMoveId(state, moveId) {
  if (!moveId) return false;
  return state.seenMoveIds.includes(moveId);
}

/**
 * Applies a Chor move.
 */
export function applyChorMove(
  state,
  graph,
  { playerId, to, transport, fakePhoto = false, fakeSpotId = null, moveId = null, now = Date.now() }
) {
  if (checkDuplicateMoveId(state, moveId)) {
    return { state, ignored: true, reason: 'duplicate_move_id' };
  }
  if (state.status !== 'active') {
    throw new Error('Match is not active');
  }
  if (state.turn !== 'chor') {
    throw new Error('Not Chor turn');
  }
  if (playerId !== state.chorPlayerId) {
    throw new Error('Only Chor can make this move');
  }

  const adj = buildAdjacency(graph);
  if (!CONFIG.TRANSPORT_TYPES.includes(transport)) {
    throw new Error(`Invalid transport: ${transport}`);
  }
  if (!hasEdge(graph, state.chorSpotId, to, transport, adj)) {
    throw new Error(`No ${transport} edge from ${state.chorSpotId} to ${to}`);
  }
  if (getPoliceSpotSet(state).has(to)) {
    throw new Error('Chor cannot move onto a police spot');
  }
  if (!hasTicket(state.tickets.chor, transport)) {
    throw new Error(`No ${transport} tickets remaining`);
  }
  if (fakePhoto && !CONFIG.PHOTO_ROUNDS.includes(state.round)) {
    throw new Error('Fake photo can only be used on a photo round');
  }

  const next = cloneState(state);
  if (moveId) next.seenMoveIds.push(moveId);

  const from = next.chorSpotId;
  spendTicket(next.tickets.chor, transport);
  next.chorSpotId = to;

  // Validate & record photo before advancing turn
  recordPhotoIfNeeded(next, graph, adj, { fakePhoto, fakeSpotId, isTimeout: false });

  next.chorHistory.push({
    round: next.round,
    spotId: to,
    transport,
    moveType: 'normal',
  });
  next.chorTransportHistory.push({
    round: next.round,
    transport,
    moveType: 'normal',
  });
  next.moveLog.push({
    round: next.round,
    side: 'chor',
    playerId,
    pieceId: 'chor',
    from,
    to,
    transport,
    moveType: 'normal',
    isFakePhoto: Boolean(fakePhoto),
    timestamp: now,
  });

  transitionToPoliceTurn(next, graph, adj, now);
  return { state: next, ignored: false };
}

/**
 * Applies a Police piece move.
 */
export function applyPoliceMove(
  state,
  graph,
  { playerId, pieceId, to, transport, moveId = null, now = Date.now() }
) {
  if (checkDuplicateMoveId(state, moveId)) {
    return { state, ignored: true, reason: 'duplicate_move_id' };
  }
  if (state.status !== 'active') {
    throw new Error('Match is not active');
  }
  if (state.turn !== 'police') {
    throw new Error('Not Police turn');
  }

  const pieceIdx = state.policePieces.findIndex((p) => p.id === pieceId);
  if (pieceIdx === -1) {
    throw new Error(`Unknown police piece: ${pieceId}`);
  }
  const piece = state.policePieces[pieceIdx];
  if (piece.ownerPlayerId !== playerId) {
    throw new Error('Player does not own this police piece');
  }
  if (piece.movedThisTurn) {
    throw new Error('Police piece has already moved this turn');
  }
  if (!CONFIG.TRANSPORT_TYPES.includes(transport)) {
    throw new Error(`Invalid transport: ${transport}`);
  }

  const adj = buildAdjacency(graph);
  if (!hasEdge(graph, piece.spotId, to, transport, adj)) {
    throw new Error(`No ${transport} edge from ${piece.spotId} to ${to}`);
  }
  if (getPoliceSpotSet(state, pieceId).has(to)) {
    throw new Error('Police pieces cannot share a spot');
  }
  if (!hasTicket(state.tickets.police, transport)) {
    throw new Error(`No ${transport} tickets remaining`);
  }

  const next = cloneState(state);
  if (moveId) next.seenMoveIds.push(moveId);

  const from = next.policePieces[pieceIdx].spotId;
  spendTicket(next.tickets.police, transport);
  next.policePieces[pieceIdx].spotId = to;
  next.policePieces[pieceIdx].movedThisTurn = true;

  next.moveLog.push({
    round: next.round,
    side: 'police',
    playerId,
    pieceId,
    from,
    to,
    transport,
    moveType: 'normal',
    isFakePhoto: false,
    timestamp: now,
  });

  // Check capture
  if (to === next.chorSpotId) {
    next.status = 'completed';
    next.winner = 'police';
    next.turn = null;
    next.deadlineAt = null;
    return { state: next, ignored: false };
  }

  // If no remaining connected police piece can move, advance round
  if (!anyPolicePieceCanMove(next, graph, adj)) {
    finishRoundAndAdvanceToChor(next, graph, adj, now);
  }

  return { state: next, ignored: false };
}

/**
 * Applies a turn timeout when the current turn's deadline expires.
 */
export function applyTurnTimeout(state, graph, { now = Date.now() } = {}) {
  if (state.status !== 'active') return state;

  const adj = buildAdjacency(graph);
  const next = cloneState(state);

  if (next.turn === 'chor') {
    // Chor stays; timeout sends real photo on photo rounds
    recordPhotoIfNeeded(next, graph, adj, { isTimeout: true });
    next.chorHistory.push({
      round: next.round,
      spotId: next.chorSpotId,
      transport: 'none',
      moveType: 'timeout',
    });
    next.chorTransportHistory.push({
      round: next.round,
      transport: 'none',
      moveType: 'timeout',
    });
    next.moveLog.push({
      round: next.round,
      side: 'chor',
      playerId: next.chorPlayerId,
      pieceId: 'chor',
      from: next.chorSpotId,
      to: next.chorSpotId,
      transport: 'none',
      moveType: 'timeout',
      isFakePhoto: false,
      timestamp: now,
    });
    transitionToPoliceTurn(next, graph, adj, now);
    return next;
  }

  if (next.turn === 'police') {
    // Unmoved pieces stay
    for (const p of next.policePieces) {
      if (!p.movedThisTurn) {
        next.moveLog.push({
          round: next.round,
          side: 'police',
          playerId: p.ownerPlayerId,
          pieceId: p.id,
          from: p.spotId,
          to: p.spotId,
          transport: 'none',
          moveType: 'timeout',
          isFakePhoto: false,
          timestamp: now,
        });
        p.movedThisTurn = true;
      }
    }
    finishRoundAndAdvanceToChor(next, graph, adj, now);
    return next;
  }

  return next;
}

/**
 * Updates a player's connection state, reassigning host if needed,
 * and skipping absent police players' pieces if it's police turn.
 */
export function setPlayerConnection(state, graph, { playerId, connected, now = Date.now() }) {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === playerId);
  if (!player) return next;

  player.connected = Boolean(connected);

  if (player.id === next.chorPlayerId) {
    if (!player.connected && next.chorDisconnectedAt === null) {
      next.chorDisconnectedAt = now;
    } else if (player.connected) {
      next.chorDisconnectedAt = null;
    }
  }

  // Host migration if host disconnected
  if (!player.connected && player.isHost) {
    const replacement = next.players.find((p) => p.connected && p.id !== player.id);
    if (replacement) {
      player.isHost = false;
      replacement.isHost = true;
    }
  }

  if (next.status === 'active' && next.turn === 'police') {
    const adj = buildAdjacency(graph);
    if (!anyPolicePieceCanMove(next, graph, adj)) {
      finishRoundAndAdvanceToChor(next, graph, adj, now);
    }
  }

  return next;
}

/**
 * Cancels an active match (e.g. Chor disconnected for 60s).
 */
export function cancelMatch(state, { reason = 'chor_disconnect' } = {}) {
  if (state.status !== 'active') return state;
  const next = cloneState(state);
  next.status = 'cancelled';
  next.winner = null;
  next.cancelReason = reason;
  next.turn = null;
  next.deadlineAt = null;
  return next;
}

/**
 * Returns a role-safe view of the match state for a specific player.
 * Police NEVER receive Chor position, fake flag, fake spot, or photo spot mapping while active.
 */
export function getViewForPlayer(state, playerId) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`Unknown player: ${playerId}`);
  }

  const isChor = player.role === 'chor';
  const isFinished = state.status === 'completed' || state.status === 'cancelled';

  const base = {
    status: state.status,
    round: state.round,
    turn: state.turn,
    winner: state.winner,
    cancelReason: state.cancelReason,
    deadlineAt: state.deadlineAt,
    myPlayerId: player.id,
    myRole: player.role,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      role: isFinished ? p.role : p.id === player.id ? p.role : p.role === 'police' ? 'police' : 'chor',
      connected: p.connected,
      isHost: p.isHost,
    })),
    policePieces: state.policePieces.map((p) => ({ ...p })),
    tickets: {
      police: { ...state.tickets.police },
      ...(isChor || isFinished ? { chor: { ...state.tickets.chor } } : {}),
    },
    chorTransportHistory: state.chorTransportHistory.map((h) => ({ ...h })),
    photoRoundsAvailable: state.photoHistory.map((ph) => ({ round: ph.round })),
  };

  if (isChor) {
    base.chorSpotId = state.chorSpotId;
    base.fakePhotoUsed = state.fakePhotoUsed;
    base.chorHistory = state.chorHistory.map((h) => ({ ...h }));
  }

  if (isFinished) {
    base.chorRoute = state.chorHistory.map((h) => ({ ...h }));
  }

  return base;
}
