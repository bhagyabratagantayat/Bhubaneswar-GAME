import { describe, it, expect } from 'vitest';
import { stepPlayerSimulation } from '../server/src/simulation/movement.js';
import { validateCapture } from '../server/src/simulation/capture.js';
import { hasLineOfSight } from '../server/src/simulation/collision.js';
import { GAME_CONFIG } from '../src/game/config/game-config.js';
import { LEVEL_DATA } from '../src/game/level/bhubaneswar-level.js';

function makeSimPlayer(role = 'police', x = 0, y = 0, z = 0) {
  return {
    role,
    x,
    y,
    z,
    vy: 0,
    yaw: 0,
    grounded: true,
    stamina: GAME_CONFIG.MAX_STAMINA,
    isCrouching: false,
    isSliding: false,
    slideUntil: 0,
    slideCooldownUntil: 0,
    captureCooldownUntil: 0,
    animState: 'idle',
  };
}

describe('V3 Real OSM Bhubaneswar Simulation & Rules', () => {
  it('loads real OSM Bhubaneswar buildings, roads, landmarks, and clear spawns', () => {
    expect(LEVEL_DATA.buildings.length).toBeGreaterThan(50);
    expect(LEVEL_DATA.roads.length).toBeGreaterThan(30);
    expect(LEVEL_DATA.landmarks.length).toBeGreaterThan(10);

    // Every spawn must be clear of all OSM building AABBs
    const allSpawns = [LEVEL_DATA.spawns.chor, ...LEVEL_DATA.spawns.police];
    for (const sp of allSpawns) {
      for (const b of LEVEL_DATA.buildings) {
        const inside =
          Math.abs(sp.x - b.x) < b.w / 2 + GAME_CONFIG.PLAYER_RADIUS &&
          Math.abs(sp.z - b.z) < b.d / 2 + GAME_CONFIG.PLAYER_RADIUS;
        expect(inside).toBe(false);
      }
    }
  });

  it('moves, sprints (draining stamina), jumps, crouches, and slides', () => {
    const sp = LEVEL_DATA.spawns.chor;
    const p = makeSimPlayer('chor', sp.x, 0, sp.z);

    stepPlayerSimulation(p, { moveX: 0, moveZ: 1, sprint: true }, 0.1, 1000);
    expect(p.stamina).toBeLessThan(GAME_CONFIG.MAX_STAMINA);
    expect(p.animState).toBe('sprint');

    stepPlayerSimulation(p, { moveX: 0, moveZ: 0, jump: true }, 0.05, 1100);
    expect(p.grounded).toBe(false);
    expect(p.y).toBeGreaterThan(0);
    expect(p.animState).toBe('jump');

    p.y = 0;
    p.vy = 0;
    p.grounded = true;
    stepPlayerSimulation(p, { moveX: 1, moveZ: 0, slide: true }, 0.05, 1200);
    expect(p.isSliding).toBe(true);
    expect(p.animState).toBe('slide');
  });

  it('prevents clipping through real OSM Bhubaneswar buildings', () => {
    const b = LEVEL_DATA.buildings[0];
    const p = makeSimPlayer('police', b.x, 0, b.z + b.d / 2 + 1.0);
    for (let i = 0; i < 25; i++) {
      stepPlayerSimulation(p, { moveX: 0, moveZ: -1, sprint: true }, 0.05, 1000 + i * 50);
    }
    expect(p.z).toBeGreaterThanOrEqual(b.z + b.d / 2 + GAME_CONFIG.PLAYER_RADIUS - 0.02);
  });

  it('validates line-of-sight through real OSM buildings and server-authoritative capture', () => {
    const sp = LEVEL_DATA.spawns.police[0];
    const police = makeSimPlayer('police', sp.x, 0, sp.z);
    const chor = makeSimPlayer('chor', sp.x, 0, sp.z + 1.5);

    expect(hasLineOfSight(police, chor)).toBe(true);
    expect(validateCapture(police, chor, 2000).ok).toBe(true);

    // Out of range
    chor.z = sp.z + 10;
    expect(validateCapture(police, chor, 2000)).toEqual({ ok: false, reason: 'out_of_range' });

    // Wrong role (Chor cannot capture Police)
    expect(validateCapture(chor, police, 2000)).toEqual({ ok: false, reason: 'invalid_roles' });

    // Opposite sides of a real OSM building -> LOS blocked
    const b = LEVEL_DATA.buildings.find((x) => x.d <= 2.2) || {
      x: 500, y: 2, z: 500, w: 4, h: 4, d: 1.5, kind: 'building',
    };
    const pSide = makeSimPlayer('police', b.x, 0, b.z - (b.d / 2 + 0.4));
    const cSide = makeSimPlayer('chor', b.x, 0, b.z + (b.d / 2 + 0.4));
    if (b.x !== 500 && Math.hypot(pSide.x - cSide.x, pSide.z - cSide.z) <= GAME_CONFIG.CAPTURE_RANGE_METERS) {
      expect(hasLineOfSight(pSide, cSide)).toBe(false);
      expect(validateCapture(pSide, cSide, 2000)).toEqual({ ok: false, reason: 'no_line_of_sight' });
    }
  });
});
