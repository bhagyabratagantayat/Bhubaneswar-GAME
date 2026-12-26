import * as THREE from 'three';

/**
 * Creates a stylised, articulated low-poly Police or Chor 3D character.
 * Supports procedural animations: idle, walk, run, sprint, jump, fall, crouch, crouch_walk, slide.
 */
export function createCharacterModel(role = 'police') {
  const isChor = role === 'chor';
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const primaryColor = isChor ? 0xe34b55 : 0x2589f4;
  const secondaryColor = isChor ? 0x1e293b : 0x17386b;
  const accentColor = isChor ? 0x991b1b : 0xf7c65b;

  const matPrimary = new THREE.MeshLambertMaterial({ color: primaryColor });
  const matSecondary = new THREE.MeshLambertMaterial({ color: secondaryColor });
  const matSkin = new THREE.MeshLambertMaterial({ color: 0xefc090 });
  const matAccent = new THREE.MeshLambertMaterial({ color: accentColor });
  const matDark = new THREE.MeshLambertMaterial({ color: 0x0b1324 });

  // Ground ring for instant role readability
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.58, 24),
    new THREE.MeshBasicMaterial({
      color: isChor ? 0xff4757 : 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  // Legs (pivoted at hip y = 0.75)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.75, 0);
  const legGeo = new THREE.BoxGeometry(0.18, 0.68, 0.2);
  const leftLegMesh = new THREE.Mesh(legGeo, matSecondary);
  leftLegMesh.position.y = -0.34;
  leftLegPivot.add(leftLegMesh);
  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.28), matDark);
  leftShoe.position.set(0, -0.68, 0.04);
  leftLegPivot.add(leftShoe);
  bodyPivot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.75, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, matSecondary);
  rightLegMesh.position.y = -0.34;
  rightLegPivot.add(rightLegMesh);
  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.28), matDark);
  rightShoe.position.set(0, -0.68, 0.04);
  rightLegPivot.add(rightShoe);
  bodyPivot.add(rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.28), matPrimary);
  torso.position.y = 1.06;
  bodyPivot.add(torso);

  if (!isChor) {
    // Police belt + generic shield patch
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.3), matDark);
    belt.position.y = 0.8;
    bodyPivot.add(belt);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.03), matAccent);
    badge.position.set(0.13, 1.15, 0.15);
    bodyPivot.add(badge);
  } else {
    // Chor loot sack on back
    const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), matSecondary);
    sack.position.set(0, 1.05, -0.22);
    bodyPivot.add(sack);
  }

  // Arms (pivoted at shoulder y = 1.32)
  const armGeo = new THREE.BoxGeometry(0.15, 0.54, 0.16);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.35, 1.32, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, matPrimary);
  leftArmMesh.position.y = -0.24;
  leftArmPivot.add(leftArmMesh);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.35, 1.32, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, matPrimary);
  rightArmMesh.position.y = -0.24;
  rightArmPivot.add(rightArmMesh);
  bodyPivot.add(rightArmPivot);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), matSkin);
  head.position.y = 1.56;
  bodyPivot.add(head);

  if (!isChor) {
    // Police cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), matSecondary);
    cap.position.y = 1.76;
    bodyPivot.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.14), matDark);
    visor.position.set(0, 1.71, 0.22);
    bodyPivot.add(visor);
  } else {
    // Chor beanie + eye mask
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), matAccent);
    beanie.position.y = 1.68;
    bodyPivot.add(beanie);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.06), matDark);
    mask.position.set(0, 1.58, 0.16);
    bodyPivot.add(mask);
  }

  let phase = 0;

  function updateAnimation(animState, dt) {
    const freq = animState === 'sprint' ? 14 : animState === 'run' ? 10 : animState === 'crouch_walk' ? 7 : 2;
    phase += dt * freq;

    // Reset transforms smoothly
    bodyPivot.position.y = 0;
    bodyPivot.rotation.x = 0;
    bodyPivot.scale.y = 1;

    if (animState === 'idle') {
      const breath = Math.sin(phase) * 0.02;
      torso.position.y = 1.06 + breath;
      leftLegPivot.rotation.x = 0;
      rightLegPivot.rotation.x = 0;
      leftArmPivot.rotation.x = 0;
      rightArmPivot.rotation.x = 0;
    } else if (animState === 'walk' || animState === 'run' || animState === 'sprint') {
      const amp = animState === 'sprint' ? 0.95 : 0.65;
      const s = Math.sin(phase) * amp;
      leftLegPivot.rotation.x = s;
      rightLegPivot.rotation.x = -s;
      leftArmPivot.rotation.x = -s * 0.85;
      rightArmPivot.rotation.x = s * 0.85;
      bodyPivot.position.y = Math.abs(Math.cos(phase)) * 0.06;
    } else if (animState === 'jump' || animState === 'fall') {
      leftLegPivot.rotation.x = 0.45;
      rightLegPivot.rotation.x = -0.35;
      leftArmPivot.rotation.x = -0.8;
      rightArmPivot.rotation.x = -0.8;
    } else if (animState === 'crouch' || animState === 'crouch_walk') {
      bodyPivot.scale.y = 0.66;
      const s = animState === 'crouch_walk' ? Math.sin(phase) * 0.45 : 0;
      leftLegPivot.rotation.x = s;
      rightLegPivot.rotation.x = -s;
    } else if (animState === 'slide') {
      bodyPivot.position.y = 0.28;
      bodyPivot.rotation.x = -0.85;
      leftLegPivot.rotation.x = 0.4;
      rightLegPivot.rotation.x = -0.2;
    }
  }

  return { group: root, updateAnimation };
}
