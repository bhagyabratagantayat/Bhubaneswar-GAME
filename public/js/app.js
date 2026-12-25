import { CONFIG } from '/core/config.js';
import { BHUBANESWAR_GRAPH } from '/core/bhubaneswar-graph.js';
import {
  createMatch,
  getLegalChorMoves,
  getLegalFakePhotoSpots,
  getLegalPoliceMoves,
  applyChorMove,
  applyPoliceMove,
  applyTurnTimeout,
  getViewForPlayer,
} from '/core/engine.js';
import { createMap2D } from '/js/map2d.js';
import { createRoom, joinRoom, connectRoomSocket } from '/js/net.js';

const screens = {
  home: document.getElementById('screen-home'),
  lobby: document.getElementById('screen-lobby'),
  game: document.getElementById('screen-game'),
  result: document.getElementById('screen-result'),
};

function showScreen(name) {
  for (const [k, el] of Object.entries(screens)) {
    el.classList.toggle('active', k === name);
  }
}

function showBanner(msg, durationMs = 4000) {
  const el = document.getElementById('status-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (durationMs > 0) {
    setTimeout(() => el.classList.add('hidden'), durationMs);
  }
}

// Home mode toggles
const panelLocal = document.getElementById('panel-local');
const panelOnline = document.getElementById('panel-online');
document.getElementById('btn-mode-local').addEventListener('click', () => {
  panelLocal.classList.remove('hidden');
  panelOnline.classList.add('hidden');
});
document.getElementById('btn-mode-online').addEventListener('click', () => {
  panelOnline.classList.remove('hidden');
  panelLocal.classList.add('hidden');
});
panelOnline.classList.remove('hidden');

// Shared state
let mode = 'local'; // 'local' | 'online'
let localState = null;
let lastPlayers = null;
let lastChorIndex = 0;
let activeLocalPlayerId = null;
let selectedPieceId = null;
let mapBoard = null;
let timerInterval = null;
let awaitingHandoff = false;

// Online state
let session = null; // { roomCode, playerId, token }
let socket = null;
let onlineView = null;
let pendingFakeSpotId = null;

const spotById = new Map(BHUBANESWAR_GRAPH.spots.map((s) => [s.id, s]));

function ensureMap() {
  if (!mapBoard) {
    mapBoard = createMap2D('map', BHUBANESWAR_GRAPH, handleSpotClick);
  }
  setTimeout(() => mapBoard.map.resize(), 50);
}

// ========================
// LOCAL PASS & PLAY (M2)
// ========================
function getNextLocalActivePlayerId() {
  if (!localState || localState.status !== 'active') return null;
  if (localState.turn === 'chor') return localState.chorPlayerId;
  const unmoved = localState.policePieces.find(
    (p) => !p.movedThisTurn && getLegalPoliceMoves(localState, BHUBANESWAR_GRAPH, p.id).length > 0
  );
  return unmoved ? unmoved.ownerPlayerId : localState.players.find((p) => p.role === 'police').id;
}

function startLocalMatch(playerCount, forcedChorIndex = null) {
  mode = 'local';
  const players = Array.from({ length: playerCount }, (_, i) => ({
    id: `local_p${i + 1}`,
    name: `Player ${i + 1}`,
    isHost: i === 0,
  }));
  lastPlayers = players;
  localState = createMatch({
    players,
    graph: BHUBANESWAR_GRAPH,
    forcedChorIndex,
  });
  lastChorIndex = localState.chorIndex;
  activeLocalPlayerId = getNextLocalActivePlayerId();
  selectedPieceId = null;

  showScreen('game');
  ensureMap();
  promptHandoff(activeLocalPlayerId);
  startTimerLoop();
}

function promptHandoff(playerId) {
  const player = localState.players.find((p) => p.id === playerId);
  if (!player) return;
  awaitingHandoff = true;
  document.getElementById('handoff-title').textContent = `Pass Device to ${player.name}`;
  document.getElementById('handoff-desc').textContent =
    player.role === 'chor'
      ? 'You are the CHOR. Keep the screen secret from Police!'
      : 'You are POLICE. Coordinate with your team to catch the Chor.';
  document.getElementById('handoff-overlay').classList.remove('hidden');
}

