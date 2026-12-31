import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { resolveWorldCollision } from './collision.js';

export function getVehicleHalfExtents(type) {
  if (type === 'ama_bus') return { halfW: 1.24, halfL: 4.32 };
  if (type === 'bike') return { halfW: 0.4, halfL: 0.78 };
  if (type === 'auto' || type === 'auto_black') return { halfW: 0.72, halfL: 1.25 };
  return { halfW: 0.97, halfL: 2.15 };
}

export function getVehicleRadius(type) {
  return getVehicleHalfExtents(type).halfW;
}

/**
 * 2D Oriented Bounding Box (OBB) overlap test using SAT.
 * Returns { nx, nz, overlap } pointing from `b` toward `a`, or null when separated.
 */
function testObbOverlap(ax, az, aYaw, aExt, bx, bz, bYaw, bExt) {
  const afx = Math.sin(aYaw);
  const afz = Math.cos(aYaw);
  const arx = afz;
  const arz = -afx;

  const bfx = Math.sin(bYaw);
  const bfz = Math.cos(bYaw);
  const brx = bfz;
  const brz = -bfx;

  const dx = ax - bx;
  const dz = az - bz;

  const maxReach = Math.hypot(aExt.halfW, aExt.halfL) + Math.hypot(bExt.halfW, bExt.halfL);
  if (dx * dx + dz * dz >= maxReach * maxReach) return null;

  const axes = [
    [arx, arz],
    [afx, afz],
    [brx, brz],
    [bfx, bfz],
  ];

  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  for (const [ux, uz] of axes) {
    const dist = dx * ux + dz * uz;
    const projA =
      aExt.halfW * Math.abs(arx * ux + arz * uz) +
      aExt.halfL * Math.abs(afx * ux + afz * uz);
    const projB =
      bExt.halfW * Math.abs(brx * ux + brz * uz) +
      bExt.halfL * Math.abs(bfx * ux + bfz * uz);
    const overlap = projA + projB - Math.abs(dist);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = dist >= 0 ? 1 : -1;
      bestNx = ux * sign;
      bestNz = uz * sign;
    }
  }

  return { nx: bestNx, nz: bestNz, overlap: minOverlap };
}

function resolveVehicleWorldCollision(x, z, yaw, ext) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const r = ext.halfW;
  const endOffset = Math.max(0, ext.halfL - r);
  const sampleOffsets = endOffset > 0.05 ? [0, endOffset, -endOffset] : [0];

  let nx = x;
  let nz = z;
  let totalPushX = 0;
  let totalPushZ = 0;

  for (const off of sampleOffsets) {
    const px = nx + fx * off;
    const pz = nz + fz * off;
    const res = resolveWorldCollision(px, 0, pz, r, 1.6);
    const pushX = res.x - px;
    const pushZ = res.z - pz;
    if (Math.abs(pushX) > 1e-4 || Math.abs(pushZ) > 1e-4) {
      nx += pushX;
      nz += pushZ;
      totalPushX += pushX;
      totalPushZ += pushZ;
    }
  }

  return { x: nx, z: nz, pushX: totalPushX, pushZ: totalPushZ };
}

/**
 * Shared arcade-sim vehicle physics with capsule world collision + exact 2D OBB vehicle-to-vehicle collision.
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
  const ext = getVehicleHalfExtents(vehicle.type);

  // Throttle/brake: forward input (negative Z from W/joystick-up means +throttle)
  const throttle = Math.max(-1, Math.min(1, -(Number(input?.throttle) || 0)));
  const steer = Math.max(-1, Math.min(1, -(Number(input?.steer) || 0)));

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

  const fwdX = Math.sin(vehicle.yaw);
  const fwdZ = Math.cos(vehicle.yaw);
  let nextX = vehicle.x + fwdX * vehicle.speed * dtSec;
  let nextZ = vehicle.z + fwdZ * vehicle.speed * dtSec;
  let anyCollision = false;
  let maxImpactDot = 0;

  // Vehicle-to-vehicle OBB separation matching visual dimensions so passing beside a bus/car feels natural
  for (const other of otherVehicles) {
    if (!other || other.id === vehicle.id) continue;
    const otherExt = getVehicleHalfExtents(other.type);
    const hit = testObbOverlap(nextX, nextZ, vehicle.yaw, ext, other.x, other.z, other.yaw || 0, otherExt);
    if (hit) {
      anyCollision = true;
      nextX += hit.nx * hit.overlap;
      nextZ += hit.nz * hit.overlap;
      const dot = Math.abs(fwdX * hit.nx + fwdZ * hit.nz);
      if (dot > maxImpactDot) maxImpactDot = dot;
    }
  }

  const worldHit = resolveVehicleWorldCollision(nextX, nextZ, vehicle.yaw, ext);
  const wallPushMag = Math.hypot(worldHit.pushX, worldHit.pushZ);
  if (wallPushMag > 0.015) {
    anyCollision = true;
    const wnx = worldHit.pushX / wallPushMag;
    const wnz = worldHit.pushZ / wallPushMag;
    const dot = Math.abs(fwdX * wnx + fwdZ * wnz);
    if (dot > maxImpactDot) maxImpactDot = dot;
  }

  vehicle.x = worldHit.x;
  vehicle.z = worldHit.z;

  if (anyCollision) {
    if (maxImpactDot > 0.45) {
      // Head-on or steep angled impact: realistic slowdown proportional to impact angle
      vehicle.speed *= Math.max(0.25, 1 - maxImpactDot * 0.72);
    } else {
      // Side scrape along a vehicle, curb, or wall: smooth sliding without killing speed
      vehicle.speed *= Math.max(0.85, 1 - (0.35 + maxImpactDot * 1.4) * dtSec);
    }
  }
}
