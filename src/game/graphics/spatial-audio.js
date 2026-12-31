import * as THREE from 'three';

/**
 * Spatial Surface Footstep Audio & Rain Ambience (System 12):
 * Raycasts down beneath the player to detect surface type
 * (dirt, mud, wood, metal, water, grass, concrete), synthesizes distinct
 * procedural WebAudio footsteps with ±5% pitch variation & 3D PannerNode.
 */
export function createSpatialAudio(scene) {
  const raycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);
  const rayOrigin = new THREE.Vector3();

  let audioCtx = null;
  let noiseBuffer = null;
  let rainSource = null;
  let rainGain = null;
  let enabled = true;
  let rainActive = false;
  let stepAccum = 0;

  function ensureContext() {
    if (!enabled) return null;
    try {
      if (!audioCtx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        audioCtx = new Ctor();
        // Pre-build 0.5s white noise buffer reused by footsteps & rain
        const len = Math.floor(audioCtx.sampleRate * 0.5);
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function detectSurface(x, y, z) {
    // Cheap pond check around Baramunda Park Pond (x=32, z=30, r=14)
    if (Math.hypot(x - 32, z - 30) <= 13.8) return 'water';
    // Quick road puddle checks
    if (Math.hypot(x - 14, z + 3.4) < 3.4 || Math.hypot(x - 46, z - 3.9) < 3.2) return 'water';

    // Raycast down onto tagged scene meshes
    rayOrigin.set(x, y + 0.8, z);
    raycaster.set(rayOrigin, downDir);
    raycaster.far = 2.0;
    const hits = raycaster.intersectObjects(scene.children, true);
    for (const h of hits) {
      if (h.object?.userData?.surface) {
        return h.object.userData.surface;
      }
    }
    // Corridor fallback
    if (Math.abs(z) <= 5.8 && x >= -62 && x <= 125) return 'concrete';
    return 'dirt';
  }

  function playFootstep(surface, px, py, pz, isSprint = false) {
    const ctx = ensureContext();
    if (!ctx || !noiseBuffer) return;

    const now = ctx.currentTime;
    const pitchJitter = 0.95 + Math.random() * 0.1; // ±5% pitch variation
    const volScale = isSprint ? 1.25 : 0.9;

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    if (panner.positionX) {
      panner.positionX.value = px;
      panner.positionY.value = py;
      panner.positionZ.value = pz;
    }
    panner.connect(ctx.destination);

    const gain = ctx.createGain();
    gain.connect(panner);

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.playbackRate.value = pitchJitter;

    const filter = ctx.createBiquadFilter();

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100 * pitchJitter;
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.08 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else if (surface === 'metal') {
      filter.type = 'highpass';
      filter.frequency.value = 1800 * pitchJitter;
      gain.gain.setValueAtTime(0.07 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      // Add subtle metallic ping
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.frequency.value = 620 * pitchJitter;
      og.gain.setValueAtTime(0.04 * volScale, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(og);
      og.connect(panner);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 380 * pitchJitter;
      filter.Q.value = 2.0;
      gain.gain.setValueAtTime(0.11 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    } else if (surface === 'dirt' || surface === 'grass') {
      filter.type = 'lowpass';
      filter.frequency.value = 620 * pitchJitter;
      gain.gain.setValueAtTime(0.065 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else {
      // Concrete / asphalt crisp tap
      filter.type = 'bandpass';
      filter.frequency.value = 880 * pitchJitter;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.085 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    }

    src.connect(filter);
    filter.connect(gain);
    src.start(now);
    src.stop(now + 0.18);
  }

  function updateRainAmbience() {
    if (!rainActive || !enabled) {
      if (rainGain && audioCtx) {
        rainGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
      }
      return;
    }
    const ctx = ensureContext();
    if (!ctx || !noiseBuffer) return;
    if (!rainSource) {
      rainSource = ctx.createBufferSource();
      rainSource.buffer = noiseBuffer;
      rainSource.loop = true;
      const rf = ctx.createBiquadFilter();
      rf.type = 'bandpass';
      rf.frequency.value = 1400;
      rf.Q.value = 0.5;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0.001;
      rainSource.connect(rf);
      rf.connect(rainGain);
      rainGain.connect(ctx.destination);
      rainSource.start();
    }
    rainGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.3);
  }

  return {
    setEnabled(flag) {
      enabled = Boolean(flag);
      updateRainAmbience();
    },
    setRain(active) {
      rainActive = Boolean(active);
      updateRainAmbience();
    },
    update({ dt, px, py, pz, camYaw, isMoving, isSprinting, isGrounded, isDriving }) {
      if (!enabled) return;
      if (audioCtx?.listener?.positionX) {
        audioCtx.listener.positionX.value = px;
        audioCtx.listener.positionY.value = py + 1.5;
        audioCtx.listener.positionZ.value = pz;
        audioCtx.listener.forwardX.value = -Math.sin(camYaw);
        audioCtx.listener.forwardY.value = 0;
        audioCtx.listener.forwardZ.value = -Math.cos(camYaw);
      }
      if (!isMoving || !isGrounded || isDriving) {
        stepAccum = 0;
        return;
      }
      const interval = isSprinting ? 0.31 : 0.44;
      stepAccum += dt;
      if (stepAccum >= interval) {
        stepAccum = 0;
        const surface = detectSurface(px, py, pz);
        playFootstep(surface, px, py, pz, isSprinting);
      }
    },
  };
}
