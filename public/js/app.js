import { CONFIG } from '/core/config.js';
import { BHUBANESWAR_GRAPH } from '/core/bhubaneswar-graph.js';
import {
  createMatch,
  getLegalChorMoves,
  getLegalPoliceMoves,
  applyChorMove,
  applyPoliceMove,
  applyTurnTimeout,
  getViewForPlayer,
} from '/core/engine.js';
import { createMap2D } from '/js/map2d.js';
import { createRoom, joinRoom, connectRoomSocket } from '/js/net.js';
import { POLICE_SVG, CHOR_SVG, SKYLINE_SVG } from '/js/assets.js';

const screens = {
  home: document.getElementById('screen-home'),
  create: document.getElementById('screen-create'),
  join: document.getElementById('screen-join'),
  lobby: document.getElementById('screen-lobby'),
  role: document.getElementById('screen-role'),
  game: document.getElementById('screen-game'),
  result: document.getElementById('screen-result'),
  howto: document.getElementById('screen-howto'),
  settings: document.getElementById('screen-settings'),
};

function showScreen(name) {
  for (const [k, el] of Object.entries(screens)) {
    el.classList.toggle('active', k === name);
  }
}

function showAlert(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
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

// Inject skyline art
document.getElementById('home-skyline').innerHTML = SKYLINE_SVG;

// Settings & Web Audio chime
let soundEnabled = true;
let audioCtx = null;
function playChime(freq = 520) {
  if (!soundEnabled) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
  } catch {
    // ignore audio errors
  }
}

document.getElementById('btn-toggle-sound').addEventListener('click', (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? '🔊' : '🔇';
  document.getElementById('set-sound').checked = soundEnabled;
});
document.getElementById('set-sound').addEventListener('change', (e) => {
  soundEnabled = e.target.checked;
  document.getElementById('btn-toggle-sound').textContent = soundEnabled ? '🔊' : '🔇';
});

// Navigation
document.getElementById('btn-play-online').addEventListener('click', () => {
  showAlert('create-error', '');
  showScreen('create');
});
document.getElementById('btn-nav-create').addEventListener('click', () => {
  showAlert('create-error', '');
  showScreen('create');
});
document.getElementById('btn-nav-join').addEventListener('click', () => {
  showAlert('join-error', '');
  showScreen('join');
});
document.getElementById('btn-nav-howto').addEventListener('click', () => showScreen('howto'));
document.getElementById('btn-open-settings').addEventListener('click', () => showScreen('settings'));
document.getElementById('btn-nav-local').addEventListener('click', () => {
  document.getElementById('panel-local').classList.toggle('hidden');
});
for (const btn of document.querySelectorAll('.back-home')) {
  btn.addEventListener('click', () => showScreen('home'));
}

// Create Room capacity selector
let selectedCapacity = 4;
for (const btn of document.querySelectorAll('.cap-btn')) {
  btn.addEventListener('click', () => {
    selectedCapacity = Number(btn.dataset.cap);
    for (const b of document.querySelectorAll('.cap-btn')) {
      b.classList.toggle('active', b === btn);
    }
  });
}

// Uppercase join code input
const joinCodeInput = document.getElementById('join-room-code');
joinCodeInput.addEventListener('input', () => {
  joinCodeInput.value = joinCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

// Shared game state
let mode = 'online'; // 'local' | 'online'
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
let currentLobby = null;
let roleRevealedForRound0 = false;
let pendingFakeSpotId = null;

const spotById = new Map(BHUBANESWAR_GRAPH.spots.map((s) => [s.id, s]));

function ensureMap() {
  if (!mapBoard) {
    mapBoard = createMap2D('map', BHUBANESWAR_GRAPH, handleSpotClick);
  }
  setTimeout(() => mapBoard.map.resize(), 60);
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
// ONLINE ROOMS (M3 / V2)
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

function showRoleReveal(view) {
  const isChor = view.myRole === 'chor';
  document.getElementById('reveal-role-title').textContent = isChor ? 'You are the CHOR' : 'You are POLICE';
  document.getElementById('reveal-avatar').innerHTML = isChor ? CHOR_SVG : POLICE_SVG;
  document.getElementById('reveal-role-desc').textContent = isChor
    ? 'Escape across Bhubaneswar for 15 rounds. Police only see your transport type and photo clues!'
    : 'Work with your Police team to intercept the Chor or block all their legal moves!';
  showScreen('role');
}

document.getElementById('btn-confirm-role').addEventListener('click', () => {
  roleRevealedForRound0 = true;
  showScreen('game');
  ensureMap();
  startTimerLoop();
  renderCurrentGame();
});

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
        showBanner('Session opened in another tab.', 0);
      } else if (status === 'expired') {
        clearSession();
        showAlert('home-error', 'Room expired or no longer exists.');
        showScreen('home');
      }
    },
    onMessage(msg) {
      if (msg.type === 'lobby') {
        onlineView = null;
        roleRevealedForRound0 = false;
        currentLobby = msg;
        renderLobby(msg);
      } else if (msg.type === 'state') {
        const prevRound = onlineView?.round;
        onlineView = msg.view;
        if (onlineView.status === 'active') {
          if (!roleRevealedForRound0 && onlineView.round === 1 && onlineView.chorTransportHistory.length === 0) {
            playChime(660);
            showRoleReveal(onlineView);
          } else {
            if (prevRound !== onlineView.round) playChime(520);
            roleRevealedForRound0 = true;
            showScreen('game');
            ensureMap();
            startTimerLoop();
            renderCurrentGame();
          }
        } else {
          showResult(onlineView);
        }
      } else if (msg.type === 'error') {
        showBanner(msg.message || 'Action rejected', 4000);
      }
    },
  });
}

