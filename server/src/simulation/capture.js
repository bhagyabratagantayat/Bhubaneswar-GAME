import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { hasLineOfSight } from './collision.js';

/**
 * Server-authoritative capture validation.
 */
export function validateCapture(policePlayer, chorPlayer, now = Date.now()) {
  if (!policePlayer || !chorPlayer) return { ok: false, reason: 'missing_player' };
  if (policePlayer.role !== 'police' || chorPlayer.role !== 'chor') {
    return { ok: false, reason: 'invalid_roles' };
  }
  if (now < (policePlayer.captureCooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown' };
  }

  const dx = policePlayer.x - chorPlayer.x;
  const dy = policePlayer.y - chorPlayer.y;
  const dz = policePlayer.z - chorPlayer.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > GAME_CONFIG.CAPTURE_RANGE_METERS) {
    return { ok: false, reason: 'out_of_range' };
  }
  if (!hasLineOfSight(policePlayer, chorPlayer)) {
    return { ok: false, reason: 'no_line_of_sight' };
  }
  return { ok: true };
}
