// Fetches real OpenStreetMap buildings, roads, parks, water, and landmarks
// for Baramunda Bus Stand & Maa Kali Temple Road, Bhubaneswar.
import { writeFileSync } from 'node:fs';

const BBOX = '20.2520,85.7740,20.3600,85.8260'; // Patia Station -> Jaydev Vihar -> Fire Station -> Baramunda ISBT -> Khandagiri
const BARAMUNDA_BBOX = '20.2690,85.7870,20.2825,85.8010'; // Rich 3D buildings covering Baramunda ISBT <-> NH-16 <-> Fire Station
const ORIGIN = { lat: 20.2748122, lng: 85.7924945 }; // Baramunda Street View reference coordinate
const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LNG = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;

function toWorld(lat, lng) {
  return {
    x: Number(((lng - ORIGIN.lng) * METERS_PER_DEG_LNG).toFixed(2)),
    z: Number((-(lat - ORIGIN.lat) * METERS_PER_DEG_LAT).toFixed(2)),
  };
}

const query = `
[out:json][timeout:60];
(
  way["building"](${BARAMUNDA_BBOX});
  way["highway"~"trunk|trunk_link|primary|primary_link"](${BBOX});
  way["natural"="water"](${BBOX});
  way["leisure"~"park|garden"](${BARAMUNDA_BBOX});
  way["amenity"="bus_station"](${BARAMUNDA_BBOX});
  node["name"]["railway"="station"](${BBOX});
  node["name"]["amenity"~"bus_station|place_of_worship"](${BARAMUNDA_BBOX});
);
out body;
>;
out skel qt;
`;

const endpoints = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

let data = null;
for (const url of endpoints) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'User-Agent': 'ChorDharaBaramunda/1.0',
      },
      body: 'data=' + encodeURIComponent(query),
    });
    if (res.ok) {
      data = await res.json();
      break;
    }
  } catch {
    // try mirror
  }
}

if (!data?.elements) {
  throw new Error('Failed to fetch Baramunda OSM data');
}

const nodes = new Map();
for (const el of data.elements) {
  if (el.type === 'node') {
    nodes.set(el.id, { lat: el.lat, lng: el.lon, tags: el.tags || {} });
  }
}

const buildings = [];
const roads = [];
const parks = [];
const waters = [];
const landmarks = [];

for (const el of data.elements) {
  if (el.type === 'node' && el.tags?.name && /^[\x20-\x7E]+$/.test(el.tags.name)) {
    const pt = toWorld(el.lat, el.lon);
    landmarks.push({
      osmId: el.id,
      name: el.tags.name,
      lat: el.lat,
      lng: el.lon,
      x: pt.x,
      z: pt.z,
      kind: el.tags.amenity || el.tags.highway || el.tags.shop || 'landmark',
    });
    continue;
  }

  if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;
  const pts = el.nodes.map((nid) => nodes.get(nid)).filter(Boolean).map((n) => toWorld(n.lat, n.lng));
  if (pts.length < 2) continue;

  const tags = el.tags || {};
  if (tags.building && pts.length >= 3) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const w = Number((maxX - minX).toFixed(2));
    const d = Number((maxZ - minZ).toFixed(2));
    if (w < 2 || d < 2) continue;

    let height = 7.0;
    let heightSource = 'fallback';
    if (tags.height && !Number.isNaN(parseFloat(tags.height))) {
      height = Math.max(3.5, Math.min(35, parseFloat(tags.height)));
      heightSource = 'osm_height';
    } else if (tags['building:levels'] && !Number.isNaN(parseFloat(tags['building:levels']))) {
      height = Math.max(3.5, Math.min(35, parseFloat(tags['building:levels']) * 3.2));
      heightSource = 'osm_levels';
    } else {
      height = 5.0 + (el.id % 4) * 2.4;
    }

    buildings.push({
      osmId: el.id,
      name: tags.name || null,
      amenity: tags.amenity || tags.shop || null,
      polygon: pts.slice(0, 24),
      x: Number(((minX + maxX) / 2).toFixed(2)),
      z: Number(((minZ + maxZ) / 2).toFixed(2)),
      w,
      d,
      h: Number(height.toFixed(1)),
      heightSource,
    });
  } else if (tags.highway) {
    roads.push({
      osmId: el.id,
      name: tags.name || null,
      kind: tags.highway,
      points: pts,
    });
  } else if (tags.natural === 'water' && pts.length >= 3) {
    waters.push({
      osmId: el.id,
      name: tags.name || null,
      polygon: pts.slice(0, 28),
    });
  } else if ((tags.leisure || tags.amenity === 'bus_station') && pts.length >= 3) {
    parks.push({
      osmId: el.id,
      name: tags.name || null,
      kind: tags.amenity || tags.leisure,
      polygon: pts.slice(0, 24),
    });
  }
}

const out = {
  meta: {
    city: 'Bhubaneswar, Odisha, India',
    district: 'Patia Station — Jaydev Vihar — Fire Station — Baramunda ISBT — Khandagiri',
    source: 'OpenStreetMap contributors via Overpass API',
    attribution: '© OpenStreetMap contributors',
    origin: ORIGIN,
    bbox: BBOX,
    scale: '1 world unit = 1 meter',
    bounds: { minX: -1950, maxX: 3500, minZ: -9500, maxZ: 2550 },
  },
  buildings,
  roads,
  parks,
  waters,
  landmarks: landmarks.slice(0, 40),
};

writeFileSync(
  'src/game/level/baramunda-osm.js',
  `// Auto-generated from real OpenStreetMap data (${out.meta.district}).\nexport const BARAMUNDA_OSM = ${JSON.stringify(out)};\n`,
  'utf8'
);

console.log(
  `Saved src/game/level/baramunda-osm.js: ${buildings.length} buildings, ${roads.length} roads, ${parks.length} parks/stations, ${waters.length} water bodies, ${out.landmarks.length} landmarks.`
);
