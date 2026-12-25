import { readFileSync, writeFileSync } from 'node:fs';
import { isGraphConnected, findValidStartPositions } from '../src/core/graph.js';

const buf = readFileSync('scripts/osm-raw.json');
const rawText = buf.includes(0) ? buf.toString('utf16le') : buf.toString('utf8');
const jsonStart = rawText.indexOf('[');
const candidates = JSON.parse(rawText.slice(jsonStart));

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const c =
    s1 * s1 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * s2 * s2;
  return 2 * R * Math.asin(Math.sqrt(c));
}

// Prefer iconic/clean names and ensure >= 0.42 km spacing
const priorityTags = new Set(['station', 'bus_stop', 'park', 'stadium', 'museum', 'attraction', 'university']);
const sorted = [...candidates].sort((a, b) => {
  const pa = priorityTags.has(a.tag) ? 0 : 1;
  const pb = priorityTags.has(b.tag) ? 0 : 1;
  return pa - pb;
});

const selected = [];
for (const c of sorted) {
  if (c.name.length > 32) continue;
  const tooClose = selected.some((s) => haversineKm(s, c) < 0.42);
  if (!tooClose) {
    selected.push(c);
  }
  if (selected.length === 30) break;
}

if (selected.length < 30) {
  throw new Error(`Only selected ${selected.length} spots; relax min spacing.`);
}

const spots = selected.map((s, i) => ({
  id: `bbsr_${String(i + 1).padStart(2, '0')}`,
  name: s.name,
  lat: s.lat,
  lng: s.lng,
  osmType: s.osmType,
  osmId: s.osmId,
  category: s.tag,
}));

const edges = [];
const edgeKeys = new Set();
function addEdge(from, to, transport) {
  if (from === to) return;
  const [a, b] = from < to ? [from, to] : [to, from];
  const key = `${a}|${b}|${transport}`;
  if (edgeKeys.has(key)) return;
  edgeKeys.add(key);
  edges.push({ from: a, to: b, transport });
}

// 1. Walk edges: connect each spot to its 2 nearest neighbors
for (const s of spots) {
  const nearest = spots
    .filter((o) => o.id !== s.id)
    .map((o) => ({ id: o.id, d: haversineKm(s, o) }))
    .sort((x, y) => x.d - y.d);
  addEdge(s.id, nearest[0].id, 'walk');
  addEdge(s.id, nearest[1].id, 'walk');
}

// 2. Ensure global connectivity via MST walk edges if multiple components exist
function getComponents() {
  const adj = new Map(spots.map((s) => [s.id, []]));
  for (const e of edges) {
    adj.get(e.from).push(e.to);
    adj.get(e.to).push(e.from);
  }
  const visited = new Set();
  const comps = [];
  for (const s of spots) {
    if (visited.has(s.id)) continue;
    const comp = [];
    const q = [s.id];
    visited.add(s.id);
    while (q.length) {
      const curr = q.shift();
      comp.push(curr);
      for (const n of adj.get(curr)) {
        if (!visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    comps.push(comp);
  }
  return comps;
}

while (true) {
  const comps = getComponents();
  if (comps.length <= 1) break;
  let best = null;
  for (const aId of comps[0]) {
    const a = spots.find((s) => s.id === aId);
    for (let ci = 1; ci < comps.length; ci++) {
      for (const bId of comps[ci]) {
        const b = spots.find((s) => s.id === bId);
        const d = haversineKm(a, b);
        if (!best || d < best.d) best = { aId, bId, d };
      }
    }
  }
  addEdge(best.aId, best.bId, 'walk');
}

// 3. Auto edges: connect 3rd/4th nearest neighbors for ~12 key spots (medium hops)
for (let i = 0; i < spots.length; i += 2) {
  const s = spots[i];
  const nearest = spots
    .filter((o) => o.id !== s.id)
    .map((o) => ({ id: o.id, d: haversineKm(s, o) }))
    .sort((x, y) => x.d - y.d);
  addEdge(s.id, nearest[2].id, 'auto');
  if (i % 4 === 0) addEdge(s.id, nearest[3].id, 'auto');
}

// 4. Bus edges: connect 6 major hubs in a loop + cross link (express routes, game design)
const busHubs = spots.filter((_, i) => i % 5 === 0).slice(0, 6);
for (let i = 0; i < busHubs.length; i++) {
  addEdge(busHubs[i].id, busHubs[(i + 1) % busHubs.length].id, 'bus');
}
addEdge(busHubs[0].id, busHubs[3].id, 'bus');

const graph = {
  meta: {
    city: 'Bhubaneswar',
    source: 'OpenStreetMap (Overpass API)',
    note: 'Spot coordinates and source IDs from OSM. Edges are game design, not real bus routes.',
  },
  spots,
  edges,
};

if (!isGraphConnected(graph)) {
  throw new Error('Generated graph is not connected!');
}
for (const count of [2, 3, 4]) {
  findValidStartPositions(graph, count === 2 ? 2 : count - 1);
}

const out = `// Auto-generated from real OpenStreetMap Bhubaneswar nodes/ways.
// Edges are game design, not real bus routes.
export const BHUBANESWAR_GRAPH = ${JSON.stringify(graph, null, 2)};
`;
writeFileSync('src/core/bhubaneswar-graph.js', out, 'utf8');
console.log(`Saved src/core/bhubaneswar-graph.js: ${spots.length} spots, ${edges.length} edges.`);
