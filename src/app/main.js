import { POLICE_SVG, CHOR_SVG, SKYLINE_SVG } from '../../public/js/assets.js';
import { GAME_CONFIG } from '../game/config/game-config.js';
import { createGameClient } from '../game/engine/game-client.js';
import { LEVEL_DATA } from '../game/level/bhubaneswar-level.js';
import { createInputController } from '../game/input/controls.js';
import { createV3Room, joinV3Room, connectSeat, reconnectRoom } from '../network/colyseus-client.js';
import { createPlatformAdapter } from './platform.js';
import { loadGraphicsSettings, saveGraphicsSettings } from '../game/graphics/quality-manager.js';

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

let currentScreen = 'home';
let previousScreen = 'home';

function showScreen(name) {
  previousScreen = currentScreen;
  currentScreen = name;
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

function showBanner(msg, durationMs = 3500) {
  const el = document.getElementById('status-banner');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (durationMs > 0) setTimeout(() => el.classList.add('hidden'), durationMs);
}

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

// Skyline SVG
document.getElementById('home-skyline').innerHTML = SKYLINE_SVG;

// Audio
let soundEnabled = true;
let audioCtx = null;
function playChime(freq = 560) {
  if (!soundEnabled) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.14);
  } catch {
    // ignore
  }
}

// Platform adapter (Browser + Capacitor Android)
const platform = createPlatformAdapter({
  onBackButton() {
    if (currentScreen === 'game') {
      document.getElementById('pause-modal').classList.toggle('hidden');
    } else if (currentScreen !== 'home' && currentScreen !== 'lobby') {
      showScreen('home');
    }
  },
  onPause() {
    if (currentScreen === 'game') {
      document.getElementById('pause-modal').classList.remove('hidden');
    }
  },
});

