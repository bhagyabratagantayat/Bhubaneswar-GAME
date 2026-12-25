import { CONFIG } from './config.js';

const adjCache = new WeakMap();

/**
 * Builds an undirected adjacency map from a graph { spots, edges }.
 * Each edge { from, to, transport } creates entries in both directions.
 */
export function buildAdjacency(graph) {
  if (adjCache.has(graph)) return adjCache.get(graph);
  const adj = new Map();
  for (const spot of graph.spots) {
    adj.set(spot.id, []);
  }
  for (const edge of graph.edges) {
    if (!adj.has(edge.from) || !adj.has(edge.to)) {
      throw new Error(`Edge references unknown spot: ${edge.from} -> ${edge.to}`);
    }
    adj.get(edge.from).push({ to: edge.to, transport: edge.transport });
    adj.get(edge.to).push({ to: edge.from, transport: edge.transport });
  }
  adjCache.set(graph, adj);
  return adj;
}

/**
 * Computes unweighted shortest-path edge distances from startSpotId to all spots.
 */
export function shortestDistances(graph, startSpotId, adj = null) {
  const adjacency = adj || buildAdjacency(graph);
  const dist = new Map();
  if (!adjacency.has(startSpotId)) return dist;

  const queue = [startSpotId];
  dist.set(startSpotId, 0);
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++];
    const d = dist.get(curr);
    for (const edge of adjacency.get(curr)) {
      if (!dist.has(edge.to)) {
        dist.set(edge.to, d + 1);
        queue.push(edge.to);
      }
    }
  }
  return dist;
}

/**
 * Returns true if every spot in the graph is reachable from spots[0].
 */
export function isGraphConnected(graph) {
  if (!graph.spots || graph.spots.length === 0) return false;
  const dist = shortestDistances(graph, graph.spots[0].id);
  return dist.size === graph.spots.length;
}

/**
 * Returns unique adjacent spot IDs (regardless of transport).
 */
export function getAdjacentSpots(graph, spotId, adj = null) {
  const adjacency = adj || buildAdjacency(graph);
  const list = adjacency.get(spotId) || [];
  const set = new Set();
  for (const e of list) set.add(e.to);
  return set;
}

/**
 * Returns all edges incident to spotId.
 */
export function getEdgesFrom(graph, spotId, adj = null) {
  const adjacency = adj || buildAdjacency(graph);
  return adjacency.get(spotId) || [];
}

/**
 * Checks whether an edge (from, to, transport) exists.
 */
export function hasEdge(graph, from, to, transport, adj = null) {
  const edges = getEdgesFrom(graph, from, adj);
  return edges.some((e) => e.to === to && e.transport === transport);
}

/**
 * Picks valid start positions:
 * - All pieces on distinct spots
 * - Each police piece at least minDistance edges from the Chor
 */
export function findValidStartPositions(
  graph,
  policePieceCount,
  rng = Math.random,
  minDistance = CONFIG.MIN_START_DISTANCE_EDGES
) {
  const adj = buildAdjacency(graph);
  const spotIds = graph.spots.map((s) => s.id);

  // Shuffle spot order for Chor candidates
  const candidates = [...spotIds];
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const chorSpotId of candidates) {
    const dist = shortestDistances(graph, chorSpotId, adj);
    const farSpots = spotIds.filter((id) => (dist.get(id) ?? -1) >= minDistance);
    if (farSpots.length >= policePieceCount) {
      // Shuffle farSpots and pick policePieceCount
      const pool = [...farSpots];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return {
        chorSpotId,
        policeSpotIds: pool.slice(0, policePieceCount),
      };
    }
  }

  throw new Error(
    `No valid start positions found for ${policePieceCount} police pieces at min distance ${minDistance}`
  );
}
