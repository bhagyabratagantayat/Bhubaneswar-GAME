import { describe, it, expect } from 'vitest';
import { stepPlayerSimulation } from '../server/src/simulation/movement.js';
import { validateCapture } from '../server/src/simulation/capture.js';
import { hasLineOfSight } from '../server/src/simulation/collision.js';
import { GAME_CONFIG } from '../src/game/config/game-config.js';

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

describe('V3 Server Simulation & Rules', () => {
  it('moves, sprints (draining stamina), jumps, crouches, and slides', () => {
    const p = makeSimPlayer('chor', 0, 0, -34);

    // Sprint forward
    stepPlayerSimulation(p, { moveX: 0, moveZ: 1, sprint: true }, 0.1, 1000);
    expect(p.z).toBeGreaterThan(-34);
    expect(p.stamina).toBeLessThan(GAME_CONFIG.MAX_STAMINA);
    expect(p.animState).toBe('sprint');

    // Jump while grounded
    stepPlayerSimulation(p, { moveX: 0, moveZ: 0, jump: true }, 0.05, 1100);
    expect(p.grounded).toBe(false);
    expect(p.y).toBeGreaterThan(0);
    expect(p.animState).toBe('jump');

    // Land & slide
    p.y = 0;
    p.vy = 0;
    p.grounded = true;
    stepPlayerSimulation(p, { moveX: 1, moveZ: 0, slide: true }, 0.05, 1200);
    expect(p.isSliding).toBe(true);
    expect(p.animState).toBe('slide');
  });

  it('prevents clipping through solid Bhubaneswar buildings', () => {
    // Central park pavilion is at (0, 1.6, 0) with w=5, d=5 (x in [-2.5, 2.5], z in [-2.5, 2.5])
    const p = makeSimPlayer('police', 0, 0, 3.2);
    for (let i = 0; i < 20; i++) {
      stepPlayerSimulation(p, { moveX: 0, moveZ: -1, sprint: true }, 0.05, 1000 + i * 50);
    }
    expect(p.z).toBeGreaterThanOrEqual(2.5 + GAME_CONFIG.PLAYER_RADIUS - 0.01);
  });

  it('validates line-of-sight and server-authoritative capture', () => {
    const police = makeSimPlayer('police', 0, 0, 12);
    const chor = makeSimPlayer('chor', 0, 0, 13.5);

    // Clear LOS and within 2.35m -> capture succeeds
    expect(hasLineOfSight(police, chor)).toBe(true);
    expect(validateCapture(police, chor, 2000).ok).toBe(true);

    // Out of range -> rejected
    chor.z = 20;
    expect(validateCapture(police, chor, 2000)).toEqual({ ok: false, reason: 'out_of_range' });

    // Opposite sides of park_wall_w (x=-10, w=2m, h=1.5m) within 2.35m -> LOS blocked!
    const pBehind = makeSimPlayer('police', -8.9, 0, 0);
    const cBehind = makeSimPlayer('chor', -11.1, 0, 0);
    expect(hasLineOfSight(pBehind, cBehind)).toBe(false);
    expect(validateCapture(pBehind, cBehind, 2000)).toEqual({ ok: false, reason: 'no_line_of_sight' });
  });
});