// Sound & Settings
document.getElementById('btn-toggle-sound').addEventListener('click', (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? '🔊' : '🔇';
  document.getElementById('set-sound').checked = soundEnabled;
  gameClient?.setSoundEnabled?.(soundEnabled);
});
document.getElementById('set-sound').addEventListener('change', (e) => {
  soundEnabled = e.target.checked;
  document.getElementById('btn-toggle-sound').textContent = soundEnabled ? '🔊' : '🔇';
  gameClient?.setSoundEnabled?.(soundEnabled);
});
document.getElementById('set-quality').addEventListener('change', (e) => {
  gameClient?.setQualityPreset(e.target.value);
  syncGfxPanelUI(gameClient?.getGraphicsSettings?.() || { ...pendingGfx, quality: e.target.value });
});
document.getElementById('set-left-handed').addEventListener('change', (e) => {
  document.getElementById('screen-game').classList.toggle('left-handed', e.target.checked);
});
document.getElementById('btn-settings-back').addEventListener('click', () => {
  showScreen(previousScreen === 'game' ? 'game' : 'home');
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
for (const btn of document.querySelectorAll('.back-home')) {
  btn.addEventListener('click', () => showScreen('home'));
}

// Capacity pills
let selectedCapacity = 4;
for (const btn of document.querySelectorAll('.cap-btn')) {
  btn.addEventListener('click', () => {
    selectedCapacity = Number(btn.dataset.cap);
    for (const b of document.querySelectorAll('.cap-btn')) b.classList.toggle('active', b === btn);
  });
}

const joinCodeInput = document.getElementById('join-room-code');
joinCodeInput.addEventListener('input', () => {
  joinCodeInput.value = joinCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

// 3D Input & Engine initialization
const inputController = createInputController({
  joystickZone: document.getElementById('joystick-zone'),
  joystickKnob: document.getElementById('joystick-knob'),
  cameraDragZone: document.getElementById('camera-drag-zone'),
  buttons: {
    jump: document.getElementById('btn-jump'),
    sprint: document.getElementById('btn-sprint'),
    crouch: document.getElementById('btn-crouch'),
    slide: document.getElementById('btn-slide'),
    capture: document.getElementById('btn-capture'),
    drive: document.getElementById('btn-drive'),
  },
  driveButtons: {
    up: document.getElementById('btn-drive-up'),
    down: document.getElementById('btn-drive-down'),
    left: document.getElementById('btn-drive-left'),
    right: document.getElementById('btn-drive-right'),
  },
});

let gameClient = null;
let currentRoom = null;
let myRole = 'police';
let pendingSpawn = null;
let lastMatchId = null;

async function ensureGameClient() {
  if (gameClient) return gameClient;
  gameClient = await createGameClient({
    canvasContainer: document.getElementById('canvas-container'),
    inputController,
    onSendInput(input) {
      currentRoom?.send('player:input', input);
    },
    onToggleDrive() {
      currentRoom?.send('vehicle:toggle');
    },
    onHudUpdate(info) {
      document.getElementById('stamina-fill').style.width = `${Math.round(info.stamina)}%`;
      document.getElementById('hud-fps').textContent = `${info.fps} FPS`;
      if (info.timeRemaining !== undefined) {
        document.getElementById('hud-timer').textContent = formatTimer(info.timeRemaining);
      }
      const driveBtn = document.getElementById('btn-drive');
      const touchActionsEl = driveBtn?.closest('.touch-actions');
      const driveLbl = document.getElementById('btn-drive-label');
      const drivePadL = document.getElementById('drive-pad-left');
      const drivePadR = document.getElementById('drive-pad-right');
      const joyZone = document.getElementById('joystick-zone');
      const onFootBtns = document.querySelectorAll('.onfoot-only');

      if (info.isDriving) {
        driveBtn.classList.remove('hidden');
        touchActionsEl?.classList.add('driving-mode');
        if (driveLbl) driveLbl.textContent = 'EXIT';
        drivePadL?.classList.remove('hidden');
        drivePadR?.classList.remove('hidden');
        joyZone?.classList.add('hidden');
        onFootBtns.forEach((b) => b.classList.add('hidden'));
      } else {
        touchActionsEl?.classList.remove('driving-mode');
        drivePadL?.classList.add('hidden');
        drivePadR?.classList.add('hidden');
        joyZone?.classList.remove('hidden');
        onFootBtns.forEach((b) => b.classList.remove('hidden'));
        if (info.nearVehicleType) {
          driveBtn.classList.remove('hidden');
          const labelMap = {
            ama_bus: 'DRIVE AMA BUS',
            suv: 'DRIVE SUV',
            bike: 'RIDE BIKE',
            auto: 'DRIVE AUTO',
            auto_black: 'DRIVE AUTO',
            car: 'DRIVE CAR',
          };
          if (driveLbl) driveLbl.textContent = labelMap[info.nearVehicleType] || 'DRIVE';
        } else {
          driveBtn.classList.add('hidden');
        }
      }

      if (info.playerPos) {
        lastKnownPlayer = info.playerPos;
        if (fullMapModal && !fullMapModal.classList.contains('hidden')) {
          drawFullOsmMap();
        }
      }
      const mm = document.getElementById('gta-minimap');
      if (mm && info.playerPos) {
        const ctx = mm.getContext('2d');
        const r = 56;
        ctx.clearRect(0, 0, 112, 112);
        ctx.save();
        ctx.beginPath();
        ctx.arc(r, r, r - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, 112, 112);
        const scale = 0.28;
        const toMx = (wx) => r + (wx - info.playerPos.x) * scale;
        const toMz = (wz) => r + (wz - info.playerPos.z) * scale;
        // Real OpenStreetMap NH-16 Highway roads (Khandagiri <-> Baramunda <-> Fire Station)
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (const road of LEVEL_DATA.roads) {
          if (!road.points || road.points.length < 2) continue;
          ctx.moveTo(toMx(road.points[0].x), toMz(road.points[0].z));
          for (let i = 1; i < road.points.length; i++) {
            ctx.lineTo(toMx(road.points[i].x), toMz(road.points[i].z));
          }
        }
        // Baramunda Service Road + South U-Turn Loop
        ctx.moveTo(toMx(-58), toMz(0));
        ctx.lineTo(toMx(89), toMz(0));
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(toMx(89), toMz(0), 4, 0, Math.PI * 2);
        ctx.fillStyle = '#64748b';
        ctx.fill();
        // Vehicle blips
        for (const v of info.minimapVehicles || []) {
          ctx.fillStyle = v.type === 'ama_bus' ? '#22c55e' : v.type === 'suv' ? '#ef4444' : '#facc15';
          ctx.beginPath();
          ctx.arc(toMx(v.x), toMz(v.z), 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Player heading arrow at center
        ctx.translate(r, r);
        ctx.rotate(-info.playerPos.yaw);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const capWrap = document.getElementById('capture-wrap');
      const capBtn = document.getElementById('btn-capture');
      const capHint = document.getElementById('capture-hint');
      const capFill = document.getElementById('capture-progress-fill');
      if (myRole === 'police' && !info.isDriving) {
        capWrap.classList.remove('hidden');
        capBtn.disabled = !info.captureInRange;
        const pct = Math.round((info.captureProgress || 0) * 100);
        capFill.style.width = `${pct}%`;
        if (pct > 0) {
          capHint.textContent = `CAPTURING... ${pct}%`;
        } else if (info.captureInRange) {
          capHint.textContent = 'IN RANGE — HOLD TO CAPTURE!';
        } else {
          capHint.textContent = 'Move closer to capture';
        }
      } else {
        capWrap.classList.add('hidden');
      }
    },
    onLocalResult(res) {
      showResult({
        winner: res.winner,
        endReason: res.reason,
        timeRemaining: res.timeRemaining,
        playerCount: 2,
      });
    },
  });
  gameClient.setSoundEnabled?.(soundEnabled);
  gameClient.setGraphicsSettings?.(pendingGfx);
  syncGfxPanelUI(gameClient.getGraphicsSettings?.() || pendingGfx);
  return gameClient;
}

// Practice (BOT) offline mode (M1/M2 QA)
document.getElementById('btn-start-solo-bot').addEventListener('click', async () => {
  currentRoom = null;
  myRole = 'police';
  showScreen('game');
  const client = await ensureGameClient();
  document.getElementById('hud-role-badge').textContent = 'POLICE (BOT QA)';
  document.getElementById('hud-role-badge').className = 'role-badge police';
  document.getElementById('capture-wrap').classList.remove('hidden');
  client.startMatch({
    role: 'police',
    spawn: LEVEL_DATA.spawns.police[0],
    sessionId: 'local',
    isLocalBotMode: true,
  });
});

// ========================
// COLYSEUS ROOM LIFECYCLE
// ========================
function saveReconnectionToken(token) {
  try {
    sessionStorage.setItem('chor_dhara_v3_recon', token);
  } catch {
    // ignore
  }
}

function clearReconnectionToken() {
  try {
    sessionStorage.removeItem('chor_dhara_v3_recon');
  } catch {
    // ignore
  }
}

function attachRoomListeners(room) {
  currentRoom = room;
  saveReconnectionToken(room.reconnectionToken);

  room.onMessage('role:assigned', ({ role, spawn, matchId }) => {
    myRole = role;
    pendingSpawn = spawn;
    if (lastMatchId !== matchId) {
      lastMatchId = matchId;
      playChime(660);
      document.getElementById('reveal-role-title').textContent =
        role === 'chor' ? 'You are the CHOR' : 'You are POLICE';
      document.getElementById('reveal-avatar').innerHTML = role === 'chor' ? CHOR_SVG : POLICE_SVG;
      document.getElementById('reveal-role-desc').textContent =
        role === 'chor'
          ? 'Escape through the Bhubaneswar streets! Survive 5 minutes without getting caught.'
          : 'Hunt down the Chor! Get within 2.35m with clear line-of-sight and tap CAPTURE.';
      showScreen('role');
    }
  });

  room.onMessage('self:state', (s) => {
    gameClient?.applyServerSelfState(s);
  });

  room.onMessage('chor:sight', (data) => {
    gameClient?.applyChorSight(data);
  });

  room.onMessage('capture:rejected', ({ reason }) => {
    showBanner(`Capture failed: ${reason.replace(/_/g, ' ')}`, 1500);
  });

  room.onMessage('error', ({ message }) => {
    showBanner(message || 'Server error', 3000);
  });

  room.onStateChange((state) => {
    if (state.status === 'waiting') {
      renderLobby(state, room.sessionId);
    } else if (state.status === 'active') {
      document.getElementById('hud-timer').textContent = formatTimer(state.timeRemaining);
      gameClient?.syncRemotePlayers(state.players);
      gameClient?.syncVehicles(state.vehicles);
    } else if (state.status === 'completed' || state.status === 'cancelled') {
      gameClient?.stop();
      clearReconnectionToken();
      showResult({
        winner: state.winner,
        endReason: state.endReason,
        timeRemaining: state.timeRemaining,
        playerCount: state.players.size,
      });
    }
  });

  room.onLeave((code) => {
    if (code === 1000) return;
    showBanner('Disconnected from server...', 0);
  });
}

document.getElementById('btn-confirm-role').addEventListener('click', async () => {
  showScreen('game');
  const client = await ensureGameClient();
  document.getElementById('hud-role-badge').textContent = myRole === 'chor' ? 'CHOR' : 'POLICE';
  document.getElementById('hud-role-badge').className = `role-badge ${myRole}`;
  document.getElementById('capture-wrap').classList.toggle('hidden', myRole !== 'police');
  client.startMatch({
    role: myRole,
    spawn: pendingSpawn || LEVEL_DATA.spawns.police[0],
    sessionId: currentRoom?.sessionId,
    isLocalBotMode: false,
  });
});

function renderLobby(state, mySid) {
  showScreen('lobby');
  document.getElementById('lobby-room-code').textContent = state.roomCode;
  document.getElementById('lobby-count').textContent = `${state.players.size} / ${state.capacity} Players`;

  const slotsEl = document.getElementById('lobby-slots');
  slotsEl.innerHTML = '';
  slotsEl.style.gridTemplateColumns = `repeat(${state.capacity}, 1fr)`;

  const playersArr = [];
  state.players.forEach((p, sid) => playersArr.push({ ...p, sid }));

  for (let i = 0; i < state.capacity; i++) {
    const p = playersArr[i];
    const card = document.createElement('div');
    card.className = `slot-card ${p ? 'filled' : ''}`;
    if (p) {
      const avatar = document.createElement('div');
      avatar.className = 'slot-avatar';
      avatar.innerHTML = POLICE_SVG;
      const nameEl = document.createElement('div');
      nameEl.className = 'slot-name';
      nameEl.textContent = p.nickname;
      const badgeEl = document.createElement('div');
      badgeEl.className = 'slot-badge';
      const tags = [];
      if (p.isHost) tags.push('👑 Host');
      if (p.sid === mySid) tags.push('You');
      if (!p.connected) tags.push('Offline');
      badgeEl.textContent = tags.join(' • ') || 'Ready';
      card.append(avatar, nameEl, badgeEl);
    } else {
      card.innerHTML = `<div style="font-size:20px;color:var(--muted)">+</div><div class="slot-name" style="color:var(--muted)">Waiting...</div>`;
    }
    slotsEl.appendChild(card);
  }

  const amHost = state.hostSessionId === mySid;
  const canStart = state.players.size >= GAME_CONFIG.MIN_PLAYERS;
  const startBtn = document.getElementById('btn-start-online');
  const hint = document.getElementById('lobby-hint');
  document.getElementById('lobby-wait-msg').textContent = canStart ? 'Ready to start!' : 'Waiting for players...';

  if (amHost) {
    startBtn.classList.remove('hidden');
    startBtn.disabled = !canStart;
    hint.textContent = canStart ? 'Tap Start Match to begin 3D chase!' : `Need at least ${GAME_CONFIG.MIN_PLAYERS} players`;
  } else {
    startBtn.classList.add('hidden');
    hint.textContent = 'Waiting for host to start the match...';
  }
}

// Create & Join
const btnCreate = document.getElementById('btn-create-submit');
btnCreate.addEventListener('click', async () => {
  showAlert('create-error', '');
  btnCreate.disabled = true;
  btnCreate.textContent = 'Creating...';
  try {
    const res = await createV3Room({
      nickname: document.getElementById('create-nickname').value,
      capacity: selectedCapacity,
      isPrivate: document.getElementById('create-private').checked,
    });
    const room = await connectSeat(res.seatReservation);
    attachRoomListeners(room);
  } catch (err) {
    showAlert('create-error', err.message);
  } finally {
    btnCreate.disabled = false;
    btnCreate.textContent = 'Create Room';
  }
});

const btnJoin = document.getElementById('btn-join-submit');
btnJoin.addEventListener('click', async () => {
  showAlert('join-error', '');
  const code = joinCodeInput.value.trim().toUpperCase();
  if (code.length !== GAME_CONFIG.ROOM_CODE_LENGTH) {
    showAlert('join-error', 'Invalid code: must be 6 characters.');
    return;
  }
  btnJoin.disabled = true;
  btnJoin.textContent = 'Joining...';
  try {
    const res = await joinV3Room({
      roomCode: code,
      nickname: document.getElementById('join-nickname').value,
    });
    const room = await connectSeat(res.seatReservation);
    attachRoomListeners(room);
  } catch (err) {
    showAlert('join-error', err.message);
  } finally {
    btnJoin.disabled = false;
    btnJoin.textContent = 'Join Room';
  }
});

// Lobby controls
function showCopyFeedback(msg) {
  const el = document.getElementById('copy-feedback');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2000);
}

document.getElementById('btn-copy-code').addEventListener('click', async () => {
  const code = currentRoom?.state?.roomCode;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    showCopyFeedback(`Copied ${code}!`);
  } catch {
    showCopyFeedback(`Code: ${code}`);
  }
});

async function shareInvite() {
  const code = currentRoom?.state?.roomCode;
  if (!code) return;
  const url = `${location.origin}/?join=${code}`;
  const text = `Join my CHOR DHARA 3D match! Code: ${code} — ${url}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'CHOR DHARA V3', text, url });
      return;
    } catch {
      // fallback
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    showCopyFeedback('Invite copied!');
  } catch {
    showCopyFeedback(`Code: ${code}`);
  }
}
document.getElementById('btn-share-invite').addEventListener('click', shareInvite);
document.getElementById('btn-invite-friends').addEventListener('click', shareInvite);

document.getElementById('btn-start-online').addEventListener('click', () => {
  currentRoom?.send('room:start');
});

document.getElementById('btn-leave-lobby').addEventListener('click', () => {
  currentRoom?.leave(true);
  currentRoom = null;
  clearReconnectionToken();
  showScreen('home');
});

// Pause modal
document.getElementById('btn-pause').addEventListener('click', () => {
  document.getElementById('pause-modal').classList.remove('hidden');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  document.getElementById('pause-modal').classList.add('hidden');
});
document.getElementById('btn-pause-settings').addEventListener('click', () => {
  document.getElementById('pause-modal').classList.add('hidden');
  showScreen('settings');
});
document.getElementById('btn-quit-match').addEventListener('click', () => {
  document.getElementById('pause-modal').classList.add('hidden');
  gameClient?.stop();
  currentRoom?.leave(true);
  currentRoom = null;
  clearReconnectionToken();
  showScreen('home');
});

// Results & Rematch
function showResult({ winner, endReason, timeRemaining, playerCount }) {
  playChime(winner === myRole ? 780 : 320);
  platform.vibrate(40);
  showScreen('result');
  const title = document.getElementById('result-title');
  const sub = document.getElementById('result-subtitle');
  const avatar = document.getElementById('result-avatar');

  if (!winner) {
    title.textContent = 'Match Cancelled';
    sub.textContent = endReason || 'Chor disconnected.';
    avatar.innerHTML = '';
  } else {
    title.textContent = winner === 'police' ? 'Police Win!' : 'Chor Wins!';
    sub.textContent =
      winner === 'police' ? 'Chor was captured in Bhubaneswar!' : 'Chor escaped until time expired!';
    avatar.innerHTML = winner === 'police' ? POLICE_SVG : CHOR_SVG;
  }

  document.getElementById('stat-role').textContent = myRole === 'chor' ? 'Chor' : 'Police';
  document.getElementById('stat-time').textContent = formatTimer(timeRemaining);
  document.getElementById('stat-players').textContent = String(playerCount);
}

document.getElementById('btn-rematch').addEventListener('click', () => {
  if (currentRoom) {
    lastMatchId = null;
    currentRoom.send('room:rematch');
  } else {
    document.getElementById('btn-start-solo-bot').click();
  }
});

document.getElementById('btn-home').addEventListener('click', () => {
  gameClient?.stop();
  currentRoom?.leave(true);
  currentRoom = null;
  clearReconnectionToken();
  showScreen('home');
});

// URL invite or auto-reconnect
const params = new URLSearchParams(location.search);
const joinParam = params.get('join');
if (joinParam) {
  joinCodeInput.value = joinParam.toUpperCase().slice(0, 6);
  showScreen('join');
} else {
  const recon = sessionStorage.getItem('chor_dhara_v3_recon');
  if (recon) {
    reconnectRoom(recon)
      .then((room) => attachRoomListeners(room))
      .catch(() => clearReconnectionToken());
  }
}

// Mobile Landscape Rotate Overlay + Chrome Fullscreen
const rotateOverlay = document.getElementById('rotate-overlay');
const gameScreenEl = document.getElementById('screen-game');

function isMobileTouchViewport() {
  return navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth < 900;
}

let rotateDismissed = false;
function updateRotateOverlay() {
  if (!rotateOverlay || !gameScreenEl) return;
  const inGame = gameScreenEl.classList.contains('active');
  const isPortrait = window.innerHeight > window.innerWidth;
  if (inGame && isPortrait && !rotateDismissed && isMobileTouchViewport()) {
    rotateOverlay.classList.remove('hidden');
  } else {
    rotateOverlay.classList.add('hidden');
  }
}

async function enterLandscapeFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // Browser may require direct gesture or disallow fullscreen
  }
  try {
    if (screen.orientation?.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // iOS Safari / desktop may not support orientation.lock
  }
  updateRotateOverlay();
}

document.getElementById('btn-go-fullscreen')?.addEventListener('click', enterLandscapeFullscreen);
document.getElementById('btn-dismiss-rotate')?.addEventListener('click', () => {
  rotateDismissed = true;
  updateRotateOverlay();
});
document.getElementById('btn-confirm-role')?.addEventListener('click', () => {
  if (isMobileTouchViewport()) enterLandscapeFullscreen();
});
document.getElementById('btn-start-solo-bot')?.addEventListener('click', () => {
  if (isMobileTouchViewport()) enterLandscapeFullscreen();
});
window.addEventListener('resize', updateRotateOverlay);
window.addEventListener('orientationchange', updateRotateOverlay);
if (gameScreenEl) {
  new MutationObserver(updateRotateOverlay).observe(gameScreenEl, { attributes: true, attributeFilter: ['class'] });
}

// HUD Button Customization (Size, Opacity, Vertical Position)
const HUD_PREFS_KEY = 'chor_dhara_hud_prefs';
function applyHudPrefs(prefs) {
  const target = document.getElementById('screen-game');
  if (!target) return;
  target.style.setProperty('--hud-btn-scale', String((prefs.scale || 100) / 100));
  target.style.setProperty('--hud-btn-opacity', String((prefs.opacity || 92) / 100));
  target.style.setProperty('--hud-btn-offset-y', `${prefs.offset || 0}px`);
  const lblScale = document.getElementById('lbl-btn-scale');
  const lblOpacity = document.getElementById('lbl-btn-opacity');
  const lblOffset = document.getElementById('lbl-btn-offset');
  if (lblScale) lblScale.textContent = `${prefs.scale}%`;
  if (lblOpacity) lblOpacity.textContent = `${prefs.opacity}%`;
  if (lblOffset) lblOffset.textContent = `${prefs.offset}px`;
}

let hudPrefs = { scale: 100, opacity: 92, offset: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(HUD_PREFS_KEY) || 'null');
  if (saved) hudPrefs = { ...hudPrefs, ...saved };
} catch {
  // ignore
}
const scaleInput = document.getElementById('set-btn-scale');
const opacityInput = document.getElementById('set-btn-opacity');
const offsetInput = document.getElementById('set-btn-offset');
if (scaleInput) scaleInput.value = String(hudPrefs.scale);
if (opacityInput) opacityInput.value = String(hudPrefs.opacity);
if (offsetInput) offsetInput.value = String(hudPrefs.offset);
applyHudPrefs(hudPrefs);

function onHudPrefChange() {
  hudPrefs = {
    scale: Number(scaleInput?.value || 100),
    opacity: Number(opacityInput?.value || 92),
    offset: Number(offsetInput?.value || 0),
  };
  applyHudPrefs(hudPrefs);
  try {
    localStorage.setItem(HUD_PREFS_KEY, JSON.stringify(hudPrefs));
  } catch {
    // ignore
  }
}
scaleInput?.addEventListener('input', onHudPrefChange);
opacityInput?.addEventListener('input', onHudPrefChange);
offsetInput?.addEventListener('input', onHudPrefChange);

// 1.7s Logo Flash Intro Splash Screen auto-dismiss (tap to skip)
const splashEl = document.getElementById('splash-screen');
if (splashEl) {
  const hideSplash = () => {
    if (splashEl.classList.contains('splash-hide')) return;
    splashEl.classList.add('splash-hide');
    setTimeout(() => splashEl.remove(), 380);
  };
  splashEl.addEventListener('click', hideSplash);
  setTimeout(hideSplash, 1650);
}

// Full-Screen Real OpenStreetMap Overlay (Open / Close with MAP button, click minimap, or M / Esc)
const fullMapModal = document.getElementById('full-map-modal');
const fullMapCanvas = document.getElementById('full-map-canvas');
let mapZoom = 0.22;
let lastKnownPlayer = { x: 0, z: 0, yaw: Math.PI / 2 };

function drawFullOsmMap() {
  if (!fullMapCanvas || fullMapModal?.classList.contains('hidden')) return;
  const rect = fullMapCanvas.getBoundingClientRect();
  if (rect.width > 10 && rect.height > 10) {
    fullMapCanvas.width = Math.round(rect.width);
    fullMapCanvas.height = Math.round(rect.height);
  }
  const w = fullMapCanvas.width;
  const h = fullMapCanvas.height;
  const ctx = fullMapCanvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const toX = (wx) => cx + (wx - lastKnownPlayer.x) * mapZoom;
  const toZ = (wz) => cy + (wz - lastKnownPlayer.z) * mapZoom;

  // Real OSM Water Bodies
  ctx.fillStyle = '#1e4b7a';
  for (const wt of LEVEL_DATA.waters || []) {
    if (!wt.polygon || wt.polygon.length < 3) continue;
    ctx.beginPath();
    ctx.moveTo(toX(wt.polygon[0].x), toZ(wt.polygon[0].z));
    for (let i = 1; i < wt.polygon.length; i++) ctx.lineTo(toX(wt.polygon[i].x), toZ(wt.polygon[i].z));
    ctx.closePath();
    ctx.fill();
  }

  // Real OSM Parks & Bus Station
  for (const pk of LEVEL_DATA.parks || []) {
    if (!pk.polygon || pk.polygon.length < 3) continue;
    ctx.fillStyle = pk.kind === 'bus_station' ? '#334155' : '#1f4d2e';
    ctx.beginPath();
    ctx.moveTo(toX(pk.polygon[0].x), toZ(pk.polygon[0].z));
    for (let i = 1; i < pk.polygon.length; i++) ctx.lineTo(toX(pk.polygon[i].x), toZ(pk.polygon[i].z));
    ctx.closePath();
    ctx.fill();
  }

  // Real OSM Buildings (57 buildings around Baramunda <-> Fire Station)
  ctx.fillStyle = '#64748b';
  for (const b of LEVEL_DATA.buildings || []) {
    ctx.fillRect(toX(b.x - b.w / 2), toZ(b.z - b.d / 2), Math.max(2, b.w * mapZoom), Math.max(2, b.d * mapZoom));
  }

  // Real OSM NH-16 Highway & Arterial Roads (146 roads: Patia <-> Baramunda <-> Khandagiri)
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(2, 10 * mapZoom);
  ctx.beginPath();
  for (const road of LEVEL_DATA.roads || []) {
    if (!road.points || road.points.length < 2) continue;
    ctx.moveTo(toX(road.points[0].x), toZ(road.points[0].z));
    for (let i = 1; i < road.points.length; i++) ctx.lineTo(toX(road.points[i].x), toZ(road.points[i].z));
  }
  ctx.stroke();

  // Key Bhubaneswar Landmark Labels
  const labels = [
    { name: 'Baramunda ISBT', x: 30, z: 0 },
    { name: 'Maa Kali Temple', x: 3, z: -28 },
    { name: 'Fire Station Sq.', x: 626, z: -745 },
    { name: 'Khandagiri Sq.', x: -1388, z: 1992 },
    { name: 'Patia Station', x: 2746, z: -8895 },
  ];
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const lb of labels) {
    const lx = toX(lb.x);
    const lz = toZ(lb.z);
    if (lx < -80 || lx > w + 80 || lz < -40 || lz > h + 40) continue;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(lx, lz, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(lb.name, lx, lz - 8);
  }

  // Player GPS Marker
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-lastKnownPlayer.yaw);
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function toggleFullMap(force) {
  if (!fullMapModal) return;
  const open = typeof force === 'boolean' ? force : fullMapModal.classList.contains('hidden');
  fullMapModal.classList.toggle('hidden', !open);
  if (open) drawFullOsmMap();
}

document.getElementById('btn-toggle-map')?.addEventListener('click', () => toggleFullMap());
document.getElementById('gta-minimap')?.addEventListener('click', () => toggleFullMap());
document.getElementById('btn-map-close')?.addEventListener('click', () => toggleFullMap(false));
document.getElementById('btn-map-zoom-in')?.addEventListener('click', () => {
  mapZoom = Math.min(2.2, mapZoom * 1.45);
  drawFullOsmMap();
});
document.getElementById('btn-map-zoom-out')?.addEventListener('click', () => {
  mapZoom = Math.max(0.035, mapZoom / 1.45);
  drawFullOsmMap();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) toggleFullMap();
  if (e.code === 'KeyG' && !e.repeat && currentScreen === 'game') {
    gfxPanel?.classList.toggle('hidden');
  }
  if (e.code === 'Escape') {
    if (fullMapModal && !fullMapModal.classList.contains('hidden')) toggleFullMap(false);
    if (gfxPanel && !gfxPanel.classList.contains('hidden')) gfxPanel.classList.add('hidden');
  }
});
window.addEventListener('resize', drawFullOsmMap);

// Compact Floating Graphics Settings Panel (Photoreal / Quality / Time of Day / Rain)
const gfxPanel = document.getElementById('gfx-panel');
const gfxPhotorealBtn = document.getElementById('gfx-photoreal');
const gfxRainBtn = document.getElementById('gfx-rain');
const gfxQualityBtns = Array.from(document.querySelectorAll('#gfx-quality-seg button'));
const gfxTodBtns = Array.from(document.querySelectorAll('#gfx-tod-seg button'));
let pendingGfx = loadGraphicsSettings();

function syncGfxPanelUI(state) {
  if (!state) return;
  pendingGfx = { ...pendingGfx, ...state };
  if (gfxPhotorealBtn) {
    gfxPhotorealBtn.classList.toggle('active', Boolean(state.photoreal));
    gfxPhotorealBtn.textContent = state.photoreal ? 'ON' : 'OFF';
  }
  if (gfxRainBtn) {
    gfxRainBtn.classList.toggle('active', Boolean(state.rain));
    gfxRainBtn.textContent = state.rain ? 'ON' : 'OFF';
  }
  for (const b of gfxQualityBtns) b.classList.toggle('active', b.dataset.q === state.quality);
  for (const b of gfxTodBtns) b.classList.toggle('active', b.dataset.tod === state.timeOfDay);
  const sel = document.getElementById('set-quality');
  if (sel && state.quality) sel.value = state.quality;
}

function applyGfxPatch(patch) {
  pendingGfx = { ...pendingGfx, ...patch };
  saveGraphicsSettings(pendingGfx);
  const next = gameClient?.setGraphicsSettings?.(patch) || pendingGfx;
  syncGfxPanelUI(next);
}

syncGfxPanelUI(pendingGfx);
document.getElementById('btn-gfx-toggle')?.addEventListener('click', () => {
  gfxPanel?.classList.toggle('hidden');
});
document.getElementById('btn-gfx-close')?.addEventListener('click', () => {
  gfxPanel?.classList.add('hidden');
});
gfxPhotorealBtn?.addEventListener('click', () => {
  applyGfxPatch({ photoreal: !pendingGfx.photoreal });
});
gfxRainBtn?.addEventListener('click', () => {
  applyGfxPatch({ rain: !pendingGfx.rain });
});
for (const b of gfxQualityBtns) {
  b.addEventListener('click', () => applyGfxPatch({ quality: b.dataset.q }));
}
for (const b of gfxTodBtns) {
  b.addEventListener('click', () => applyGfxPatch({ timeOfDay: b.dataset.tod }));
}
