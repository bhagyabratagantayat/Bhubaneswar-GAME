import * as THREE from 'three';
import { GAME_CONFIG } from '../config/game-config.js';
import { buildBhubaneswarWorld } from './world-builder.js';
import { createCharacterModel } from '../characters/character-factory.js';
import { createRapierWorld } from '../physics/rapier-world.js';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';

/**
 * Real-time Three.js + Rapier 3D game client for CHOR DHARA V3.
 * Supports both authoritative Colyseus multiplayer and offline solo/BOT QA mode.
 */
export async function createGameClient({
  canvasContainer,
  inputController,
  onHudUpdate,
  onSendInput,
  onLocalResult,
}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071326);
  scene.fog = new THREE.FogExp2(0x071326, 0.011);

  const camera = new THREE.PerspectiveCamera(
    65,
    canvasContainer.clientWidth / Math.max(1, canvasContainer.clientHeight),
    0.1,
    180
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(canvasContainer.clientWidth, canvasContainer.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = false;
  canvasContainer.innerHTML = '';
  canvasContainer.appendChild(renderer.domElement);

  // Dusk Bhubaneswar lighting
  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0b162a, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb86c, 1.05);
  sun.position.set(28, 45, -22);
  scene.add(sun);

  const worldVisuals = buildBhubaneswarWorld(scene);
  const physics = await createRapierWorld();

  // Resize handler
  function handleResize() {
    const w = canvasContainer.clientWidth;
    const h = Math.max(1, canvasContainer.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', handleResize);

  // Local player state
  let myRole = 'police';
  let mySessionId = 'local';
  const localPos = { x: 0, y: 0, z: 30, vy: 0, yaw: Math.PI, grounded: true, stamina: 100 };
  let myModel = null;
  let camYaw = 0;
  let camPitch = 0.35;

  // Remote actors (Police + visible Chor)
  const remoteActors = new Map(); // id -> { model, targetPos, targetYaw, animState }
  let chorSightActor = null;

  // Local QA Bot (only used in offline Solo/BOT mode, clearly labeled BOT)
  let localMode = false;
  let localTimer = GAME_CONFIG.MATCH_DURATION_SEC;
  let botState = null;

  let seq = 0;
  let lastInputSentAt = 0;
  let running = false;
  let lastFrameTime = performance.now();
  let fpsCount = 0;
  let fpsTimer = performance.now();
  let currentFps = 60;

  function setQualityPreset(presetName) {
    const preset = GAME_CONFIG.QUALITY_PRESETS[presetName] || GAME_CONFIG.QUALITY_PRESETS.medium;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    worldVisuals.setTreesVisible(preset.trees);
    worldVisuals.setLampsVisible(preset.lamps);
  }

  function startMatch({ role, spawn, sessionId, isLocalBotMode = false }) {
    handleResize();
    myRole = role;
    mySessionId = sessionId || 'local';
    localMode = isLocalBotMode;

    // Clean previous actors
    if (myModel) scene.remove(myModel.group);
    for (const a of remoteActors.values()) scene.remove(a.model.group);
    remoteActors.clear();
    if (chorSightActor) {
      scene.remove(chorSightActor.model.group);
      chorSightActor = null;
    }

    localPos.x = spawn.x;
    localPos.y = spawn.y;
    localPos.z = spawn.z;
    localPos.vy = 0;
    localPos.grounded = true;
    localPos.stamina = GAME_CONFIG.MAX_STAMINA;
    localPos.yaw = role === 'chor' ? 0 : Math.PI;
    camYaw = role === 'chor' ? Math.PI : 0;

    physics.setPosition(spawn.x, spawn.y, spawn.z);

    myModel = createCharacterModel(role);
    myModel.group.position.set(spawn.x, spawn.y, spawn.z);
    scene.add(myModel.group);

    if (localMode) {
      localTimer = GAME_CONFIG.MATCH_DURATION_SEC;
      const botRole = role === 'police' ? 'chor' : 'police';
      const botSpawn = botRole === 'chor' ? LEVEL_DATA.spawns.chor : LEVEL_DATA.spawns.police[0];
      const botModel = createCharacterModel(botRole);
      botModel.group.position.set(botSpawn.x, botSpawn.y, botSpawn.z);
      scene.add(botModel.group);
      botState = {
        role: botRole,
        x: botSpawn.x,
        y: botSpawn.y,
        z: botSpawn.z,
        yaw: 0,
        angle: 0,
        model: botModel,
      };
    } else {
      botState = null;
    }

    running = true;
    lastFrameTime = performance.now();
    requestAnimationFrame(loop);
  }

  function applyServerSelfState(s) {
    if (!s || localMode) return;
    // Smooth reconciliation if server deviates > 0.6m
    const err = Math.hypot(s.x - localPos.x, s.z - localPos.z);
    if (err > 0.6) {
      localPos.x = s.x;
      localPos.y = s.y;
      localPos.z = s.z;
      physics.setPosition(s.x, s.y, s.z);
    }
    localPos.stamina = s.stamina;
  }

  function syncRemotePlayers(playersMap) {
    const activeIds = new Set();
    playersMap.forEach((p, sid) => {
      if (sid === mySessionId || p.publicRole === 'hidden' || p.y < -100) return;
      activeIds.add(sid);
      let actor = remoteActors.get(sid);
      if (!actor) {
        const model = createCharacterModel(p.publicRole === 'chor' ? 'chor' : 'police');
        scene.add(model.group);
        actor = {
          model,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          animState: p.animState,
        };
        actor.model.group.position.copy(actor.targetPos);
        remoteActors.set(sid, actor);
      } else {
        actor.targetPos.set(p.x, p.y, p.z);
        actor.targetYaw = p.yaw;
        actor.animState = p.animState;
      }
    });

    for (const [sid, actor] of remoteActors.entries()) {
      if (!activeIds.has(sid)) {
        scene.remove(actor.model.group);
        remoteActors.delete(sid);
      }
    }
  }

  function applyChorSight(data) {
    if (myRole !== 'police') return;
    if (!data?.visible) {
      if (chorSightActor) {
        chorSightActor.model.group.visible = false;
      }
      return;
    }
    if (!chorSightActor) {
      const model = createCharacterModel('chor');
      scene.add(model.group);
      chorSightActor = {
        model,
        targetPos: new THREE.Vector3(data.x, data.y, data.z),
        targetYaw: data.yaw,
        animState: data.animState,
      };
      chorSightActor.model.group.position.copy(chorSightActor.targetPos);
    } else {
      chorSightActor.model.group.visible = true;
      chorSightActor.targetPos.set(data.x, data.y, data.z);
      chorSightActor.targetYaw = data.yaw;
      chorSightActor.animState = data.animState;
    }
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    // FPS tracking
    fpsCount++;
    if (now - fpsTimer >= 1000) {
      currentFps = Math.round((fpsCount * 1000) / (now - fpsTimer));
      window.__CHOR_DHARA_V3_FPS__ = currentFps;
      fpsCount = 0;
      fpsTimer = now;
    }

    const input = inputController.sample(camYaw);
    camYaw += input.yawDelta;
    camPitch = Math.max(0.1, Math.min(1.15, camPitch + input.pitchDelta));

    // Local Rapier movement prediction
    const mag = Math.hypot(input.moveX, input.moveZ);
    const isMoving = mag > 0.08;
    const wantsSprint = input.sprint && isMoving && !input.crouch && localPos.stamina > 1;
    let speed = GAME_CONFIG.WALK_SPEED;
    if (input.slide && isMoving) speed = GAME_CONFIG.SLIDE_SPEED;
    else if (input.crouch) speed = GAME_CONFIG.CROUCH_SPEED;
    else if (wantsSprint) speed = GAME_CONFIG.SPRINT_SPEED;

    if (localMode) {
      if (wantsSprint) {
        localPos.stamina = Math.max(0, localPos.stamina - GAME_CONFIG.SPRINT_STAMINA_DRAIN_PER_SEC * dt);
      } else {
        localPos.stamina = Math.min(GAME_CONFIG.MAX_STAMINA, localPos.stamina + GAME_CONFIG.STAMINA_REGEN_PER_SEC * dt);
      }
    }

    if (input.jump && localPos.grounded && !input.crouch) {
      localPos.vy = GAME_CONFIG.JUMP_VELOCITY;
      localPos.grounded = false;
    }
    localPos.vy -= GAME_CONFIG.GRAVITY * dt;

    const stepRes = physics.stepCharacter(
      input.moveX * speed * dt,
      localPos.vy * dt,
      input.moveZ * speed * dt
    );
    localPos.x = stepRes.x;
    localPos.y = Math.max(0, stepRes.y);
    localPos.z = stepRes.z;
    localPos.grounded = stepRes.grounded;
    if (localPos.grounded && localPos.vy < 0) localPos.vy = 0;

    if (isMoving) {
      localPos.yaw = Math.atan2(input.moveX, input.moveZ);
    }

    let animState = 'idle';
    if (!localPos.grounded) animState = localPos.vy > 0 ? 'jump' : 'fall';
    else if (input.slide && isMoving) animState = 'slide';
    else if (input.crouch) animState = isMoving ? 'crouch_walk' : 'crouch';
    else if (wantsSprint) animState = 'sprint';
    else if (isMoving) animState = 'run';

    if (myModel) {
      myModel.group.position.set(localPos.x, localPos.y, localPos.z);
      myModel.group.rotation.y = localPos.yaw;
      myModel.updateAnimation(animState, dt);
    }

    // Send input to Colyseus server at 20 Hz
    if (!localMode && now - lastInputSentAt >= 1000 / GAME_CONFIG.INPUT_SEND_RATE_HZ) {
      lastInputSentAt = now;
      seq++;
      onSendInput?.({
        seq,
        moveX: input.moveX,
        moveZ: input.moveZ,
        yaw: localPos.yaw,
        jump: input.jump,
        sprint: input.sprint,
        crouch: input.crouch,
        slide: input.slide,
        capture: input.capture,
      });
    }

    // Local BOT QA mode simulation
    if (localMode && botState) {
      localTimer = Math.max(0, localTimer - dt);
      botState.angle += dt * 0.7;
      botState.x = Math.cos(botState.angle) * 14;
      botState.z = Math.sin(botState.angle) * 14;
      botState.yaw = -botState.angle;
      botState.model.group.position.set(botState.x, botState.y, botState.z);
      botState.model.group.rotation.y = botState.yaw;
      botState.model.updateAnimation('run', dt);

      const distToBot = Math.hypot(localPos.x - botState.x, localPos.z - botState.z);
      if (myRole === 'police' && input.capture && distToBot <= GAME_CONFIG.CAPTURE_RANGE_METERS + 0.5) {
        running = false;
        onLocalResult?.({ winner: 'police', reason: 'captured_bot', timeRemaining: localTimer });
        return;
      }
      if (localTimer <= 0) {
        running = false;
        onLocalResult?.({ winner: 'chor', reason: 'time_expired', timeRemaining: 0 });
        return;
      }
      onHudUpdate?.({
        stamina: localPos.stamina,
        fps: currentFps,
        timeRemaining: localTimer,
        canCapture: myRole === 'police' && distToBot <= GAME_CONFIG.CAPTURE_RANGE_METERS + 0.5,
      });
    } else {
      onHudUpdate?.({ stamina: localPos.stamina, fps: currentFps });
    }

    // Interpolate remote actors
    const lerpAlpha = Math.min(1, dt * 12);
    for (const actor of remoteActors.values()) {
      actor.model.group.position.lerp(actor.targetPos, lerpAlpha);
      actor.model.group.rotation.y = actor.targetYaw;
      actor.model.updateAnimation(actor.animState, dt);
    }
    if (chorSightActor && chorSightActor.model.group.visible) {
      chorSightActor.model.group.position.lerp(chorSightActor.targetPos, lerpAlpha);
      chorSightActor.model.group.rotation.y = chorSightActor.targetYaw;
      chorSightActor.model.updateAnimation(chorSightActor.animState, dt);
    }

    // Third-person camera behind player
    const camDist = 6.2;
    const cx = localPos.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    const cy = localPos.y + 1.6 + Math.sin(camPitch) * camDist;
    const cz = localPos.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    camera.position.set(cx, cy, cz);
    camera.lookAt(localPos.x, localPos.y + 1.25, localPos.z);

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
  }

  return {
    startMatch,
    stop,
    setQualityPreset,
    applyServerSelfState,
    syncRemotePlayers,
    applyChorSight,
  };
}
