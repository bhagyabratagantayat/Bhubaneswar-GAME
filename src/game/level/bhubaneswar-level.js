// Real OpenStreetMap Baramunda Bus Stand & Maa Kali Temple Road district (Bhubaneswar).
// Combines real OSM road network, bus station/parks, and buildings with street-level
// props modeled after the Baramunda Street View reference.
import { BARAMUNDA_OSM } from './baramunda-osm.js';

// Full OpenStreetMap NH-16 Corridor bounds: Khandagiri Square -> Baramunda ISBT -> Fire Station Square
const { bounds } = BARAMUNDA_OSM.meta;

// Real OSM buildings inside NH-16 corridor bounds (exclude >60m hollow terminal AABB from solid box blocking)
const buildingSolids = BARAMUNDA_OSM.buildings
  .filter((b) => b.x >= bounds.minX && b.x <= bounds.maxX && b.z >= bounds.minZ && b.z <= bounds.maxZ)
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

// Designed street-level Baramunda landmarks & shops (Zone 1 Travel Shops -> Zone 2 Maa Kali Temple -> Zone 3 Baramunda ISBT)
const designedSolids = [
  // Zone 1: Travel Agencies & Ticket Counters (x = -56 to -20, z = -13.5)
  { id: 'shop_tripathy', x: -49, y: 2.3, z: -13.5, w: 12, h: 4.6, d: 6.5, color: 0x1f2937, kind: 'shop_tripathy' },
  { id: 'shop_asianbus', x: -35, y: 3.1, z: -13.5, w: 13, h: 6.2, d: 6.5, color: 0x0284c7, kind: 'shop_asianbus' },
  { id: 'shop_mahadev', x: -22, y: 2.4, z: -13.5, w: 11, h: 4.8, d: 6.5, color: 0xfacc15, kind: 'shop_mahadev' },
  // Zone 2: Maa Kali Temple compound & Odisha Shikhara Temple (x = -12 to +8)
  { id: 'baramunda_temple_hall', x: -8, y: 2.0, z: -13.5, w: 11, h: 4.0, d: 6.5, color: 0xe8dfd1, kind: 'temple_hall' },
  { id: 'baramunda_temple_base', x: 3, y: 2.2, z: -13.5, w: 7, h: 4.4, d: 7, color: 0xf8fafc, kind: 'temple' },
  // Zone 3: Baramunda ISBT Bus Terminal (MAP.mp4 + Google Earth right side)
  { id: 'isbt_terminal_main', x: 60, y: 3.6, z: -16.5, w: 68, h: 7.2, d: 10, color: 0x334155, kind: 'isbt_terminal' },
  // South U-Turn Cul-de-Sac Central Island (exact loop at bottom of Google Earth blue-marked road)
  { id: 'uturn_island', x: 89, y: 0.5, z: 0, w: 3.4, h: 1.0, d: 3.4, color: 0x2f7d32, kind: 'island' },
  // Baramunda Bus Stand shaded bays
  { id: 'isbt_bay_1', x: 56, y: 2.4, z: 54, w: 18, h: 4.8, d: 7, color: 0xcbd5e1, kind: 'bus_bay' },
  { id: 'isbt_bay_2', x: 56, y: 2.4, z: 74, w: 18, h: 4.8, d: 7, color: 0xcbd5e1, kind: 'bus_bay' },
];

const boundarySolids = [
  { id: 'wall_n', x: -350, y: 2.5, z: bounds.minZ - 1, w: 2420, h: 5, d: 2, color: 0x475569, kind: 'boundary' },
  { id: 'wall_s', x: -350, y: 2.5, z: bounds.maxZ + 1, w: 2420, h: 5, d: 2, color: 0x475569, kind: 'boundary' },
  { id: 'wall_w', x: bounds.minX - 1, y: 2.5, z: 600, w: 2, h: 5, d: 3120, color: 0x475569, kind: 'boundary' },
  { id: 'wall_e', x: bounds.maxX + 1, y: 2.5, z: 600, w: 2, h: 5, d: 3120, color: 0x475569, kind: 'boundary' },
  { id: 'hedge_zone1', x: -37, y: 0.6, z: -6.1, w: 42, h: 1.2, d: 0.9, color: 0x2f7d32, kind: 'hedge' },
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

// Spawn directly on the paved Baramunda Corridor facing Maa Kali Temple & Baramunda ISBT
const policeSpawn1 = { x: -6, y: 0.2, z: 0.5 };
const policeSpawn2 = { x: 12, y: 0.2, z: 2.2 };
const policeSpawn3 = { x: -22, y: 0.2, z: -2.0 };
const chorSpawn = { x: 32, y: 0.2, z: -1.5 };

// Initial driveable vehicles placed cleanly inside the enclosed Baramunda Corridor
const initialVehicles = [
  { id: 'suv_1', type: 'suv', x: 4, y: 0, z: 2.2, yaw: Math.PI / 2 },                // Red/Black Brezza SUV (OD 02 CZ 2366)
  { id: 'car_1', type: 'car', x: 14, y: 0, z: -1.8, yaw: Math.PI / 2 },             // White Sedan Car near temple road
  { id: 'bike_1', type: 'bike', x: -2, y: 0, z: -4.4, yaw: Math.PI / 2 },           // Royal Enfield Motorcycle
  { id: 'ama_bus_1', type: 'ama_bus', x: 26, y: 0, z: 2.4, yaw: Math.PI / 2 },      // Driveable Green/White AMA Electric Bus
  { id: 'auto_1', type: 'auto', x: -10, y: 0, z: -3.8, yaw: Math.PI / 2 },          // Green/Yellow Auto near temple
  { id: 'auto_2', type: 'auto', x: -16, y: 0, z: -3.8, yaw: Math.PI / 2 },          // Second Green/Yellow Auto
  { id: 'auto_black_1', type: 'auto_black', x: -32, y: 0, z: -3.8, yaw: Math.PI / 2 }, // Black/Yellow Auto at asianbus.in
  { id: 'auto_black_2', type: 'auto_black', x: 38, y: 0, z: -3.8, yaw: Math.PI / 2 },  // Black/Yellow Auto at ISBT entrance
  { id: 'car_2', type: 'car', x: 56, y: 0, z: 2.2, yaw: -Math.PI / 2 },             // White Sedan near ISBT east
  { id: 'auto_3', type: 'auto', x: 70, y: 0, z: -3.5, yaw: -Math.PI / 2 },          // Auto near ISBT east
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
  waters: BARAMUNDA_OSM.waters || [],
  landmarks: BARAMUNDA_OSM.landmarks,
};
