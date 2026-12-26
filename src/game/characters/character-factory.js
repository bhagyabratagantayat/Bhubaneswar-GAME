import * as THREE from 'three';

function createNameSprite(label, bgColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(18, 10, 220, 44, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.5, 0.38, 1);
  sprite.position.y = 2.2;
  return sprite;
}

/**
 * Creates a sculpted, human-proportioned, multi-jointed low-poly Police or Chor character
 * with smooth joint-lerp animation blending.
 */
export function createCharacterModel(role = 'police', label = '') {
  const isChor = role === 'chor';
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const matCloth = new THREE.MeshStandardMaterial({
    color: isChor ? 0xd93843 : 0x1e6fe8,
    roughness: 0.72,
    metalness: 0.08,
  });
  const matPants = new THREE.MeshStandardMaterial({
    color: isChor ? 0x1f2937 : 0x122b57,
    roughness: 0.8,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xe8b282,
    roughness: 0.65,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: isChor ? 0x88131d : 0xf7c65b,
    roughness: 0.45,
    metalness: 0.25,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
  });

  // Ground contact shadow + subtle role ring
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.56, 24),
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

  // Pelvis & tapered torso
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.18, 10), matPants);
  pelvis.position.y = 0.84;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.46, 10), matCloth);
  chest.position.y = 1.15;
  chest.scale.set(1.08, 1, 0.72);
  chest.castShadow = true;
  bodyPivot.add(chest);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), matSkin);
  neck.position.y = 1.42;
  bodyPivot.add(neck);

  // Head + facial profile
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.59;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), matSkin);
  cranium.scale.set(0.92, 1.06, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 6), matSkin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.16);
  headGroup.add(nose);

  if (!isChor) {
    // Police cap + curved brim + belt + generic shield patch
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.09, 12), matPants);
    capCrown.position.y = 0.13;
    headGroup.add(capCrown);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.028, 12), matAccent);
    capBand.position.y = 0.095;
    headGroup.add(capBand);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.018, 12, 1, false, -0.8, 1.6), matDark);
    brim.position.set(0, 0.08, 0.07);
    headGroup.add(brim);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.07, 10), matDark);
    belt.position.y = 0.91;
    belt.scale.set(1.06, 1, 0.74);
    bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.04), matAccent);
    buckle.position.set(0, 0.91, 0.135);
    bodyPivot.add(buckle);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.02, 5), matAccent);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0.11, 1.24, 0.165);
    bodyPivot.add(shield);
  } else {
    // Chor hoodie collar, beanie, mask, and tapered backpack
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matAccent
    );
    beanie.position.y = 0.05;
    headGroup.add(beanie);
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.15, 0.1, 12), matDark);
    mask.position.y = -0.045;
    mask.scale.set(0.95, 1, 1.02);
    headGroup.add(mask);

    const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.16, 4, 8), matPants);
    sack.position.set(0, 1.13, -0.2);
    sack.rotation.x = 0.15;
    bodyPivot.add(sack);
  }
  bodyPivot.add(headGroup);

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 1.33, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.28, 8), matCloth);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.28;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.26, 8), matSkin);
    fore.position.y = -0.13;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), matSkin);
    hand.position.y = -0.27;
    elbow.add(hand);

    shoulder.add(elbow);
    bodyPivot.add(shoulder);
    return { shoulder, elbow };
  }

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Boot)
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.38, 8), matPants);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.38;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 8), matPants);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.22), matDark);
    boot.position.set(0, -0.36, 0.04);
    boot.castShadow = true;
    knee.add(boot);

    hip.add(knee);
    bodyPivot.add(hip);
    return { hip, knee };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  if (label) {
    const sprite = createNameSprite(label, isChor ? 'rgba(227,75,85,0.85)' : 'rgba(37,137,244,0.85)');
    root.add(sprite);
  }

  let phase = 0;

  function lerpRot(obj, tx, ty, tz, alpha) {
    obj.rotation.x = THREE.MathUtils.lerp(obj.rotation.x, tx, alpha);
    obj.rotation.y = THREE.MathUtils.lerp(obj.rotation.y, ty, alpha);
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, tz, alpha);
  }

  function updateAnimation(animState, dt) {
    const blend = Math.min(1, dt * 14);
    const freq =
      animState === 'sprint'
        ? 14
        : animState === 'run'
          ? 10.5
          : animState === 'walk'
            ? 7.5
            : animState === 'crouch_walk'
              ? 6.5
              : 2.2;
    phase += dt * freq;

    let targetBodyY = 0;
    let targetBodyPitch = 0;
    let targetScaleY = 1;

    let lHipX = 0, rHipX = 0, lKneeX = 0, rKneeX = 0;
    let lShoX = 0, rShoX = 0, lElbX = -0.15, rElbX = -0.15;

    if (animState === 'idle') {
      targetBodyY = Math.sin(phase) * 0.015;
    } else if (animState === 'walk' || animState === 'run' || animState === 'sprint') {
      const amp = animState === 'sprint' ? 0.95 : animState === 'run' ? 0.72 : 0.45;
      const s = Math.sin(phase);
      lHipX = s * amp;
      rHipX = -s * amp;
      lKneeX = Math.max(0, -s) * 0.75;
      rKneeX = Math.max(0, s) * 0.75;
      lShoX = -s * amp * 0.85;
      rShoX = s * amp * 0.85;
      lElbX = -0.55;
      rElbX = -0.55;
      targetBodyY = Math.abs(Math.cos(phase)) * (animState === 'sprint' ? 0.07 : 0.04);
      targetBodyPitch = animState === 'sprint' ? 0.14 : 0.06;
    } else if (animState === 'jump' || animState === 'fall') {
      lHipX = -0.55;
      rHipX = 0.35;
      lKneeX = 0.7;
      rKneeX = 0.25;
      lShoX = -1.1;
      rShoX = -0.9;
    } else if (animState === 'crouch' || animState === 'crouch_walk') {
      targetScaleY = 0.68;
      const s = animState === 'crouch_walk' ? Math.sin(phase) * 0.45 : 0;
      lHipX = s - 0.35;
      rHipX = -s - 0.35;
      lKneeX = 0.65;
      rKneeX = 0.65;
      targetBodyPitch = 0.22;
    } else if (animState === 'slide') {
      targetBodyY = 0.25;
      targetBodyPitch = -0.82;
      lHipX = -0.5;
      rHipX = 0.2;
      lKneeX = 0.2;
      rKneeX = 0.9;
      lShoX = -0.6;
      rShoX = 0.5;
    }

    bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, targetBodyY, blend);
    bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, targetBodyPitch, blend);
    bodyPivot.scale.y = THREE.MathUtils.lerp(bodyPivot.scale.y, targetScaleY, blend);

    lerpRot(leftLeg.hip, lHipX, 0, 0, blend);
    lerpRot(rightLeg.hip, rHipX, 0, 0, blend);
    lerpRot(leftLeg.knee, lKneeX, 0, 0, blend);
    lerpRot(rightLeg.knee, rKneeX, 0, 0, blend);
    lerpRot(leftArm.shoulder, lShoX, 0, 0.08, blend);
    lerpRot(rightArm.shoulder, rShoX, 0, -0.08, blend);
    lerpRot(leftArm.elbow, lElbX, 0, 0, blend);
    lerpRot(rightArm.elbow, rElbX, 0, 0, blend);
  }

  return { group: root, updateAnimation };
}
