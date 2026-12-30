// Real OpenStreetMap Baramunda Bus Stand & Maa Kali Temple Road district (Bhubaneswar).
// Combines real OSM road network, bus station/parks, and buildings with street-level
// props modeled after the Baramunda Street View reference.
import { BARAMUNDA_OSM } from './baramunda-osm.js';

const { bounds } = BARAMUNDA_OSM.meta;

// Real OSM buildings inside bounds (exclude >60m hollow terminal AABB from solid box blocking)
const buildingSolids = BARAMUNDA_OSM.buildings
  .filter((b) => Math.abs(b.x) <= 240 && Math.abs(b.z) <= 240)
  .map((b) => ({
    id: `osm_b_${b.osmId}`,
    osmId: b.osmId,
    name: b.name,
    x: b.x,
    y: b.h / 2,
    z: b.z,
    w: b.w,
    h: b.h,
    d: b.d,
    isHollowComplex: b.w > 60 && b.d > 60,
    polygon: b.polygon,
    color: b.osmId % 2 === 0 ? 0xe5d8c5 : 0xd3c2ab,
    kind: 'building',
  }));

// Designed street-level Baramunda landmarks & shops (120m+ stretch from Maa Kali Temple to Baramunda ISBT)
const designedSolids = [
  // Maa Kali Temple compound & Odisha Shikhara Temple on north/left side of road near origin
  { id: 'baramunda_temple_hall', x: -10, y: 2.0, z: -13, w: 12, h: 4.0, d: 7, color: 0xe8dfd1, kind: 'temple_hall' },
  { id: 'baramunda_temple_base', x: 3, y: 2.2, z: -13, w: 7, h: 4.4, d: 7, color: 0xf8fafc, kind: 'temple' },
  // Roadside shops & stalls extending 100m+ along Maa Kali Temple Road toward Baramunda Bus Stand
  { id: 'shop_row_1', x: 24, y: 2.1, z: -13.5, w: 12, h: 4.2, d: 6.5, color: 0xeadbc8, kind: 'shop' },
  { id: 'shop_row_2', x: 42, y: 2.2, z: -13.5, w: 12, h: 4.4, d: 6.5, color: 0xdbeafe, kind: 'shop' },
  { id: 'shop_row_3', x: 60, y: 2.1, z: -13.5, w: 12, h: 4.2, d: 6.5, color: 0xfef3c7, kind: 'shop' },
  { id: 'shop_row_4', x: 78, y: 2.3, z: -13.5, w: 12, h: 4.6, d: 6.5, color: 0xe2e8f0, kind: 'shop' },
  { id: 'shop_row_5', x: 96, y: 2.2, z: -13.5, w: 12, h: 4.4, d: 6.5, color: 0xfde68a, kind: 'shop' },
  // Baramunda Bus Stand shaded bays
  { id: 'isbt_bay_1', x: 56, y: 2.4, z: 54, w: 18, h: 4.8, d: 7, color: 0xcbd5e1, kind: 'bus_bay' },
  { id: 'isbt_bay_2', x: 56, y: 2.4, z: 74, w: 18, h: 4.8, d: 7, color: 0xcbd5e1, kind: 'bus_bay' },
];

const boundarySolids = [
  { id: 'wall_n', x: 0, y: 2.5, z: bounds.minZ - 0.5, w: 522, h: 5, d: 1, color: 0x475569, kind: 'boundary' },
  { id: 'wall_s', x: 0, y: 2.5, z: bounds.maxZ + 0.5, w: 522, h: 5, d: 1, color: 0x475569, kind: 'boundary' },
  { id: 'wall_w', x: bounds.minX - 0.5, y: 2.5, z: 0, w: 1, h: 5, d: 522, color: 0x475569, kind: 'boundary' },
  { id: 'wall_e', x: bounds.maxX + 0.5, y: 2.5, z: 0, w: 1, h: 5, d: 522, color: 0x475569, kind: 'boundary' },
];

const solids = [
  ...boundarySolids,
  ...buildingSolids.filter((b) => !b.isHollowComplex),
  ...designedSolids,
];

function isClear(x, z, margin = 2.5) {
  if (x < bounds.minX + 12 || x > bounds.maxX - 12 || z < bounds.minZ + 12 || z > bounds.maxZ - 12) {
    return false;
  }
  for (const s of solids) {
    if (s.kind === 'boundary') continue;
    if (Math.abs(x - s.x) < s.w / 2 + margin && Math.abs(z - s.z) < s.d / 2 + margin) {
      return false;
    }
  }
  return true;
}

// Collect real OSM road points for spawns
const roadCandidates = [];
for (const r of BARAMUNDA_OSM.roads) {
  for (const pt of r.points) {
    if (isClear(pt.x, pt.z, 2.5)) {
      roadCandidates.push(pt);
    }
  }
}

function pickClearNear(targetX, targetZ, exclude = []) {
  let best = null;
  let bestDist = Infinity;
  for (const pt of roadCandidates) {
    if (exclude.some((e) => Math.hypot(pt.x - e.x, pt.z - e.z) < 10)) continue;
    const d = Math.hypot(pt.x - targetX, pt.z - targetZ);
    if (d < bestDist) {
      bestDist = d;
      best = pt;
    }
  }
  return best ? { x: best.x, y: 0.2, z: best.z } : { x: targetX, y: 0.2, z: targetZ };
}

// Police spawn right near Baramunda Street View reference (0, 0) facing the temple/road;
// Chor spawns down the road near Baramunda Bus Stand loop.
const policeSpawn1 = pickClearNear(-6, 0);
const policeSpawn2 = pickClearNear(18, 2, [policeSpawn1]);
const policeSpawn3 = pickClearNear(-24, 4, [policeSpawn1, policeSpawn2]);
const chorSpawn = pickClearNear(48, 36, [policeSpawn1, policeSpawn2, policeSpawn3]);

// Initial driveable vehicles placed along real Baramunda roads
const initialVehicles = [
  { id: 'car_1', type: 'car', x: 8, y: 0, z: 1.5, yaw: Math.PI / 2 },       // White Sedan Car near temple road
  { id: 'auto_1', type: 'auto', x: -12, y: 0, z: -4.2, yaw: Math.PI / 2 },   // Green/Yellow Auto-Rickshaw parked left
  { id: 'auto_2', type: 'auto', x: -19, y: 0, z: -4.2, yaw: Math.PI / 2 },   // Second Auto-Rickshaw
  { id: 'car_2', type: 'car', x: 42, y: 0, z: 42, yaw: 0 },                  // White Sedan near Bus Stand
  { id: 'auto_3', type: 'auto', x: 36, y: 0, z: 24, yaw: Math.PI },          // Auto near Bus Stand road
];

export const LEVEL_DATA = {
  version: '4.0.0-baramunda',
  meta: BARAMUNDA_OSM.meta,
  bounds,
  spawns: {
    chor: chorSpawn,
    police: [policeSpawn1, policeSpawn2, policeSpawn3],
  },
  initialVehicles,
  solids,
  buildings: buildingSolids,
  designedSolids,
  roads: BARAMUNDA_OSM.roads,
  parks: BARAMUNDA_OSM.parks,
  landmarks: BARAMUNDA_OSM.landmarks,
};