document.getElementById('btn-handoff-ready').addEventListener('click', () => {
  awaitingHandoff = false;
  document.getElementById('handoff-overlay').classList.add('hidden');
  renderCurrentGame();
});

function startTimerLoop() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (mode === 'local') {
      if (!localState || localState.status !== 'active') return;
      const rem = Math.max(0, Math.ceil((localState.deadlineAt - Date.now()) / 1000));
      document.getElementById('hud-timer').textContent = `${rem}s`;
      if (rem <= 0 && !awaitingHandoff) {
        localState = applyTurnTimeout(localState, BHUBANESWAR_GRAPH, { now: Date.now() });
        onLocalStateChanged();
      }
    } else if (mode === 'online') {
      if (!onlineView || onlineView.status !== 'active' || !onlineView.deadlineAt) return;
      const rem = Math.max(0, Math.ceil((onlineView.deadlineAt - Date.now()) / 1000));
      document.getElementById('hud-timer').textContent = `${rem}s`;
    }
  }, 500);
}

function onLocalStateChanged() {
  if (localState.status !== 'active') {
    showResult(getViewForPlayer(localState, localState.players[0].id));
    return;
  }
  const nextPlayerId = getNextLocalActivePlayerId();
  selectedPieceId = null;
  if (nextPlayerId !== activeLocalPlayerId) {
    activeLocalPlayerId = nextPlayerId;
    promptHandoff(activeLocalPlayerId);
  } else {
    renderCurrentGame();
  }
}

// ========================
// ONLINE ROOMS (M3 / M4)
// ========================
function saveSession(s) {
  session = s;
  try {
    sessionStorage.setItem('chor_dhara_session', JSON.stringify(s));
  } catch {
    // ignore
  }
}

function clearSession() {
  session = null;
  try {
    sessionStorage.removeItem('chor_dhara_session');
  } catch {
    // ignore
  }
}

function connectOnline(s) {
  mode = 'online';
  saveSession(s);
  if (socket) socket.close();

  socket = connectRoomSocket({
    roomCode: s.roomCode,
    token: s.token,
    onStatus(status) {
      if (status === 'connected') {
        document.getElementById('status-banner').classList.add('hidden');
      } else if (status === 'reconnecting') {
        showBanner('Connection lost. Reconnecting...', 0);
      } else if (status === 'replaced') {
        showBanner('Opened in another tab.', 0);
      }
    },
    onMessage(msg) {
      if (msg.type === 'lobby') {
        onlineView = null;
        renderLobby(msg);
      } else if (msg.type === 'state') {
        onlineView = msg.view;
        if (onlineView.status === 'active') {
          showScreen('game');
          ensureMap();
          startTimerLoop();
          renderCurrentGame();
        } else {
          showResult(onlineView);
        }
      } else if (msg.type === 'error') {
        showBanner(msg.message || 'Error', 4000);
      }
    },
  });
}

function renderLobby(lobby) {
  showScreen('lobby');
  document.getElementById('lobby-room-code').textContent = lobby.roomCode;
  const list = document.getElementById('lobby-player-list');
  list.innerHTML = '';
  let amHost = false;
  for (const p of lobby.players) {
    const li = document.createElement('li');
    const tags = [];
    if (p.isHost) tags.push('Host');
    if (!p.connected) tags.push('Offline');
    if (p.id === lobby.myPlayerId) {
      tags.push('You');
      if (p.isHost) amHost = true;
    }
    li.textContent = `${p.name}${tags.length ? ` (${tags.join(', ')})` : ''}`;
    list.appendChild(li);
  }
  const startBtn = document.getElementById('btn-start-online');
  if (amHost && lobby.players.length >= CONFIG.MIN_PLAYERS) {
    startBtn.classList.remove('hidden');
  } else {
    startBtn.classList.add('hidden');
  }
}

