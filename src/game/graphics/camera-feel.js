import * as THREE from 'three';
import { GRAPHICS_TUNING } from './quality-manager.js';

/**
 * Pure Visual Camera Feel System (System 10):
 * Adds subtle head-bob, sprint micro-shake, FOV kick, yaw lag & roll tilt
 * WITHOUT changing input bindings, sensitivity, or player controls.
 */
export function createCameraFeel(camera) {
  const t = GRAPHICS_TUNING.cameraFeel;
  let bobPhase = 0;
  let smoothFov = t.baseFov;
  let smoothRoll = 0;
  let smoothYawLag = 0;
  let prevYaw = 0;
  let initialized = false;

  function apply({ dt, isMoving, isSprinting, isDriving, vehicleSpeed = 0, camYaw, lookX, lookY, lookZ, camX, camY, camZ }) {
    if (!initialized) {
      prevYaw = camYaw;
      initialized = true;
    }

    const alpha = Math.min(1, dt * 8.5);
    const speedRatio = isDriving ? Math.min(1, Math.abs(vehicleSpeed) / 16) : 0;

    // Head-bob (walk/sprint on foot only)
    let bobY = 0;
    let bobX = 0;
    if (!isDriving && isMoving) {
      bobPhase += dt * (isSprinting ? t.bobFreqSprint : t.bobFreqWalk);
      const amp = isSprinting ? t.bobAmpSprint : t.bobAmpWalk;
      bobY = Math.sin(bobPhase * 2) * amp;
      bobX = Math.cos(bobPhase) * amp * 0.45;
    }

    // Subtle sprint / high-speed micro-shake
    let shakeX = 0;
    let shakeY = 0;
    if (isSprinting && !isDriving) {
      shakeX = Math.sin(bobPhase * 7.3) * t.shakeAmpSprint;
      shakeY = Math.cos(bobPhase * 9.1) * t.shakeAmpSprint * 0.8;
    } else if (isDriving && speedRatio > 0.65) {
      const sAmp = (speedRatio - 0.65) * 0.02;
      shakeX = (Math.random() - 0.5) * sAmp;
      shakeY = (Math.random() - 0.5) * sAmp;
    }

    // FOV kick smoothly lerped
    const targetFov = isDriving
      ? t.baseFov + t.fovKickDrive * speedRatio
      : isSprinting
        ? t.baseFov + t.fovKickSprint
        : t.baseFov;
    smoothFov = THREE.MathUtils.lerp(smoothFov, targetFov, Math.min(1, dt * 6.0));
    if (Math.abs(camera.fov - smoothFov) > 0.02) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    // Smooth yaw turn delta -> subtle roll tilt & horizontal lag
    let dYaw = Math.atan2(Math.sin(camYaw - prevYaw), Math.cos(camYaw - prevYaw));
    prevYaw = camYaw;
    const clampedRate = Math.max(-0.18, Math.min(0.18, dYaw));
    smoothYawLag = THREE.MathUtils.lerp(smoothYawLag, -clampedRate * t.yawLagFactor * 6.0, alpha);
    smoothRoll = THREE.MathUtils.lerp(smoothRoll, -clampedRate * (isDriving ? 0.55 : 0.35) * t.rollTiltAmp * 14, alpha);

    // Apply right-axis lateral bob/lag + vertical bob
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    const lat = bobX + shakeX + smoothYawLag;
    camera.position.set(camX + rightX * lat, camY + bobY + shakeY, camZ + rightZ * lat);
    camera.lookAt(lookX, lookY + bobY * 0.45, lookZ);
    camera.rotateZ(THREE.MathUtils.clamp(smoothRoll, -0.026, 0.026));
  }

  return { apply };
}
