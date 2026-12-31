import * as THREE from 'three';
import { createAtmosphere } from '../world/atmosphere.js';
import { getTerrainHeight } from '../world/terrain.js';
import { GAME_CONFIG } from '../config/game-config.js';
import { buildBhubaneswarWorld } from './world-builder.js';
import { createCharacterModel } from '../characters/character-factory.js';
import { createVehicleModel } from '../vehicles/vehicle-factory.js';
import { createRapierWorld } from '../physics/rapier-world.js';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';
import { stepVehicleSimulation } from '../../../server/src/simulation/vehicle-physics.js';
import { getQualityTier, loadGraphicsSettings, saveGraphicsSettings } from '../graphics/quality-manager.js';
import { createEnvironmentEffects } from '../graphics/environment-effects.js';
import { createPostProcessingPipeline } from '../graphics/post-processing.js';
import { createCameraFeel } from '../graphics/camera-feel.js';
import { createSpatialAudio } from '../graphics/spatial-audio.js';

/**
 * Real-time Three.js + Rapier 3D game client for CHOR DHARA V3.
 * Supports both authoritative Colyseus multiplayer and offline solo/BOT QA mode.
 */
export async function createGameClient({
  canvasContainer,
  inputController,
  onHudUpdate,
  onSendInput,
  onToggleDrive,
  onLocalResult,
}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071326);
  scene.fog = new THREE.FogExp2(0x071326, 0.011);

  const camera = new THREE.PerspectiveCamera(
    65,
    canvasContainer.clientWidth / Math.max(1, canvasContainer.clientHeight),
    0.1,
    420
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(canvasContainer.clientWidth, canvasContainer.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvasContainer.innerHTML = '';
  canvasContainer.appendChild(renderer.domElement);

  const gfxSettings = loadGraphicsSettings();

  // Atmospheric Scattering Sky (Day / Sunset / Night) + Volumetric FBM Clouds + PMREM reflections
  const atmosphere = createAtmosphere(scene, renderer, gfxSettings.timeOfDay);

  // Warm Bhubaneswar sunlight with tight player-following soft shadow frustum
  const hemi = new THREE.HemisphereLight(atmosphere.current.hemiSky, atmosphere.current.hemiGround, atmosphere.current.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(atmosphere.current.sunColor, atmosphere.current.sunIntensity);
  sun.position.copy(atmosphere.current.sunDir).multiplyScalar(42);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  function computeCameraMaxDist(ox, oy, oz, dx, dy, dz, maxDist) {
    let bestT = 1;
    for (const s of LEVEL_DATA.solids) {
      if (s.kind === 'boundary') continue;
      const minX = s.x - s.w / 2;
      const maxX = s.x + s.w / 2;
      const minY = s.y - s.h / 2;
      const maxY = s.y + s.h / 2;
      const minZ = s.z - s.d / 2;
      const maxZ = s.z + s.d / 2;

      let tmin = 0;
      let tmax = 1;
      const axes = [
        [ox, dx * maxDist, minX, maxX],
        [oy, dy * maxDist, minY, maxY],
        [oz, dz * maxDist, minZ, maxZ],
      ];
      let hit = true;
      for (const [o, d, bmin, bmax] of axes) {
        if (Math.abs(d) < 1e-8) {
          if (o < bmin || o > bmax) {
            hit = false;
            break;
          }
        } else {
          let t1 = (bmin - o) / d;
          let t2 = (bmax - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            hit = false;
            break;
          }
        }
      }
      if (hit && tmin > 0 && tmin < bestT) {
        bestT = tmin;
      }
    }
    return Math.max(1.2, bestT * maxDist - 0.35);
  }

  const worldVisuals = buildBhubaneswarWorld(scene);
  const environmentEffects = createEnvironmentEffects(scene);
  const cameraFeel = createCameraFeel(camera);
  const spatialAudio = createSpatialAudio(scene);
  const postPipeline = createPostProcessingPipeline(
    renderer,
    scene,
    camera,
    canvasContainer.clientWidth,
    Math.max(1, canvasContainer.clientHeight)
  );
  worldVisuals.setAtmosphere(atmosphere.current);
  const physics = await createRapierWorld();
  let elapsedSec = 0;
  // Persistent Same Bike odometer (survives across chunk streaming & sessions)
  let sameBikeOdoM = 0;
  try {
    sameBikeOdoM = Number(localStorage.getItem('chor_dhara_same_bike_m') || 0) || 0;
  } catch {
    // ignore storage errors
  }

  // Resize handler
  function handleResize() {
    const w = canvasContainer.clientWidth;
    const h = Math.max(1, canvasContainer.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postPipeline.setSize(w, h);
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

  // Vehicles map: id -> { id, type, x, z, yaw, speed, driverSessionId, model }
  const vehicles = new Map();
  let myDrivingVehicleId = '';

  // Local QA Bot (only used in offline Solo/BOT mode, clearly labeled BOT)
  let localMode = false;
  let localTimer = GAME_CONFIG.MATCH_DURATION_SEC;
  let botState = null;
  let botCaptureHoldStart = 0;
  let remoteCaptureInRange = false;
  let remoteCaptureProgress = 0;

  let seq = 0;
  let lastInputSentAt = 0;
  let running = false;
  let lastFrameTime = performance.now();
  let fpsCount = 0;
  let fpsTimer = performance.now();
  let currentFps = 60;

  function applyAllGraphics() {
    const tier = getQualityTier(gfxSettings.quality);
    const atm = atmosphere.applyPreset(gfxSettings.timeOfDay, gfxSettings.rain);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier.pixelRatioCap));
    renderer.toneMappingExposure = gfxSettings.photoreal ? atm.exposure : 1.05;

    const shadowOn = Boolean(tier.shadows && tier.shadowMapSize > 0);
    renderer.shadowMap.enabled = shadowOn;
    sun.castShadow = shadowOn;
    if (shadowOn && sun.shadow.mapSize.x !== tier.shadowMapSize) {
      sun.shadow.mapSize.set(tier.shadowMapSize, tier.shadowMapSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }

    sun.color.copy(atm.sunColor);
    sun.intensity = atm.sunIntensity;
    hemi.color.copy(atm.hemiSky);
    hemi.groundColor.copy(atm.hemiGround);
    hemi.intensity = atm.hemiIntensity;

    worldVisuals.setTreesVisible(tier.trees);
    worldVisuals.setLampsVisible(tier.lamps);
    worldVisuals.setQuality(tier);
    worldVisuals.setAtmosphere(atm);
    worldVisuals.setRain(gfxSettings.rain);

    environmentEffects.setQuality(tier);
    environmentEffects.setAtmosphere(atm);
    environmentEffects.setRain(gfxSettings.rain);

    spatialAudio.setRain(gfxSettings.rain);

    postPipeline.setEnabled(gfxSettings.photoreal);
    postPipeline.setQuality(tier);
    postPipeline.setAtmosphere(atm);

    for (const v of vehicles.values()) {
      v.model.setLightsIntensity?.(atm.vehicleLightMult || 1.5);
    }
  }

  function setQualityPreset(presetName) {
    gfxSettings.quality = getQualityTier(presetName).id;
    saveGraphicsSettings(gfxSettings);
    applyAllGraphics();
  }

  function setGraphicsSettings(patch = {}) {
    if (typeof patch.photoreal === 'boolean') gfxSettings.photoreal = patch.photoreal;
    if (typeof patch.quality === 'string') gfxSettings.quality = getQualityTier(patch.quality).id;
    if (['day', 'sunset', 'night'].includes(patch.timeOfDay)) gfxSettings.timeOfDay = patch.timeOfDay;
    if (typeof patch.rain === 'boolean') gfxSettings.rain = patch.rain;
    saveGraphicsSettings(gfxSettings);
    applyAllGraphics();
    return { ...gfxSettings };
  }

  function getGraphicsSettings() {
    return { ...gfxSettings };
  }

  function setSoundEnabled(flag) {
    spatialAudio.setEnabled(flag);
  }

  applyAllGraphics();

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
    localPos.yaw = role === 'chor' ? 0 : Math.PI / 2;
    camYaw = role === 'chor' ? Math.PI : -Math.PI / 2;
    myDrivingVehicleId = '';

    // Spawn vehicles for Baramunda world
    for (const v of vehicles.values()) scene.remove(v.model.group);
    vehicles.clear();
    for (const iv of LEVEL_DATA.initialVehicles || []) {
      const model = createVehicleModel(iv.type);
      model.setLightsIntensity?.(atmosphere.current.vehicleLightMult || 1.5);
      model.group.position.set(iv.x, 0, iv.z);
      model.group.rotation.y = iv.yaw;
      scene.add(model.group);
      vehicles.set(iv.id, {
        ...iv,
        speed: 0,
        driverSessionId: '',
        model,
      });
    }

    physics.setPosition(spawn.x, spawn.y, spawn.z);

    myModel = createCharacterModel(role, '');
    camYaw = -Math.PI / 2;
    myModel.group.position.set(spawn.x, spawn.y, spawn.z);
    scene.add(myModel.group);

    if (localMode) {
      localTimer = GAME_CONFIG.MATCH_DURATION_SEC;
      botCaptureHoldStart = 0;
      const botRole = role === 'police' ? 'chor' : 'police';
      const botSpawn = { x: spawn.x + 8, y: spawn.y, z: spawn.z };
      const botModel = createCharacterModel(botRole, `${botRole.toUpperCase()} (BOT)`);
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
    myDrivingVehicleId = s.drivingVehicleId || '';
    if (myDrivingVehicleId) {
      localPos.x = s.x;
      localPos.y = s.y;
      localPos.z = s.z;
      localPos.yaw = s.yaw;
      physics.setPosition(s.x, s.y, s.z);
    } else {
      // Smooth reconciliation if server deviates > 0.6m
      const err = Math.hypot(s.x - localPos.x, s.z - localPos.z);
      if (err > 0.6) {
        localPos.x = s.x;
        localPos.y = s.y;
        localPos.z = s.z;
        physics.setPosition(s.x, s.y, s.z);
      }
    }
    localPos.stamina = s.stamina;
  }

  function syncVehicles(vehiclesMap) {
    if (!vehiclesMap) return;
    vehiclesMap.forEach((sv, id) => {
      let v = vehicles.get(id);
      if (!v) {
        const model = createVehicleModel(sv.type);
        scene.add(model.group);
        v = { id, type: sv.type, x: sv.x, z: sv.z, yaw: sv.yaw, speed: sv.speed, driverSessionId: sv.driverSessionId, model };
        vehicles.set(id, v);
      } else {
        v.x = sv.x;
        v.z = sv.z;
        v.yaw = sv.yaw;
        v.speed = sv.speed;
        v.driverSessionId = sv.driverSessionId;
      }
    });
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
    remoteCaptureInRange = Boolean(data?.captureInRange);
    remoteCaptureProgress = Number(data?.captureProgress || 0);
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

    // Handle enter/exit vehicle trigger
    if (input.driveToggle) {
      if (localMode) {
        if (myDrivingVehicleId) {
          const v = vehicles.get(myDrivingVehicleId);
          if (v) {
            v.driverSessionId = '';
            v.speed = 0;
            localPos.x = v.x + Math.cos(v.yaw) * 1.8;
            localPos.z = v.z - Math.sin(v.yaw) * 1.8;
            physics.setPosition(localPos.x, 0, localPos.z);
          }
          myDrivingVehicleId = '';
        } else {
          let bestV = null;
          let bestD = GAME_CONFIG.VEHICLE_ENTER_RADIUS;
          for (const v of vehicles.values()) {
            const d = Math.hypot(v.x - localPos.x, v.z - localPos.z);
            if (d <= bestD) {
              bestD = d;
              bestV = v;
            }
          }
          if (bestV) {
            bestV.driverSessionId = 'local';
            myDrivingVehicleId = bestV.id;
          }
        }
      } else {
        onToggleDrive?.();
      }
    }

    // Update vehicle visuals, terrain elevation, Same Bike persistence & 2-Bone Rider IK
    let nearVehicleType = '';
    const allVehicles = Array.from(vehicles.values());
    for (const v of allVehicles) {
      const prevX = v.x;
      const prevZ = v.z;
      const isMyVehicle = v.id === myDrivingVehicleId;
      if (localMode && isMyVehicle) {
        stepVehicleSimulation(v, { throttle: input.rawZ, steer: input.rawX }, dt, allVehicles);
        const ty = getTerrainHeight(v.x, v.z);
        localPos.x = v.x;
        localPos.y = ty;
        localPos.z = v.z;
        localPos.yaw = v.yaw;
        physics.setPosition(v.x, ty, v.z);
        if (v.type === 'bike') {
          sameBikeOdoM += Math.hypot(v.x - prevX, v.z - prevZ);
          if (Math.random() < 0.04) {
            try {
              localStorage.setItem('chor_dhara_same_bike_m', String(Math.round(sameBikeOdoM)));
            } catch {
              // ignore
            }
          }
        }
      }
      const vy = getTerrainHeight(v.x, v.z);
      v.model.group.position.set(v.x, vy, v.z);
      v.model.group.rotation.y = v.yaw;
      if (v.type === 'bike') {
        const leanTarget = isMyVehicle ? input.rawX * Math.min(1, Math.abs(v.speed || 0) / 10) * 0.24 : 0;
        v.model.group.rotation.z = THREE.MathUtils.lerp(v.model.group.rotation.z, leanTarget, Math.min(1, dt * 10));
        v.model.updateRider?.(isMyVehicle || Boolean(v.driverSessionId), isMyVehicle ? input.rawX : 0, v.speed || 0);
      }
      v.model.updateWheels(v.speed || 0, dt);

      if (!myDrivingVehicleId && !v.driverSessionId) {
        const d = Math.hypot(v.x - localPos.x, v.z - localPos.z);
        if (d <= GAME_CONFIG.VEHICLE_ENTER_RADIUS) {
          nearVehicleType = v.type;
        }
      }
    }

    const mag = Math.hypot(input.moveX, input.moveZ);
    const isMoving = mag > 0.08;
    const wantsSprint = input.sprint && isMoving && !input.crouch && localPos.stamina > 1;
    let speed = GAME_CONFIG.WALK_SPEED;
    let animState = 'idle';

    if (!myDrivingVehicleId) {
      // Local Rapier movement prediction on foot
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

      if (!localPos.grounded) animState = localPos.vy > 0 ? 'jump' : 'fall';
      else if (input.slide && isMoving) animState = 'slide';
      else if (input.crouch) animState = isMoving ? 'crouch_walk' : 'crouch';
      else if (wantsSprint) animState = 'sprint';
      else if (isMoving) animState = 'run';
    }

    if (myModel) {
      myModel.group.visible = !myDrivingVehicleId;
      if (!myDrivingVehicleId) {
        myModel.group.position.set(localPos.x, localPos.y, localPos.z);
        myModel.group.rotation.y = localPos.yaw;
        myModel.updateAnimation(animState, dt);
      }
    }

    // Send input to Colyseus server at 20 Hz
    if (!localMode && now - lastInputSentAt >= 1000 / GAME_CONFIG.INPUT_SEND_RATE_HZ) {
      lastInputSentAt = now;
      seq++;
      onSendInput?.({
        seq,
        moveX: input.moveX,
        moveZ: input.moveZ,
        rawX: input.rawX,
        rawZ: input.rawZ,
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
      const distToBot = Math.hypot(localPos.x - botState.x, localPos.z - botState.z);
      const inRange = myRole === 'police' && distToBot <= GAME_CONFIG.CAPTURE_RANGE_METERS + 0.5;
      let progress = 0;
      if (inRange && input.capture) {
        if (!botCaptureHoldStart) botCaptureHoldStart = now;
        progress = Math.min(1, (now - botCaptureHoldStart) / GAME_CONFIG.CAPTURE_HOLD_MS);
        if (progress >= 1) {
          running = false;
          onLocalResult?.({ winner: 'police', reason: 'captured_bot', timeRemaining: localTimer });
          return;
        }
      } else {
        botCaptureHoldStart = 0;
      }
      if (localTimer <= 0) {
        running = false;
        onLocalResult?.({ winner: 'chor', reason: 'time_expired', timeRemaining: 0 });
        return;
      }
      const minimapVehicles = [];
      for (const v of vehicles.values()) {
        minimapVehicles.push({ x: v.x, z: v.z, type: v.type });
      }
      onHudUpdate?.({
        stamina: localPos.stamina,
        fps: currentFps,
        timeRemaining: localTimer,
        captureInRange: inRange,
        captureProgress: progress,
        nearVehicleType,
        isDriving: Boolean(myDrivingVehicleId),
        playerPos: { x: localPos.x, z: localPos.z, yaw: localPos.yaw },
        minimapVehicles,
      });
    } else {
      const minimapVehicles = [];
      for (const v of vehicles.values()) {
        minimapVehicles.push({ x: v.x, z: v.z, type: v.type });
      }
      onHudUpdate?.({
        stamina: localPos.stamina,
        fps: currentFps,
        captureInRange: remoteCaptureInRange,
        captureProgress: remoteCaptureProgress,
        nearVehicleType,
        isDriving: Boolean(myDrivingVehicleId),
        playerPos: { x: localPos.x, z: localPos.z, yaw: localPos.yaw },
        minimapVehicles,
      });
    }

    elapsedSec += dt;
    worldVisuals.updateStreaming(localPos.x, localPos.z, dt, elapsedSec);
    atmosphere.update(elapsedSec, localPos.x, localPos.z);
    environmentEffects.update(elapsedSec, dt, localPos.x, localPos.y, localPos.z);

    // Tight player-following directional sun light matching sky sun direction
    const sDir = atmosphere.current.sunDir;
    sun.position.set(localPos.x + sDir.x * 46, localPos.y + sDir.y * 46, localPos.z + sDir.z * 46);
    sun.target.position.set(localPos.x, localPos.y, localPos.z);
    sun.target.updateMatrixWorld();

    // Spatial surface footsteps (does not alter movement logic)
    spatialAudio.update({
      dt,
      px: localPos.x,
      py: localPos.y,
      pz: localPos.z,
      camYaw,
      isMoving,
      isSprinting: wantsSprint,
      isGrounded: localPos.grounded,
      isDriving: Boolean(myDrivingVehicleId),
    });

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

    // Third-person GTA-style chase camera with solid building collision raycast
    const camDist = myDrivingVehicleId ? 7.2 : 4.2;
    if (myDrivingVehicleId) {
      const targetCamYaw = localPos.yaw + Math.PI;
      const diff = Math.atan2(Math.sin(targetCamYaw - camYaw), Math.cos(targetCamYaw - camYaw));
      camYaw += diff * Math.min(1, dt * 3.5);
    }
    const lookX = localPos.x;
    const lookY = localPos.y + 1.48;
    const lookZ = localPos.z;
    const dirX = Math.sin(camYaw) * Math.cos(camPitch);
    const dirY = Math.sin(camPitch);
    const dirZ = Math.cos(camYaw) * Math.cos(camPitch);
    const safeDist = computeCameraMaxDist(lookX, lookY, lookZ, dirX, dirY, dirZ, camDist);

    const activeVeh = myDrivingVehicleId ? vehicles.get(myDrivingVehicleId) : null;
    cameraFeel.apply({
      dt,
      isMoving,
      isSprinting: wantsSprint,
      isDriving: Boolean(myDrivingVehicleId),
      vehicleSpeed: activeVeh?.speed || 0,
      camYaw,
      lookX,
      lookY,
      lookZ,
      camX: lookX + dirX * safeDist,
      camY: lookY + dirY * safeDist,
      camZ: lookZ + dirZ * safeDist,
    });

    postPipeline.render(dt);
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
  }

  return {
    startMatch,
    stop,
    setQualityPreset,
    setGraphicsSettings,
    getGraphicsSettings,
    setSoundEnabled,
    applyServerSelfState,
    syncRemotePlayers,
    syncVehicles,
    applyChorSight,
  };
}
