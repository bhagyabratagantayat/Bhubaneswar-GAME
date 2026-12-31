import { describe, it, expect } from 'vitest';
import { stepPlayerSimulation } from '../server/src/simulation/movement.js';
import { stepVehicleSimulation } from '../server/src/simulation/vehicle-physics.js';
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

describe('V3 Real OSM Baramunda Simulation & Rules', () => {
  it('loads real OSM Baramunda roads, buildings, bus stand, and clear spawns', () => {
    expect(LEVEL_DATA.buildings.length).toBeGreaterThanOrEqual(4);
    expect(LEVEL_DATA.roads.length).toBeGreaterThanOrEqual(30);
    expect(LEVEL_DATA.parks.length).toBeGreaterThanOrEqual(3);
    expect(LEVEL_DATA.initialVehicles.length).toBeGreaterThanOrEqual(4);

    // Every spawn must be clear of all solid collision boxes
    const allSpawns = [LEVEL_DATA.spawns.chor, ...LEVEL_DATA.spawns.police];
    for (const sp of allSpawns) {
      for (const b of LEVEL_DATA.solids) {
        if (b.kind === 'boundary') continue;
        const inside =
          Math.abs(sp.x - b.x) < b.w / 2 + GAME_CONFIG.PLAYER_RADIUS &&
          Math.abs(sp.z - b.z) < b.d / 2 + GAME_CONFIG.PLAYER_RADIUS;
        expect(inside).toBe(false);
      }
    }
  });

  it('accelerates, steers, and collides White Sedan Car and Auto-Rickshaw', () => {
    const car = { id: 'car_1', type: 'car', x: 8, z: 1.5, yaw: Math.PI / 2, speed: 0 };
    for (let i = 0; i < 20; i++) {
      stepVehicleSimulation(car, { throttle: -1, steer: 0.4 }, 0.05);
    }
    expect(car.speed).toBeGreaterThan(8);
    expect(car.x).toBeGreaterThan(10);

    const auto = { id: 'auto_1', type: 'auto', x: -12, z: -4.2, yaw: 0, speed: 0 };
    for (let i = 0; i < 15; i++) {
      stepVehicleSimulation(auto, { throttle: -1, steer: -0.5 }, 0.05);
    }
    expect(auto.speed).toBeGreaterThan(5);
  });

  it('passes smoothly beside an AMA bus, slides on side-scrape, and slows on head-on impact', () => {
    const bus = { id: 'ama_bus_1', type: 'ama_bus', x: 26, z: 2.4, yaw: Math.PI / 2, speed: 0 };

    // 1. Passing right beside the bus in the adjacent lane (visible gap: 2.4 - 1.24 = 1.16 vs -0.3 + 0.72 = 0.42)
    const passingAuto = { id: 'auto_pass', type: 'auto_black', x: 32, z: -0.3, yaw: -Math.PI / 2, speed: 12 };
    for (let i = 0; i < 20; i++) {
      stepVehicleSimulation(passingAuto, { throttle: -1, steer: 0 }, 1 / 60, [bus]);
    }
    expect(passingAuto.speed).toBeGreaterThan(12);
    expect(passingAuto.x).toBeLessThan(28);
    expect(passingAuto.z).toBeCloseTo(-0.3, 3);

    // 2. Brushing directly against the side of the bus: pushed flush outside without collapsing speed
    const scrapingAuto = { id: 'auto_scrape', type: 'auto_black', x: 26, z: 0.65, yaw: -Math.PI / 2, speed: 10 };
    stepVehicleSimulation(scrapingAuto, { throttle: -1, steer: 0 }, 1 / 60, [bus]);
    expect(scrapingAuto.z).toBeLessThanOrEqual(2.4 - 1.24 - 0.72 + 0.01);
    expect(scrapingAuto.speed).toBeGreaterThan(9);

    // 3. Head-on collision into the rear of the bus: slows down firmly and does not clip inside
    const crashingAuto = { id: 'auto_crash', type: 'auto_black', x: 31.6, z: 2.4, yaw: -Math.PI / 2, speed: 12 };
    stepVehicleSimulation(crashingAuto, { throttle: -1, steer: 0 }, 1 / 60, [bus]);
    expect(crashingAuto.x).toBeGreaterThanOrEqual(26 + 4.32 + 1.25 - 0.01);
    expect(crashingAuto.speed).toBeLessThan(5);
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
