import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { resolveWorldCollision } from './collision.js';

/**
 * Shared arcade-sim vehicle physics for White Sedan Car and Auto-Rickshaw.
 * Input: { moveZ (forward/back), moveX (steer left/right) } in camera/local space.
 */
export function stepVehicleSimulation(vehicle, input, dtSec) {
  const isAuto = vehicle.type === 'auto' || vehicle.type === 'auto_black';
  const isBus = vehicle.type === 'ama_bus';
  const isBike = vehicle.type === 'bike';
  const maxSpeed = isBus
    ? GAME_CONFIG.CAR_MAX_SPEED * 0.85
    : isBike
      ? GAME_CONFIG.CAR_MAX_SPEED * 1.15
      : isAuto
        ? GAME_CONFIG.AUTO_MAX_SPEED
        : GAME_CONFIG.CAR_MAX_SPEED;
  const accel = isBus ? GAME_CONFIG.CAR_ACCEL * 0.65 : isAuto ? GAME_CONFIG.AUTO_ACCEL : GAME_CONFIG.CAR_ACCEL;
  const turnSpeed = isBus
    ? GAME_CONFIG.CAR_TURN_SPEED * 0.72
    : isBike
      ? GAME_CONFIG.AUTO_TURN_SPEED * 1.1
      : isAuto
        ? GAME_CONFIG.AUTO_TURN_SPEED
        : GAME_CONFIG.CAR_TURN_SPEED;
  const radius = isBus ? 2.1 : isBike ? 0.75 : isAuto ? 1.05 : 1.35;

  // Throttle/brake: forward input (negative Z from W/joystick-up means +throttle)
  const throttle = -(Number(input?.throttle) || 0);
  const steer = -(Number(input?.steer) || 0);

  if (Math.abs(throttle) > 0.05) {
    vehicle.speed += throttle * accel * dtSec;
  } else {
    // Natural rolling friction
    vehicle.speed *= Math.max(0, 1 - 3.2 * dtSec);
    if (Math.abs(vehicle.speed) < 0.08) vehicle.speed = 0;
  }

  vehicle.speed = Math.max(-maxSpeed * 0.42, Math.min(maxSpeed, vehicle.speed));

  // Steering scales with speed (reverse flips steering)
  if (Math.abs(vehicle.speed) > 0.25 && Math.abs(steer) > 0.05) {
    const dir = vehicle.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, Math.abs(vehicle.speed) / 4.5);
    vehicle.yaw += steer * turnSpeed * speedFactor * dir * dtSec;
  }

  const nextX = vehicle.x + Math.sin(vehicle.yaw) * vehicle.speed * dtSec;
  const nextZ = vehicle.z + Math.cos(vehicle.yaw) * vehicle.speed * dtSec;

  const resolved = resolveWorldCollision(nextX, 0, nextZ, radius, 1.6);
  const hitWall = Math.hypot(resolved.x - nextX, resolved.z - nextZ) > 0.02;
  vehicle.x = resolved.x;
  vehicle.z = resolved.z;
  if (hitWall) {
    vehicle.speed *= 0.35;
  }
}
