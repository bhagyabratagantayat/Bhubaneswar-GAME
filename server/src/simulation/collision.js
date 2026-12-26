import { LEVEL_DATA } from '../../../src/game/level/bhubaneswar-level.js';

/**
 * Resolves horizontal (XZ) cylinder/AABB collision and vertical floor support
 * against LEVEL_DATA.solids and arena bounds.
 */
export function resolveWorldCollision(x, y, z, radius, height, solids = LEVEL_DATA.solids) {
  let nx = x;
  let ny = y;
  let nz = z;
  let floorY = 0;

  for (const s of solids) {
    const halfW = s.w / 2;
    const halfH = s.h / 2;
    const halfD = s.d / 2;
    const minX = s.x - halfW;
    const maxX = s.x + halfW;
    const minY = s.y - halfH;
    const maxY = s.y + halfH;
    const minZ = s.z - halfD;
    const maxZ = s.z + halfD;

    // Check if player is within XZ footprint (with radius)
    const closestX = Math.max(minX, Math.min(nx, maxX));
    const closestZ = Math.max(minZ, Math.min(nz, maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      // Standing on top of solid?
      if (ny >= maxY - 0.35 && ny <= maxY + 0.25) {
        if (maxY > floorY) floorY = maxY;
        continue;
      }
      // Vertical overlap with solid body -> push out horizontally
      if (ny < maxY - 0.1 && ny + height > minY + 0.05) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        } else {
          // Inside box center: push out along shallowest axis
          const penLeft = Math.abs(nx - minX);
          const penRight = Math.abs(maxX - nx);
          const penFront = Math.abs(nz - minZ);
          const penBack = Math.abs(maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) nx = minX - radius;
          else if (minPen === penRight) nx = maxX + radius;
          else if (minPen === penFront) nz = minZ - radius;
          else nz = maxZ + radius;
        }
      }
    }
  }

  // Clamp inside arena bounds
  const b = LEVEL_DATA.bounds;
  nx = Math.max(b.minX + radius, Math.min(b.maxX - radius, nx));
  nz = Math.max(b.minZ + radius, Math.min(b.maxZ - radius, nz));

  return { x: nx, y: ny, z: nz, floorY };
}

/**
 * Ray-AABB intersection test for line-of-sight between two player positions.
 */
export function hasLineOfSight(a, b, solids = LEVEL_DATA.solids) {
  const ox = a.x;
  const oy = a.y + 1.15;
  const oz = a.z;
  const dx = b.x - ox;
  const dy = b.y + 1.15 - oy;
  const dz = b.z - oz;

  for (const s of solids) {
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
      [ox, dx, minX, maxX],
      [oy, dy, minY, maxY],
      [oz, dz, minZ, maxZ],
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
    if (hit && tmin < 1 && tmax > 0) {
      return false;
    }
  }
  return true;
}
