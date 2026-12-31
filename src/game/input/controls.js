/**
 * Multi-touch mobile virtual joystick + action buttons + desktop WASD/mouse fallback.
 */
export function createInputController({
  joystickZone,
  joystickKnob,
  cameraDragZone,
  buttons,
  driveButtons = {},
}) {
  const state = {
    moveX: 0,
    moveZ: 0,
    yawDelta: 0,
    pitchDelta: 0,
    jump: false,
    sprint: false,
    autoRun: false,
    crouch: false,
    slide: false,
    capture: false,
    driveToggle: false,
  };
  const autoRunBadge = document.getElementById('autorun-lock-badge');

  function setAutoRun(active) {
    state.autoRun = active;
    state.sprint = active;
    buttons.sprint?.classList.toggle('active', active);
    autoRunBadge?.classList.toggle('hidden', !active);
  }

  // Keyboard state
  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') state.jump = true;
    if (e.code === 'KeyX' || e.code === 'ControlLeft') state.slide = true;
    if (e.code === 'KeyE') state.capture = true;
    if (e.code === 'KeyC') state.crouch = !state.crouch;
    if (e.code === 'KeyF' && !e.repeat) state.driveToggle = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyE') state.capture = false;
  });

  // Virtual joystick (left thumb) with PUBG-style hold-forward Auto-Run Lock
  let joyPointerId = null;
  let joyCenter = { x: 0, y: 0 };
  let forwardHoldStart = 0;
  let autoRunArm = false;
  const maxRadius = 42;

  joystickZone.addEventListener('pointerdown', (e) => {
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    joystickZone.setPointerCapture(e.pointerId);
    if (state.autoRun) setAutoRun(false);
    forwardHoldStart = 0;
    autoRunArm = false;
    const rect = joystickZone.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(e.clientX, e.clientY);
  });

  joystickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    updateJoystick(e.clientX, e.clientY);
  });

  function resetJoystick(e) {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null;
    state.moveX = 0;
    state.moveZ = 0;
    joystickKnob.style.transform = 'translate(0px, 0px)';
    forwardHoldStart = 0;
    if (autoRunArm) {
      autoRunArm = false;
      setAutoRun(true);
    }
  }
  joystickZone.addEventListener('pointerup', resetJoystick);
  joystickZone.addEventListener('pointercancel', resetJoystick);

  function updateJoystick(cx, cy) {
    const dx = cx - joyCenter.x;
    const dy = cy - joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    joystickKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    state.moveX = kx / maxRadius;
    state.moveZ = ky / maxRadius;
    if (state.moveZ < -0.78) {
      if (!forwardHoldStart) forwardHoldStart = performance.now();
      if (performance.now() - forwardHoldStart >= 480) {
        autoRunArm = true;
        autoRunBadge?.classList.remove('hidden');
      }
    } else {
      forwardHoldStart = 0;
      autoRunArm = false;
      if (!state.autoRun) autoRunBadge?.classList.add('hidden');
    }
  }

  // Camera drag zone (right side touch + desktop mouse drag)
  let camPointerId = null;
  let lastCam = { x: 0, y: 0 };
  cameraDragZone.addEventListener('pointerdown', (e) => {
    if (camPointerId !== null) return;
    camPointerId = e.pointerId;
    lastCam = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== camPointerId) return;
    state.yawDelta -= (e.clientX - lastCam.x) * 0.0055;
    state.pitchDelta -= (e.clientY - lastCam.y) * 0.004;
    lastCam = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerId === camPointerId) camPointerId = null;
  });

  // Action buttons
  buttons.jump?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.jump = true;
  });
  buttons.sprint?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setAutoRun(!state.autoRun);
  });
  buttons.crouch?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.crouch = !state.crouch;
    buttons.crouch.classList.toggle('active', state.crouch);
  });
  buttons.slide?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.slide = true;
  });
  buttons.capture?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.capture = true;
  });
  const releaseCapture = () => {
    state.capture = false;
  };
  buttons.capture?.addEventListener('pointerup', releaseCapture);
  buttons.capture?.addEventListener('pointercancel', releaseCapture);
  buttons.capture?.addEventListener('pointerleave', releaseCapture);
  const driveHold = { up: false, down: false, left: false, right: false };
  function bindDriveDir(btn, key) {
    if (!btn) return;
    const setDown = (e) => {
      e.preventDefault();
      driveHold[key] = true;
      btn.classList.add('active');
    };
    const setUp = () => {
      driveHold[key] = false;
      btn.classList.remove('active');
    };
    btn.addEventListener('pointerdown', setDown);
    btn.addEventListener('pointerup', setUp);
    btn.addEventListener('pointercancel', setUp);
    btn.addEventListener('pointerleave', setUp);
  }
  bindDriveDir(driveButtons.up, 'up');
  bindDriveDir(driveButtons.down, 'down');
  bindDriveDir(driveButtons.left, 'left');
  bindDriveDir(driveButtons.right, 'right');

  buttons.drive?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.driveToggle = true;
  });

  function sample(cameraYaw) {
    let kx = 0;
    let kz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp') || driveHold.up) kz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || driveHold.down) {
      kz += 1;
      if (state.autoRun) setAutoRun(false);
    }
    if (keys.has('KeyA') || keys.has('ArrowLeft') || driveHold.left) kx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || driveHold.right) kx += 1;

    const autoForwardZ = state.autoRun && Math.abs(state.moveZ) <= 0.05 && kz === 0 ? -1 : 0;
    const rawX = Math.abs(state.moveX) > 0.05 ? state.moveX : kx;
    const rawZ = Math.abs(state.moveZ) > 0.05 ? state.moveZ : kz !== 0 ? kz : autoForwardZ;
    const mag = Math.hypot(rawX, rawZ);
    const nx = mag > 1 ? rawX / mag : rawX;
    const nz = mag > 1 ? rawZ / mag : rawZ;

    // Independent clamped axes for vehicle throttle/steer so turning while accelerating stays full speed
    const driveX = Math.max(-1, Math.min(1, rawX));
    const driveZ = Math.max(-1, Math.min(1, rawZ));

    // Camera-relative world movement
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const worldX = nx * cos + nz * sin;
    const worldZ = -nx * sin + nz * cos;

    const sprintActive = state.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight');

    const snapshot = {
      moveX: Number(worldX.toFixed(3)),
      moveZ: Number(worldZ.toFixed(3)),
      rawX: Number(driveX.toFixed(3)),
      rawZ: Number(driveZ.toFixed(3)),
      yawDelta: state.yawDelta,
      pitchDelta: state.pitchDelta,
      jump: state.jump,
      sprint: sprintActive,
      crouch: state.crouch,
      slide: state.slide,
      capture: state.capture || keys.has('KeyE'),
      driveToggle: state.driveToggle,
    };

    // Consume one-shot triggers (capture is held, so do not clear it here)
    state.yawDelta = 0;
    state.pitchDelta = 0;
    state.jump = false;
    state.slide = false;
    state.driveToggle = false;

    return snapshot;
  }

  return { sample };
}
