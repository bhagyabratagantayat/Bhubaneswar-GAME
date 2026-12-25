import { describe, it, expect } from 'vitest';
import { BHUBANESWAR_GRAPH } from '../src/core/bhubaneswar-graph.js';
import { isGraphConnected, findValidStartPositions } from '../src/core/graph.js';
import { CONFIG } from '../src/core/config.js';

describe('Bhubaneswar OSM Graph', () => {
  it('has 30 spots with real OSM source IDs and coordinates', () => {
    expect(BHUBANESWAR_GRAPH.spots).toHaveLength(CONFIG.SPOTS_COUNT);
    for (const s of BHUBANESWAR_GRAPH.spots) {
      expect(s.osmType).toMatch(/^(node|way|relation)$/);
      expect(typeof s.osmId).toBe('number');
      expect(s.lat).toBeGreaterThan(20.2);
      expect(s.lat).toBeLessThan(20.4);
      expect(s.lng).toBeGreaterThan(85.7);
      expect(s.lng).toBeLessThan(85.95);
    }
  });

  it('is connected and supports valid start positions for 2, 3, and 4 players', () => {
    expect(isGraphConnected(BHUBANESWAR_GRAPH)).toBe(true);
    for (const count of [2, 3, 4]) {
      const pieceCount = CONFIG.POLICE_PIECES_BY_PLAYER_COUNT[count];
      const start = findValidStartPositions(BHUBANESWAR_GRAPH, pieceCount);
      expect(start.policeSpotIds).toHaveLength(pieceCount);
      expect(new Set([start.chorSpotId, ...start.policeSpotIds]).size).toBe(pieceCount + 1);
    }
  });
});
