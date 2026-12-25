import { describe, it, expect } from 'vitest';
import { CONFIG } from '../src/core/config.js';
import {
  buildAdjacency,
  shortestDistances,
  isGraphConnected,
  findValidStartPositions,
} from '../src/core/graph.js';
import {
  createMatch,
  getLegalChorMoves,
  getLegalFakePhotoSpots,
  getLegalPoliceMoves,
  applyChorMove,
  applyPoliceMove,
  applyTurnTimeout,
  setPlayerConnection,
  cancelMatch,
  getViewForPlayer,
} from '../src/core/engine.js';

/**
 * Deterministic PRNG (mulberry32) for reproducible tests & simulations.
 */
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a connected 30-spot grid+cross test graph with walk, auto, and bus edges.
 */
function makeTestGraph() {
  const spots = [];
  for (let i = 1; i <= 30; i++) {
    spots.push({ id: `spot_${i}`, name: `Spot ${i}`, lat: 20.29 + i * 0.001, lng: 85.82 + i * 0.001 });
  }
  const edges = [];
  // 5x6 grid walk edges
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      const idx = r * 6 + c + 1;
      if (c < 5) edges.push({ from: `spot_${idx}`, to: `spot_${idx + 1}`, transport: 'walk' });
      if (r < 4) edges.push({ from: `spot_${idx}`, to: `spot_${idx + 6}`, transport: 'walk' });
    }
  }
  // Auto shortcuts
  edges.push({ from: 'spot_1', to: 'spot_8', transport: 'auto' });
  edges.push({ from: 'spot_8', to: 'spot_15', transport: 'auto' });
  edges.push({ from: 'spot_15', to: 'spot_22', transport: 'auto' });
  edges.push({ from: 'spot_22', to: 'spot_29', transport: 'auto' });
  edges.push({ from: 'spot_6', to: 'spot_17', transport: 'auto' });
  // Bus express lines
  edges.push({ from: 'spot_1', to: 'spot_18', transport: 'bus' });
  edges.push({ from: 'spot_18', to: 'spot_30', transport: 'bus' });
  edges.push({ from: 'spot_5', to: 'spot_25', transport: 'bus' });
  return { spots, edges };
}

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isHost: i === 0,
  }));
}