function renderLobby(lobby) {
  showScreen('lobby');
  const cap = lobby.capacity || CONFIG.MAX_PLAYERS;
  document.getElementById('lobby-room-code').textContent = lobby.roomCode;
  document.getElementById('lobby-count').textContent = `${lobby.players.length} / ${cap} Players`;

  const slotsEl = document.getElementById('lobby-slots');
  slotsEl.innerHTML = '';
  slotsEl.style.gridTemplateColumns = `repeat(${cap}, 1fr)`;

  let amHost = false;
  for (let i = 0; i < cap; i++) {
    const p = lobby.players[i];
    const card = document.createElement('div');
    card.className = `slot-card ${p ? 'filled' : ''}`;
    if (p) {
      if (p.id === lobby.myPlayerId && p.isHost) amHost = true;
      const avatar = document.createElement('div');
      avatar.className = 'slot-avatar';
      avatar.innerHTML = POLICE_SVG;
      const nameEl = document.createElement('div');
      nameEl.className = 'slot-name';
      nameEl.textContent = p.name;
      const badgeEl = document.createElement('div');
      badgeEl.className = 'slot-badge';
      const tags = [];
      if (p.isHost) tags.push('👑 Host');
      if (p.id === lobby.myPlayerId) tags.push('You');
      if (!p.connected) tags.push('Offline');
      badgeEl.textContent = tags.join(' • ') || 'Ready';
      card.append(avatar, nameEl, badgeEl);
    } else {
      card.innerHTML = `<div style="font-size:20px;color:var(--muted)">+</div><div class="slot-name" style="color:var(--muted)">Waiting...</div>`;
    }
    slotsEl.appendChild(card);
  }

  const canStart = lobby.players.length >= CONFIG.MIN_PLAYERS;
  const startBtn = document.getElementById('btn-start-online');
  const hint = document.getElementById('lobby-hint');
  const waitMsg = document.getElementById('lobby-wait-msg');

  waitMsg.textContent = canStart ? 'Ready to start!' : 'Waiting for players to join...';
  if (amHost) {
    startBtn.classList.remove('hidden');
    startBtn.disabled = !canStart;
    hint.textContent = canStart ? 'All set! Tap Start Match.' : `Need at least ${CONFIG.MIN_PLAYERS} players to start`;
  } else {
    startBtn.classList.add('hidden');
    hint.textContent = 'Waiting for host to start the match...';
  }
}

// Lobby Copy & Share
function showCopyFeedback(text) {
  const fb = document.getElementById('copy-feedback');
  fb.textContent = text;
  fb.classList.remove('hidden');
  setTimeout(() => fb.classList.add('hidden'), 2000);
}

document.getElementById('btn-copy-code').addEventListener('click', async () => {
  const code = currentLobby?.roomCode;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    showCopyFeedback(`Copied ${code}!`);
  } catch {
    showCopyFeedback(`Code: ${code}`);
  }
});

