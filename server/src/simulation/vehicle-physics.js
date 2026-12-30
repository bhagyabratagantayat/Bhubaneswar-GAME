import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { resolveWorldCollision } from './collision.js';

export function getVehicleRadius(type) {
  if (type === 'ama_bus') return 2.15;
  if (type === 'bike') return 0.72;
  if (type === 'auto' || type === 'auto_black') return 1.08;
  return 1.38;
}

/**
 * Shared arcade-sim vehicle physics with world solid collision + vehicle-to-vehicle collision.
 */
export function stepVehicleSimulation(vehicle, input, dtSec, otherVehicles = []) {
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
  const radius = getVehicleRadius(vehicle.type);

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

  let nextX = vehicle.x + Math.sin(vehicle.yaw) * vehicle.speed * dtSec;
  let nextZ = vehicle.z + Math.cos(vehicle.yaw) * vehicle.speed * dtSec;
  let collided = false;

  // Vehicle-to-vehicle separation so cars/buses/autos never clip into each other
  for (const other of otherVehicles) {
    if (!other || other.id === vehicle.id) continue;
    const minDist = radius + getVehicleRadius(other.type);
    const dx = nextX - other.x;
    const dz = nextZ - other.z;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist) {
      collided = true;
      const nx = dist > 1e-4 ? dx / dist : 1;
      const nz = dist > 1e-4 ? dz / dist : 0;
      nextX = other.x + nx * minDist;
      nextZ = other.z + nz * minDist;
    }
  }

  const resolved = resolveWorldCollision(nextX, 0, nextZ, radius, 1.6);
  const hitWall = Math.hypot(resolved.x - nextX, resolved.z - nextZ) > 0.015;
  vehicle.x = resolved.x;
  vehicle.z = resolved.z;
  if (hitWall || collided) {
    vehicle.speed *= 0.25;
  }
}
