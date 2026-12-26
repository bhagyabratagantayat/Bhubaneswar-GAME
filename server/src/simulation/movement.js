import { GAME_CONFIG } from '../../../src/game/config/game-config.js';
import { resolveWorldCollision } from './collision.js';

/**
 * Advances a single player's authoritative kinematic state for one tick.
 */
export function stepPlayerSimulation(player, input, dtSec, now = Date.now()) {
  const mx = Number(input?.moveX) || 0;
  const mz = Number(input?.moveZ) || 0;
  const mag = Math.hypot(mx, mz);
  const normX = mag > 1 ? mx / mag : mx;
  const normZ = mag > 1 ? mz / mag : mz;
  const isMoving = mag > 0.08;

  // Slide state
  if (input?.slide && isMoving && !player.isSliding && now >= player.slideCooldownUntil && player.stamina >= GAME_CONFIG.SLIDE_STAMINA_COST && player.grounded) {
    player.isSliding = true;
    player.slideUntil = now + GAME_CONFIG.SLIDE_DURATION_MS;
    player.slideCooldownUntil = now + GAME_CONFIG.SLIDE_COOLDOWN_MS;
    player.stamina = Math.max(0, player.stamina - GAME_CONFIG.SLIDE_STAMINA_COST);
  }
  if (player.isSliding && now >= player.slideUntil) {
    player.isSliding = false;
  }

  // Crouch & Sprint
  player.isCrouching = Boolean(input?.crouch) && !player.isSliding;
  const wantsSprint = Boolean(input?.sprint) && isMoving && !player.isCrouching && !player.isSliding;

  let speed = GAME_CONFIG.WALK_SPEED;
  if (player.isSliding) {
    speed = GAME_CONFIG.SLIDE_SPEED;
  } else if (player.isCrouching) {
    speed = GAME_CONFIG.CROUCH_SPEED;
  } else if (wantsSprint && player.stamina > 1) {
    speed = GAME_CONFIG.SPRINT_SPEED;
    player.stamina = Math.max(0, player.stamina - GAME_CONFIG.SPRINT_STAMINA_DRAIN_PER_SEC * dtSec);
  } else {
    player.stamina = Math.min(GAME_CONFIG.MAX_STAMINA, player.stamina + GAME_CONFIG.STAMINA_REGEN_PER_SEC * dtSec);
  }

  // Jump
  if (input?.jump && player.grounded && !player.isCrouching) {
    player.vy = GAME_CONFIG.JUMP_VELOCITY;
    player.grounded = false;
  }

  // Gravity & vertical step
  player.vy -= GAME_CONFIG.GRAVITY * dtSec;
  const nextX = player.x + normX * speed * dtSec;
  const nextY = player.y + player.vy * dtSec;
  const nextZ = player.z + normZ * speed * dtSec;

  const height = player.isCrouching || player.isSliding ? GAME_CONFIG.PLAYER_HEIGHT_CROUCH : GAME_CONFIG.PLAYER_HEIGHT_STAND;
  const resolved = resolveWorldCollision(nextX, nextY, nextZ, GAME_CONFIG.PLAYER_RADIUS, height);

  player.x = resolved.x;
  player.z = resolved.z;

  if (nextY <= resolved.floorY) {
    player.y = resolved.floorY;
    player.vy = 0;
    player.grounded = true;
  } else {
    player.y = nextY;
    player.grounded = false;
  }

  // Fall recovery
  if (player.y < -5) {
    player.y = 2;
    player.vy = 0;
    player.grounded = true;
  }

  if (typeof input?.yaw === 'number' && Number.isFinite(input.yaw)) {
    player.yaw = input.yaw;
  } else if (isMoving) {
    player.yaw = Math.atan2(normX, normZ);
  }

  // Animation state
  if (!player.grounded) {
    player.animState = player.vy > 0 ? 'jump' : 'fall';
  } else if (player.isSliding) {
    player.animState = 'slide';
  } else if (player.isCrouching) {
    player.animState = isMoving ? 'crouch_walk' : 'crouch';
  } else if (speed >= GAME_CONFIG.SPRINT_SPEED - 0.1 && isMoving) {
    player.animState = 'sprint';
  } else if (isMoving) {
    player.animState = 'run';
  } else {
    player.animState = 'idle';
  }
}