describe('M1: Graph & Rules Engine', () => {
  const graph = makeTestGraph();

  it('validates graph connectivity and start positions for 2, 3, and 4 players', () => {
    expect(isGraphConnected(graph)).toBe(true);
    const adj = buildAdjacency(graph);

    for (const count of [2, 3, 4]) {
      const state = createMatch({
        players: makePlayers(count),
        graph,
        rng: makeRng(100 + count),
        forcedChorIndex: 0,
      });

      const expectedPieces = CONFIG.POLICE_PIECES_BY_PLAYER_COUNT[count];
      expect(state.policePieces).toHaveLength(expectedPieces);

      // All start spots distinct
      const allSpots = [state.chorSpotId, ...state.policePieces.map((p) => p.spotId)];
      expect(new Set(allSpots).size).toBe(allSpots.length);

      // Each police piece >= 3 edges from Chor
      const dist = shortestDistances(graph, state.chorSpotId, adj);
      for (const piece of state.policePieces) {
        expect(dist.get(piece.spotId)).toBeGreaterThanOrEqual(CONFIG.MIN_START_DISTANCE_EDGES);
      }

      // Initial tickets
      expect(state.tickets.chor).toEqual({ auto: 5, bus: 3 });
      expect(state.tickets.police).toEqual({ auto: 5, bus: 3 });
    }
  });

  it('2-player mode gives the single police player 2 pieces', () => {
    const state = createMatch({
      players: makePlayers(2),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(1),
    });
    expect(state.policePieces).toHaveLength(2);
    expect(state.policePieces[0].ownerPlayerId).toBe('p2');
    expect(state.policePieces[1].ownerPlayerId).toBe('p2');
  });

  it('enforces ticket consumption, no refills, and walk is free', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(2),
    });
    // Force Chor to spot_1 and police far away
    state.chorSpotId = 'spot_1';
    state.policePieces[0].spotId = 'spot_29';
    state.policePieces[1].spotId = 'spot_30';

    // Chor takes bus to spot_18
    ({ state } = applyChorMove(state, graph, {
      playerId: 'p1',
      to: 'spot_18',
      transport: 'bus',
      moveId: 'm1',
    }));
    expect(state.tickets.chor.bus).toBe(2);
    expect(state.chorSpotId).toBe('spot_18');
    expect(state.turn).toBe('police');

    // Police view must see transport 'bus' but NEVER 'spot_18'
    const policeView = getViewForPlayer(state, 'p2');
    expect(policeView.chorTransportHistory).toEqual([{ round: 1, transport: 'bus', moveType: 'normal' }]);
    expect(policeView.chorSpotId).toBeUndefined();
    expect(JSON.stringify(policeView)).not.toContain('spot_18');
  });

  it('prevents police sharing a spot and prevents Chor moving onto a police spot', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(3),
    });
    state.chorSpotId = 'spot_1';
    state.policePieces[0].spotId = 'spot_2'; // adjacent to spot_1
    state.policePieces[1].spotId = 'spot_3';

    expect(() =>
      applyChorMove(state, graph, { playerId: 'p1', to: 'spot_2', transport: 'walk', moveId: 'm_bad' })
    ).toThrow(/police spot/i);

    // Chor moves to spot_7
    ({ state } = applyChorMove(state, graph, {
      playerId: 'p1',
      to: 'spot_7',
      transport: 'walk',
      moveId: 'm_ok',
    }));

    // Police 1 cannot move onto spot_3 (occupied by Police 2)
    expect(() =>
      applyPoliceMove(state, graph, {
        playerId: 'p2',
        pieceId: 'police_1',
        to: 'spot_3',
        transport: 'walk',
        moveId: 'm_share',
      })
    ).toThrow(/share a spot/i);
  });

  it('police win immediately when capturing Chor or when Chor has no legal move', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(4),
    });
    state.chorSpotId = 'spot_1';
    state.policePieces[0].spotId = 'spot_8';
    state.policePieces[1].spotId = 'spot_30';

    // Chor moves to spot_2
    ({ state } = applyChorMove(state, graph, {
      playerId: 'p1',
      to: 'spot_2',
      transport: 'walk',
      moveId: 'c1',
    }));

    // Police 1 moves from spot_8 to spot_2 -> Capture!
    ({ state } = applyPoliceMove(state, graph, {
      playerId: 'p2',
      pieceId: 'police_1',
      to: 'spot_2',
      transport: 'walk',
      moveId: 'p_cap',
    }));
    expect(state.status).toBe('completed');
    expect(state.winner).toBe('police');
    // After match ends, police view includes full chorRoute
    expect(getViewForPlayer(state, 'p2').chorRoute).toBeDefined();

    // Test Chor trapped (no legal moves): spot_1 has neighbors spot_2 (walk), spot_7 (walk), spot_8 (auto), spot_18 (bus)
    // With 2 police at spot_2 and spot_7 and 0 auto/bus tickets, Chor has 0 legal moves!
    let trapped = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(5),
    });
    trapped.chorSpotId = 'spot_1';
    trapped.tickets.chor.auto = 0;
    trapped.tickets.chor.bus = 0;
    trapped.policePieces[0].spotId = 'spot_2';
    trapped.policePieces[1].spotId = 'spot_8';
    trapped.turn = 'police';
    // Police 2 moves onto spot_7 (blocking the last walk neighbor of spot_1)
    trapped.policePieces[0].movedThisTurn = true;
    trapped.policePieces[1].spotId = 'spot_13';
    ({ state: trapped } = applyPoliceMove(trapped, graph, {
      playerId: 'p3',
      pieceId: 'police_2',
      to: 'spot_7',
      transport: 'walk',
      moveId: 'trap',
    }));
    expect(trapped.status).toBe('completed');
    expect(trapped.winner).toBe('police');
  });

  it('photo rounds & fake photo rules (once per match, adjacent & free of police, timeout sends real)', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(6),
    });
    state.round = 3;
    state.chorSpotId = 'spot_1';
    state.policePieces[0].spotId = 'spot_7'; // adjacent to spot_2? no, adjacent to spot_1
    state.policePieces[1].spotId = 'spot_30';

    // Chor moves to spot_2. Adjacent to spot_2 are spot_1, spot_3, spot_8. None have police!
    // Try fakeSpotId = 'spot_7' (not adjacent to spot_2) -> should throw
    expect(() =>
      applyChorMove(state, graph, {
        playerId: 'p1',
        to: 'spot_2',
        transport: 'walk',
        fakePhoto: true,
        fakeSpotId: 'spot_7',
        moveId: 'bad_fake',
      })
    ).toThrow(/adjacent/i);

    // Valid fake photo at spot_3
    ({ state } = applyChorMove(state, graph, {
      playerId: 'p1',
      to: 'spot_2',
      transport: 'walk',
      fakePhoto: true,
      fakeSpotId: 'spot_3',
      moveId: 'good_fake',
    }));
    expect(state.fakePhotoUsed).toBe(true);
    expect(state.photoHistory).toEqual([
      { round: 3, realSpotId: 'spot_2', shownSpotId: 'spot_3', isFake: true },
    ]);

    // Police view must NOT leak realSpotId, shownSpotId, or isFake
    const pv = getViewForPlayer(state, 'p2');
    expect(JSON.stringify(pv)).not.toContain('"spot_3"');
    expect(JSON.stringify(pv)).not.toContain('isFake');

    // Second fake photo on round 6 must fail
    state.round = 6;
    state.turn = 'chor';
    expect(() =>
      applyChorMove(state, graph, {
        playerId: 'p1',
        to: 'spot_3',
        transport: 'walk',
        fakePhoto: true,
        fakeSpotId: 'spot_4',
        moveId: 'second_fake',
      })
    ).toThrow(/already used/i);

    // Timeout on photo round sends real photo
    state = applyTurnTimeout(state, graph);
    const r6Photo = state.photoHistory.find((p) => p.round === 6);
    expect(r6Photo).toEqual({
      round: 6,
      realSpotId: 'spot_2',
      shownSpotId: 'spot_2',
      isFake: false,
    });
  });

  it('ignores duplicate moveIds and handles Chor survival win after round 15', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 0,
      rng: makeRng(7),
    });
    state.chorSpotId = 'spot_1';
    state.policePieces[0].spotId = 'spot_29';
    state.policePieces[1].spotId = 'spot_30';
    state.round = 15;

    const r1 = applyChorMove(state, graph, {
      playerId: 'p1',
      to: 'spot_2',
      transport: 'walk',
      moveId: 'dup_1',
    });
    expect(r1.ignored).toBe(false);
    const r2 = applyChorMove(r1.state, graph, {
      playerId: 'p1',
      to: 'spot_2',
      transport: 'walk',
      moveId: 'dup_1',
    });
    expect(r2.ignored).toBe(true);

    // Police timeout on round 15 -> Chor survives -> Chor wins!
    const finalState = applyTurnTimeout(r1.state, graph);
    expect(finalState.status).toBe('completed');
    expect(finalState.winner).toBe('chor');
  });

  it('handles disconnects, host migration, and match cancellation', () => {
    let state = createMatch({
      players: makePlayers(3),
      graph,
      forcedChorIndex: 1, // p2 is Chor, p1 is host & police
      rng: makeRng(8),
    });
    state = setPlayerConnection(state, graph, { playerId: 'p1', connected: false, now: 1000 });
    expect(state.players.find((p) => p.id === 'p1').isHost).toBe(false);
    expect(state.players.some((p) => p.connected && p.isHost)).toBe(true);

    const cancelled = cancelMatch(state, { reason: 'chor_disconnect' });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.winner).toBeNull();
    expect(cancelled.cancelReason).toBe('chor_disconnect');
  });

  it('simulates 1,000 random matches (2, 3, 4 players) with zero illegal states', () => {
    const adj = buildAdjacency(graph);
    let chorWins = 0;
    let policeWins = 0;

    for (let sim = 0; sim < 1000; sim++) {
      const rng = makeRng(10000 + sim);
      const playerCount = 2 + (sim % 3); // 2, 3, 4
      let state = createMatch({
        players: makePlayers(playerCount),
        graph,
        rng,
      });

      let guard = 0;
      while (state.status === 'active') {
        guard++;
        expect(guard).toBeLessThan(200);
        expect(state.round).toBeGreaterThanOrEqual(1);
        expect(state.round).toBeLessThanOrEqual(CONFIG.MAX_ROUNDS);

        // Invariant: no two police pieces share a spot
        const pSpots = state.policePieces.map((p) => p.spotId);
        expect(new Set(pSpots).size).toBe(pSpots.length);

        // Invariant: tickets never negative
        expect(state.tickets.chor.auto).toBeGreaterThanOrEqual(0);
        expect(state.tickets.chor.bus).toBeGreaterThanOrEqual(0);
        expect(state.tickets.police.auto).toBeGreaterThanOrEqual(0);
        expect(state.tickets.police.bus).toBeGreaterThanOrEqual(0);

        if (state.turn === 'chor') {
          const legal = getLegalChorMoves(state, graph, adj);
          expect(legal.length).toBeGreaterThan(0);

          if (rng() < 0.05) {
            state = applyTurnTimeout(state, graph);
          } else {
            const pick = legal[Math.floor(rng() * legal.length)];
            let fakePhoto = false;
            let fakeSpotId = null;
            if (
              CONFIG.PHOTO_ROUNDS.includes(state.round) &&
              !state.fakePhotoUsed &&
              rng() < 0.5
            ) {
              const fakeSpots = getLegalFakePhotoSpots(state, graph, pick.to, adj);
              if (fakeSpots.length > 0) {
                fakePhoto = true;
                fakeSpotId = fakeSpots[Math.floor(rng() * fakeSpots.length)];
              }
            }
            ({ state } = applyChorMove(state, graph, {
              playerId: state.chorPlayerId,
              to: pick.to,
              transport: pick.transport,
              fakePhoto,
              fakeSpotId,
              moveId: `sim_${sim}_${guard}`,
            }));
          }
        } else if (state.turn === 'police') {
          if (rng() < 0.05) {
            state = applyTurnTimeout(state, graph);
          } else {
            const unmoved = state.policePieces.filter(
              (p) => !p.movedThisTurn && getLegalPoliceMoves(state, graph, p.id, adj).length > 0
            );
            expect(unmoved.length).toBeGreaterThan(0);
            const piece = unmoved[Math.floor(rng() * unmoved.length)];
            const legal = getLegalPoliceMoves(state, graph, piece.id, adj);
            const pick = legal[Math.floor(rng() * legal.length)];
            ({ state } = applyPoliceMove(state, graph, {
              playerId: piece.ownerPlayerId,
              pieceId: piece.id,
              to: pick.to,
              transport: pick.transport,
              moveId: `sim_${sim}_${guard}`,
            }));
          }
        }
      }

      expect(state.status).toBe('completed');
      expect(['chor', 'police']).toContain(state.winner);
      if (state.winner === 'chor') chorWins++;
      else policeWins++;
    }

    expect(chorWins + policeWins).toBe(1000);
  }, 30000);
});
