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
// Default show local for M2
panelLocal.classList.remove('hidden');

// Game state (local pass-and-play for M2)
let mode = 'local'; // 'local' | 'online'
let localState = null;
let lastPlayers = null;
let lastChorIndex = 0;
let activeLocalPlayerId = null;
let selectedPieceId = null;
let mapBoard = null;
let timerInterval = null;
let awaitingHandoff = false;

const spotById = new Map(BHUBANESWAR_GRAPH.spots.map((s) => [s.id, s]));

function ensureMap() {
  if (!mapBoard) {
    mapBoard = createMap2D('map', BHUBANESWAR_GRAPH, handleSpotClick);
  }
  setTimeout(() => mapBoard.map.resize(), 50);
}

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
  renderLocalGame();
});

function startTimerLoop() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (mode !== 'local' || !localState || localState.status !== 'active') return;
    const rem = Math.max(0, Math.ceil((localState.deadlineAt - Date.now()) / 1000));
    document.getElementById('hud-timer').textContent = `${rem}s`;
    if (rem <= 0 && !awaitingHandoff) {
      localState = applyTurnTimeout(localState, BHUBANESWAR_GRAPH, { now: Date.now() });
      onLocalStateChanged();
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
    renderLocalGame();
  }
}

function renderLocalGame() {
  if (!localState || awaitingHandoff) return;
  const view = getViewForPlayer(localState, activeLocalPlayerId);
  const isChor = view.myRole === 'chor';

  document.getElementById('hud-round').textContent = `${view.round} / ${CONFIG.MAX_ROUNDS}`;
  document.getElementById('hud-turn').textContent = view.turn === 'chor' ? 'CHOR' : 'POLICE';

  const roleBadge = document.getElementById('hud-role-badge');
  roleBadge.textContent = isChor ? 'CHOR' : 'POLICE';
  roleBadge.className = `role-badge ${isChor ? 'chor' : 'police'}`;

  const tickets = isChor ? view.tickets.chor : view.tickets.police;
  document.getElementById('hud-tickets').textContent = `Auto: ${tickets.auto} | Bus: ${tickets.bus}`;

  // Legal targets
  const legalTargets = new Set();
  const controls = document.getElementById('move-controls');
  controls.innerHTML = '';

  if (isChor && view.turn === 'chor') {
    const moves = getLegalChorMoves(localState, BHUBANESWAR_GRAPH);
    for (const m of moves) legalTargets.add(m.to);
    document.getElementById('action-hint').textContent =
      'Tap a green spot on the map (or below) to move:';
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
      (p) => p.ownerPlayerId === activeLocalPlayerId && !p.movedThisTurn
    );
    if (!selectedPieceId && myPieces.length > 0) {
      selectedPieceId = myPieces[0].id;
    }
    if (myPieces.length > 1) {
      for (const p of myPieces) {
        const pBtn = document.createElement('button');
        pBtn.className = `move-btn ${p.id === selectedPieceId ? 'selected' : ''}`;
        pBtn.textContent = `Select ${p.id.replace('police_', 'P')}`;
        pBtn.addEventListener('click', () => {
          selectedPieceId = p.id;
          renderLocalGame();
        });
        controls.appendChild(pBtn);
      }
    }
    if (selectedPieceId) {
      const moves = getLegalPoliceMoves(localState, BHUBANESWAR_GRAPH, selectedPieceId);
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
    }
  }

  mapBoard.update(view, legalTargets);
}

function handleSpotClick(spotId) {
  if (mode !== 'local' || !localState || localState.status !== 'active' || awaitingHandoff) return;
  if (localState.turn === 'chor' && activeLocalPlayerId === localState.chorPlayerId) {
    const moves = getLegalChorMoves(localState, BHUBANESWAR_GRAPH).filter((m) => m.to === spotId);
    if (moves.length > 0) executeChorMove(moves[0]);
  } else if (localState.turn === 'police' && selectedPieceId) {
    const moves = getLegalPoliceMoves(localState, BHUBANESWAR_GRAPH, selectedPieceId).filter(
      (m) => m.to === spotId
    );
    if (moves.length > 0) executePoliceMove(selectedPieceId, moves[0]);
  }
}

function executeChorMove(move) {
  ({ state: localState } = applyChorMove(localState, BHUBANESWAR_GRAPH, {
    playerId: localState.chorPlayerId,
    to: move.to,
    transport: move.transport,
    moveId: `local_${Date.now()}_${Math.random()}`,
  }));
  onLocalStateChanged();
}

function executePoliceMove(pieceId, move) {
  ({ state: localState } = applyPoliceMove(localState, BHUBANESWAR_GRAPH, {
    playerId: activeLocalPlayerId,
    pieceId,
    to: move.to,
    transport: move.transport,
    moveId: `local_${Date.now()}_${Math.random()}`,
  }));
  onLocalStateChanged();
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

// Log modal
document.getElementById('btn-view-log').addEventListener('click', () => {
  const list = document.getElementById('log-list');
  list.innerHTML = '';
  const history = localState?.chorTransportHistory || [];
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
  }
});

document.getElementById('btn-home').addEventListener('click', () => {
  showScreen('home');
});