async function shareInvite() {
  const code = currentLobby?.roomCode;
  if (!code) return;
  const inviteUrl = `${location.origin}/?join=${code}`;
  const text = `Join my CHOR DHARA match in Bhubaneswar! Room Code: ${code} — ${inviteUrl}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'CHOR DHARA Invite', text, url: inviteUrl });
      return;
    } catch {
      // fallback to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showCopyFeedback('Invite link copied!');
  } catch {
    showCopyFeedback(`Share code: ${code}`);
  }
}
document.getElementById('btn-share-invite').addEventListener('click', shareInvite);
document.getElementById('btn-invite-friends').addEventListener('click', shareInvite);

// Create & Join submits
const btnCreateSubmit = document.getElementById('btn-create-submit');
btnCreateSubmit.addEventListener('click', async () => {
  showAlert('create-error', '');
  const nickname = document.getElementById('create-nickname').value;
  const isPrivate = document.getElementById('create-private').checked;
  btnCreateSubmit.disabled = true;
  btnCreateSubmit.textContent = 'Creating...';
  try {
    const res = await createRoom(nickname, { capacity: selectedCapacity, isPrivate });
    connectOnline(res);
  } catch (err) {
    showAlert('create-error', err.message);
  } finally {
    btnCreateSubmit.disabled = false;
    btnCreateSubmit.textContent = 'Create Room';
  }
});

const btnJoinSubmit = document.getElementById('btn-join-submit');
btnJoinSubmit.addEventListener('click', async () => {
  showAlert('join-error', '');
  const nickname = document.getElementById('join-nickname').value;
  const code = joinCodeInput.value.trim().toUpperCase();
  if (code.length !== CONFIG.ROOM_CODE_LENGTH) {
    showAlert('join-error', 'Invalid code: must be 6 characters.');
    return;
  }
  btnJoinSubmit.disabled = true;
  btnJoinSubmit.textContent = 'Joining...';
  try {
    const res = await joinRoom(code, nickname);
    connectOnline(res);
  } catch (err) {
    showAlert('join-error', err.message);
  } finally {
    btnJoinSubmit.disabled = false;
    btnJoinSubmit.textContent = 'Join Room';
  }
});

document.getElementById('btn-start-online').addEventListener('click', () => {
  socket?.send({ type: 'start_match' });
});

document.getElementById('btn-leave-lobby').addEventListener('click', () => {
  socket?.send({ type: 'room:leave' });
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
  document.getElementById('chip-auto').textContent = `AUTO ${tickets.auto}`;
  document.getElementById('chip-bus').textContent = `BUS ${tickets.bus}`;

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

    if (mode === 'online' && CONFIG.PHOTO_ROUNDS.includes(view.round) && !view.fakePhotoUsed) {
      const fakeSelect = document.createElement('select');
      fakeSelect.id = 'fake-photo-select';
      const optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = 'Photo Round: Send REAL photo (or pick Fake Spot)';
      fakeSelect.appendChild(optNone);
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
  playChime(580);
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
  playChime(500);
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
  const avatar = document.getElementById('result-avatar');

  if (view.status === 'cancelled') {
    title.textContent = 'Match Cancelled';
    sub.textContent = view.cancelReason || 'Match ended early without a winner.';
    avatar.innerHTML = '';
  } else {
    title.textContent = view.winner === 'police' ? 'Police Win!' : 'Chor Wins!';
    sub.textContent =
      view.winner === 'police'
        ? `Caught or trapped in Round ${view.round}!`
        : `Survived all ${CONFIG.MAX_ROUNDS} rounds!`;
    avatar.innerHTML = view.winner === 'police' ? POLICE_SVG : CHOR_SVG;
  }

  document.getElementById('stat-rounds').textContent = String(view.round);
  document.getElementById('stat-role').textContent = view.myRole === 'chor' ? 'Chor' : 'Police';
  document.getElementById('stat-players').textContent = String((view.players || []).length);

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

// Photo & Log modals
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
    roleRevealedForRound0 = false;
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

// Map & 3D controls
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

document.getElementById('btn-zoom-in').addEventListener('click', () => mapBoard?.map?.zoomIn());
document.getElementById('btn-zoom-out').addEventListener('click', () => mapBoard?.map?.zoomOut());
document.getElementById('btn-recenter').addEventListener('click', () => {
  mapBoard?.map?.easeTo({ center: [85.833, 20.274], zoom: 13.0, pitch: 50, bearing: -15 });
});

// URL invite (?join=XXXXXX) or sessionStorage auto-rejoin
const params = new URLSearchParams(location.search);
const joinParam = params.get('join');
if (joinParam) {
  joinCodeInput.value = joinParam.toUpperCase().slice(0, 6);
  showScreen('join');
} else {
  try {
    const saved = sessionStorage.getItem('chor_dhara_session');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.roomCode && parsed?.token) {
        connectOnline(parsed);
      }
    }
  } catch {
    // ignore
  }
}
