// Real OpenStreetMap Bhubaneswar district (Raj Mahal / Market Building / Unit 2).
// Converts real OSM building footprints, road segments, and landmarks into shared
// Three.js + Rapier + Colyseus collision & chunked world data.
import { BHUBANESWAR_OSM } from './bhubaneswar-osm.js';

const { bounds } = BHUBANESWAR_OSM.meta;

const buildingSolids = BHUBANESWAR_OSM.buildings
  .filter((b) => Math.abs(b.x) <= 210 && Math.abs(b.z) <= 210)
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
  polygon: b.polygon,
  color: b.osmId % 2 === 0 ? 0xd9cbb8 : 0xc2b09c, // Warm Bhubaneswar sandstone/plaster
  kind: 'building',
}));

const boundarySolids = [
  { id: 'wall_n', x: 0, y: 2.5, z: bounds.minZ - 0.5, w: 442, h: 5, d: 1, color: 0x334155, kind: 'boundary' },
  { id: 'wall_s', x: 0, y: 2.5, z: bounds.maxZ + 0.5, w: 442, h: 5, d: 1, color: 0x334155, kind: 'boundary' },
  { id: 'wall_w', x: bounds.minX - 0.5, y: 2.5, z: 0, w: 1, h: 5, d: 442, color: 0x334155, kind: 'boundary' },
  { id: 'wall_e', x: bounds.maxX + 0.5, y: 2.5, z: 0, w: 1, h: 5, d: 442, color: 0x334155, kind: 'boundary' },
];

const solids = [...boundarySolids, ...buildingSolids];

function isClear(x, z, margin = 2.5) {
  if (x < bounds.minX + 10 || x > bounds.maxX - 10 || z < bounds.minZ + 10 || z > bounds.maxZ - 10) {
    return false;
  }
  for (const b of buildingSolids) {
    if (Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) {
      return false;
    }
  }
  return true;
}

// Collect candidate spawn points directly from real OSM road nodes
const roadCandidates = [];
for (const r of BHUBANESWAR_OSM.roads) {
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
    if (exclude.some((e) => Math.hypot(pt.x - e.x, pt.z - e.z) < 8)) continue;
    const d = Math.hypot(pt.x - targetX, pt.z - targetZ);
    if (d < bestDist) {
      bestDist = d;
      best = pt;
    }
  }
  return best ? { x: best.x, y: 0.2, z: best.z } : { x: 0, y: 0.2, z: 0 };
}

const chorSpawn = pickClearNear(-45, -45);
const policeSpawn1 = pickClearNear(40, 40, [chorSpawn]);
const policeSpawn2 = pickClearNear(55, 25, [chorSpawn, policeSpawn1]);
const policeSpawn3 = pickClearNear(25, 55, [chorSpawn, policeSpawn1, policeSpawn2]);

export const LEVEL_DATA = {
  version: '3.2.0-osm',
  meta: BHUBANESWAR_OSM.meta,
  bounds,
  spawns: {
    chor: chorSpawn,
    police: [policeSpawn1, policeSpawn2, policeSpawn3],
  },
  solids,
  buildings: buildingSolids,
  roads: BHUBANESWAR_OSM.roads,
  parks: BHUBANESWAR_OSM.parks,
  water: BHUBANESWAR_OSM.water,
  landmarks: BHUBANESWAR_OSM.landmarks,
};