function showHomeError(msg) {
  const el = document.getElementById('home-error');
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

document.getElementById('btn-create-room').addEventListener('click', async () => {
  showHomeError('');
  const nickname = document.getElementById('input-nickname').value;
  try {
    const res = await createRoom(nickname);
    connectOnline(res);
  } catch (err) {
    showHomeError(err.message);
  }
});

document.getElementById('btn-join-room').addEventListener('click', async () => {
  showHomeError('');
  const nickname = document.getElementById('input-nickname').value;
  const code = document.getElementById('input-room-code').value;
  try {
    const res = await joinRoom(code, nickname);
    connectOnline(res);
  } catch (err) {
    showHomeError(err.message);
  }
});

document.getElementById('btn-start-online').addEventListener('click', () => {
  socket?.send({ type: 'start_match' });
});

document.getElementById('btn-leave-lobby').addEventListener('click', () => {
  socket?.close();
  socket = null;
  clearSession();
  showScreen('home');
});

// ========================
// SHARED GAME RENDERING
// ========================
function getActiveView() {
  if (mode === 'local') {
    if (!localState || awaitingHandoff) return null;
    return getViewForPlayer(localState, activeLocalPlayerId);
  }
  return onlineView;
}

function renderCurrentGame() {
  const view = getActiveView();
  if (!view) return;

  const isChor = view.myRole === 'chor';
  document.getElementById('hud-round').textContent = `${view.round} / ${CONFIG.MAX_ROUNDS}`;
  document.getElementById('hud-turn').textContent = view.turn === 'chor' ? 'CHOR' : 'POLICE';

  const roleBadge = document.getElementById('hud-role-badge');
  roleBadge.textContent = isChor ? 'CHOR' : 'POLICE';
  roleBadge.className = `role-badge ${isChor ? 'chor' : 'police'}`;

  const tickets = isChor ? view.tickets.chor : view.tickets.police;
  document.getElementById('hud-tickets').textContent = `Auto: ${tickets.auto} | Bus: ${tickets.bus}`;

  // Photo button visibility (M4)
  const photoBtn = document.getElementById('btn-view-photo');
  if (mode === 'online' && view.photoRoundsAvailable && view.photoRoundsAvailable.length > 0) {
    photoBtn.classList.remove('hidden');
  } else {
    photoBtn.classList.add('hidden');
  }

  const legalTargets = new Set();
  const controls = document.getElementById('move-controls');
  controls.innerHTML = '';

  if (isChor && view.turn === 'chor') {
    const moves = getLegalChorMoves(view, BHUBANESWAR_GRAPH);
    for (const m of moves) legalTargets.add(m.to);
    document.getElementById('action-hint').textContent =
      'Tap a green spot on the map (or below) to move:';

    // Fake photo selector on photo rounds (if unused)
    if (
      mode === 'online' &&
      CONFIG.PHOTO_ROUNDS.includes(view.round) &&
      !view.fakePhotoUsed
    ) {
      const fakeSelect = document.createElement('select');
      fakeSelect.id = 'fake-photo-select';
      fakeSelect.style.minHeight = '38px';
      fakeSelect.style.marginBottom = '4px';
      const optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = 'Photo Round: Send REAL photo (or pick Fake Spot)';
      fakeSelect.appendChild(optNone);
      // Populate with all non-police spots; validated against chosen destination
      const policeSpots = new Set(view.policePieces.map((p) => p.spotId));
      for (const s of BHUBANESWAR_GRAPH.spots) {
        if (policeSpots.has(s.id)) continue;
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = `Fake Photo: ${s.name}`;
        fakeSelect.appendChild(opt);
      }
      fakeSelect.value = pendingFakeSpotId || '';
      fakeSelect.addEventListener('change', () => {
        pendingFakeSpotId = fakeSelect.value || null;
      });
      controls.appendChild(fakeSelect);
    }

    for (const m of moves) {
      const btn = document.createElement('button');
      btn.className = 'move-btn';
      const s = spotById.get(m.to);
      btn.textContent = `${s.name} (${m.transport.toUpperCase()})`;
      btn.addEventListener('click', () => executeChorMove(m));
      controls.appendChild(btn);
    }
  } else if (!isChor && view.turn === 'police') {
    const myPieces = view.policePieces.filter(
      (p) => p.ownerPlayerId === view.myPlayerId && !p.movedThisTurn
    );
    if (!selectedPieceId || !myPieces.some((p) => p.id === selectedPieceId)) {
      selectedPieceId = myPieces[0]?.id || null;
    }
    if (myPieces.length > 1) {
      for (const p of myPieces) {
        const pBtn = document.createElement('button');
        pBtn.className = `move-btn ${p.id === selectedPieceId ? 'selected' : ''}`;
        pBtn.textContent = `Select ${p.id.replace('police_', 'P')}`;
        pBtn.addEventListener('click', () => {
          selectedPieceId = p.id;
          renderCurrentGame();
        });
        controls.appendChild(pBtn);
      }
    }
    if (selectedPieceId) {
      const moves = getLegalPoliceMoves(view, BHUBANESWAR_GRAPH, selectedPieceId);
      for (const m of moves) legalTargets.add(m.to);
      document.getElementById('action-hint').textContent =
        `Moving ${selectedPieceId.replace('police_', 'P')}: tap a green spot to move.`;
      for (const m of moves) {
        const btn = document.createElement('button');
        btn.className = 'move-btn';
        const s = spotById.get(m.to);
        btn.textContent = `${s.name} (${m.transport.toUpperCase()})`;
        btn.addEventListener('click', () => executePoliceMove(selectedPieceId, m));
        controls.appendChild(btn);
      }
    } else {
      document.getElementById('action-hint').textContent = 'Waiting for other Police teammates...';
    }
  } else {
    document.getElementById('action-hint').textContent =
      view.turn === 'chor' ? 'Waiting for Chor to move...' : 'Waiting for Police to move...';
  }

  mapBoard.update(view, legalTargets);
}

function handleSpotClick(spotId) {
  const view = getActiveView();
  if (!view || view.status !== 'active') return;
  if (view.myRole === 'chor' && view.turn === 'chor') {
    const moves = getLegalChorMoves(view, BHUBANESWAR_GRAPH).filter((m) => m.to === spotId);
    if (moves.length > 0) executeChorMove(moves[0]);
  } else if (view.myRole === 'police' && view.turn === 'police' && selectedPieceId) {
    const moves = getLegalPoliceMoves(view, BHUBANESWAR_GRAPH, selectedPieceId).filter(
      (m) => m.to === spotId
    );
    if (moves.length > 0) executePoliceMove(selectedPieceId, moves[0]);
  }
}

function executeChorMove(move) {
  const moveId = `mv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const fakeSpotId = pendingFakeSpotId || null;
  const fakePhoto = Boolean(fakeSpotId);
  pendingFakeSpotId = null;

  if (mode === 'local') {
    ({ state: localState } = applyChorMove(localState, BHUBANESWAR_GRAPH, {
      playerId: localState.chorPlayerId,
      to: move.to,
      transport: move.transport,
      fakePhoto,
      fakeSpotId,
      moveId,
    }));
    onLocalStateChanged();
  } else {
    socket?.send({
      type: 'chor_move',
      to: move.to,
      transport: move.transport,
      fakePhoto,
      fakeSpotId,
      moveId,
    });
  }
}

function executePoliceMove(pieceId, move) {
  const moveId = `mv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (mode === 'local') {
    ({ state: localState } = applyPoliceMove(localState, BHUBANESWAR_GRAPH, {
      playerId: activeLocalPlayerId,
      pieceId,
      to: move.to,
      transport: move.transport,
      moveId,
    }));
    onLocalStateChanged();
  } else {
    socket?.send({
      type: 'police_move',
      pieceId,
      to: move.to,
      transport: move.transport,
      moveId,
    });
  }
}

function showResult(view) {
  if (timerInterval) clearInterval(timerInterval);
  showScreen('result');
  const title = document.getElementById('result-title');
  const sub = document.getElementById('result-subtitle');
  if (view.status === 'cancelled') {
    title.textContent = 'Match Cancelled';
    sub.textContent = view.cancelReason || 'Match ended early without a winner.';
  } else {
    title.textContent = view.winner === 'police' ? 'Police Win!' : 'Chor Wins!';
    sub.textContent =
      view.winner === 'police'
        ? `Caught or trapped in Round ${view.round}!`
        : `Survived all ${CONFIG.MAX_ROUNDS} rounds!`;
  }

  const list = document.getElementById('result-route-list');
  list.innerHTML = '';
  for (const step of view.chorRoute || []) {
    const li = document.createElement('li');
    const spotName = spotById.get(step.spotId)?.name || step.spotId;
    li.textContent =
      step.round === 0
        ? `Start: ${spotName}`
        : `R${step.round}: ${spotName} (${step.transport || step.moveType})`;
    list.appendChild(li);
  }
}

// Photo modal (M4)
document.getElementById('btn-view-photo').addEventListener('click', () => {
  const view = getActiveView();
  if (!view?.photoRoundsAvailable?.length || !session) return;
  const latest = view.photoRoundsAvailable[view.photoRoundsAvailable.length - 1];
  document.getElementById('photo-modal-title').textContent = `Round ${latest.round} Photo`;
  document.getElementById('photo-modal-img').src =
    `/api/rooms/${encodeURIComponent(session.roomCode)}/photo/${latest.round}?token=${encodeURIComponent(session.token)}&photoId=${encodeURIComponent(latest.photoId)}`;
  document.getElementById('photo-modal').classList.remove('hidden');
});
document.getElementById('btn-close-photo').addEventListener('click', () => {
  document.getElementById('photo-modal').classList.add('hidden');
});

// Log modal
document.getElementById('btn-view-log').addEventListener('click', () => {
  const list = document.getElementById('log-list');
  list.innerHTML = '';
  const view = getActiveView();
  const history = view?.chorTransportHistory || [];
  for (const h of history) {
    const li = document.createElement('li');
    li.textContent = `Round ${h.round}: ${h.transport.toUpperCase()} (${h.moveType})`;
    list.appendChild(li);
  }
  if (history.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'No Chor moves yet.';
    list.appendChild(li);
  }
  document.getElementById('log-modal').classList.remove('hidden');
});
document.getElementById('btn-close-log').addEventListener('click', () => {
  document.getElementById('log-modal').classList.add('hidden');
});

// Start local match & Rematch
document.getElementById('btn-start-local').addEventListener('click', () => {
  const count = Number(document.getElementById('local-player-count').value);
  startLocalMatch(count);
});

document.getElementById('btn-rematch').addEventListener('click', () => {
  if (mode === 'local' && lastPlayers) {
    startLocalMatch(lastPlayers.length, (lastChorIndex + 1) % lastPlayers.length);
  } else if (mode === 'online') {
    socket?.send({ type: 'rematch' });
  }
});

document.getElementById('btn-home').addEventListener('click', () => {
  if (mode === 'online') {
    socket?.close();
    socket = null;
    clearSession();
  }
  showScreen('home');
});

// 3D / Camera / Quality controls (M5)
document.getElementById('btn-toggle-3d').addEventListener('click', (e) => {
  if (!mapBoard) return;
  const topDown = mapBoard.toggleTopDown();
  e.target.textContent = topDown ? '3D' : '2D';
});

document.getElementById('btn-follow-piece').addEventListener('click', () => {
  const view = getActiveView();
  if (mapBoard && view) mapBoard.followPiece(view);
});

document.getElementById('btn-low-quality').addEventListener('click', (e) => {
  if (!mapBoard) return;
  const low = mapBoard.toggleLowQuality();
  e.target.textContent = low ? 'LQ' : 'HQ';
});
