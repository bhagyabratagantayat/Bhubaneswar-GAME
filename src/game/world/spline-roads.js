import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';

/**
 * Generates a smooth terrain-aligned road ribbon geometry from OSM polyline points
 * using a centripetal CatmullRomCurve3 spline with subtle drainage camber (raised center crown).
 */
export function buildSplineRoadGeometry(points, width = 10, yOffset = 0.08) {
  if (!points || points.length < 2) return null;

  const ctrlPts = [];
  for (const p of points) {
    ctrlPts.push(new THREE.Vector3(p.x, getTerrainHeight(p.x, p.z) + yOffset, p.z));
  }

  const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal');
  const approxLen = curve.getLength();
  const segments = Math.max(8, Math.min(96, Math.ceil(approxLen / 16)));
  const sampled = curve.getPoints(segments);

  const positions = [];
  const uvs = [];
  const indices = [];
  const half = width / 2;
  const camberHeight = 0.055; // Subtle realistic road crown
  let distAcc = 0;

  for (let i = 0; i < sampled.length; i++) {
    const p = sampled[i];
    if (i > 0) distAcc += p.distanceTo(sampled[i - 1]);

    const prev = sampled[Math.max(0, i - 1)];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;

    const lx = p.x + nx * half;
    const lz = p.z + nz * half;
    const rx = p.x - nx * half;
    const rz = p.z - nz * half;
    const ly = getTerrainHeight(lx, lz) + yOffset;
    const ry = getTerrainHeight(rx, rz) + yOffset;
    const edgeY = Math.max(p.y, (ly + ry) * 0.5);

    // 3 vertices across width: left edge, raised crown center, right edge
    positions.push(lx, edgeY, lz);
    positions.push(p.x, edgeY + camberHeight, p.z);
    positions.push(rx, edgeY, rz);

    const v = distAcc / 14;
    uvs.push(0, v, 0.5, v, 1, v);

    if (i > 0) {
      const prevBase = (i - 1) * 3;
      const curBase = i * 3;
      // Left lane strip
      indices.push(prevBase, prevBase + 1, curBase, prevBase + 1, curBase + 1, curBase);
      // Right lane strip
      indices.push(prevBase + 1, prevBase + 2, curBase + 1, prevBase + 2, curBase + 2, curBase + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
