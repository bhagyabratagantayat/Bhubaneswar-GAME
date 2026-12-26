import RAPIER from '@dimforge/rapier3d-compat';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';
import { GAME_CONFIG } from '../config/game-config.js';

/**
 * Client-side Rapier 3D physics world matching LEVEL_DATA.solids.
 */
export async function createRapierWorld() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GAME_CONFIG.GRAVITY, z: 0 });

  // Ground plane collider covering full 440m x 440m OSM district
  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(235, 0.5, 235), groundBody);

  // Solid level colliders
  for (const s of LEVEL_DATA.solids) {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(s.x, s.y, s.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2), rb);
  }

  // Player kinematic body + capsule collider + character controller
  const controller = world.createCharacterController(0.05);
  controller.enableAutostep(0.35, 0.25, true);
  controller.setSlideEnabled(true);

  const playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1.0, 0)
  );
  const playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(0.42, GAME_CONFIG.PLAYER_RADIUS),
    playerBody
  );

  function setPosition(x, y, z) {
    playerBody.setTranslation({ x, y: y + 0.87, z }, true);
  }

  function stepCharacter(dx, dy, dz) {
    controller.computeColliderMovement(playerCollider, { x: dx, y: dy, z: dz });
    const corrected = controller.computedMovement();
    const cur = playerBody.translation();
    const nx = cur.x + corrected.x;
    const ny = cur.y + corrected.y;
    const nz = cur.z + corrected.z;
    playerBody.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    world.step();
    const grounded = controller.computedGrounded();
    return { x: nx, y: ny - 0.87, z: nz, grounded };
  }

  return { setPosition, stepCharacter };
}
