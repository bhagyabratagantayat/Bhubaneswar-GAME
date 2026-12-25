import { writeFileSync } from 'node:fs';
// Fetches real named OSM features in central Bhubaneswar via Overpass API.
const query = `
[out:json][timeout:25];
(
  node["name"]["amenity"~"bus_station|university|hospital|marketplace|place_of_worship|library|cinema"](20.235,85.805,20.315,85.865);
  node["name"]["railway"~"station|halt"](20.235,85.805,20.315,85.865);
  node["name"]["leisure"~"park|stadium|garden"](20.235,85.805,20.315,85.865);
  node["name"]["tourism"~"museum|attraction"](20.235,85.805,20.315,85.865);
  node["name"]["highway"="bus_stop"](20.235,85.805,20.315,85.865);
  way["name"]["leisure"~"park|stadium"](20.235,85.805,20.315,85.865);
  way["name"]["railway"="station"](20.235,85.805,20.315,85.865);
);
out center 150;
`;

const res = await fetch('https://overpass.kumi.systems/api/interpreter', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Accept': 'application/json',
    'User-Agent': 'ChorDharaGame/1.0 (local-dev)',
  },
  body: 'data=' + encodeURIComponent(query),
});

if (!res.ok) {
  throw new Error(`Overpass failed: ${res.status} ${res.statusText}`);
}

const data = await res.json();
const seenNames = new Set();
const items = [];

for (const el of data.elements) {
  const name = el.tags?.['name:en'] || el.tags?.name;
  if (!name || !/^[\x20-\x7E]+$/.test(name)) continue; // clean ASCII names
  const key = name.toLowerCase().trim();
  if (seenNames.has(key)) continue;
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (!lat || !lng) continue;
  seenNames.add(key);
  items.push({
    osmType: el.type,
    osmId: el.id,
    name: name.trim(),
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    tag: el.tags?.railway || el.tags?.leisure || el.tags?.tourism || el.tags?.highway || el.tags?.amenity || 'landmark',
  });
}

writeFileSync('scripts/osm-raw.json', JSON.stringify(items, null, 2), 'utf8');
console.log(`Found ${items.length} unique named ASCII spots. Saved scripts/osm-raw.json.`);
