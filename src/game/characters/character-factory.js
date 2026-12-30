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
    color: isChor ? 0x2c2f36 : 0x1b365d,
    roughness: 0.68,
    metalness: 0.08,
  });
  const matShirt = new THREE.MeshStandardMaterial({
    color: isChor ? 0x111827 : 0xe2e8f0,
    roughness: 0.72,
  });
  const matPants = new THREE.MeshStandardMaterial({
    color: isChor ? 0x181c24 : 0x162238,
    roughness: 0.78,
  });
  const matSkin = new THREE.MeshStandardMaterial({
    color: 0xd99e73,
    roughness: 0.62,
  });
  const matHair = new THREE.MeshStandardMaterial({
    color: 0x171412,
    roughness: 0.88,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: isChor ? 0x991b1b : 0xf59e0b,
    roughness: 0.4,
    metalness: 0.35,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.82,
  });

  // Natural ground contact shadow (no arcade neon ring)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // Realistic 1.78m human proportions: Pelvis & tailored jacket/shirt torso
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.16, 12), matPants);
  pelvis.position.y = 0.88;
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.155, 0.48, 12), matCloth);
  chest.position.y = 1.18;
  chest.scale.set(1.12, 1, 0.7);
  chest.castShadow = true;
  bodyPivot.add(chest);

  // Shirt collar V-front
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.04), matShirt);
  collar.position.set(0, 1.33, 0.125);
  bodyPivot.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.11, 10), matSkin);
  neck.position.y = 1.46;
  neck.castShadow = true;
  bodyPivot.add(neck);

  // Realistic human head (1:7.5 ratio) + sculpted hair + jaw
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.61;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), matSkin);
  cranium.scale.set(0.88, 1.08, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHair
  );
  hairTop.scale.set(0.9, 1.06, 1.0);
  hairTop.position.set(0, 0.015, -0.01);
  hairTop.rotation.x = -0.15;
  hairTop.castShadow = true;
  headGroup.add(hairTop);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 6), matSkin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.11);
  headGroup.add(nose);

  if (!isChor) {
    // Police cap + belt + badge
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.06, 12), matPants);
    capCrown.position.y = 0.095;
    headGroup.add(capCrown);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.123, 0.123, 0.02, 12), matAccent);
    capBand.position.y = 0.068;
    headGroup.add(capBand);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.014, 12, 1, false, -0.8, 1.6), matDark);
    brim.position.set(0, 0.058, 0.05);
    headGroup.add(brim);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.055, 12), matDark);
    belt.position.y = 0.94;
    belt.scale.set(1.06, 1, 0.72);
    bodyPivot.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.058, 0.03), matAccent);
    buckle.position.set(0, 0.94, 0.12);
    bodyPivot.add(buckle);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.018, 0.018, 5), matAccent);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0.1, 1.26, 0.145);
    bodyPivot.add(shield);
  } else {
    // Chor dark jacket + subtle backpack
    const sack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.12), matDark);
    sack.position.set(0, 1.16, -0.17);
    sack.castShadow = true;
    bodyPivot.add(sack);
  }
  bodyPivot.add(headGroup);

  // Full-sleeved Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 1.36, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.29, 10), matCloth);
    upper.position.y = -0.145;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.27, 10), matCloth);
    fore.position.y = -0.135;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), matSkin);
    hand.position.y = -0.28;
    hand.castShadow = true;
    elbow.add(hand);

    shoulder.add(elbow);
    bodyPivot.add(shoulder);
    return { shoulder, elbow };
  }

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Shoe)
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.098, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.062, 0.41, 10), matPants);
    thigh.position.y = -0.205;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.41;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.39, 10), matPants);
    shin.position.y = -0.195;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.21), matDark);
    boot.position.set(0, -0.39, 0.045);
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
      targetBodyY = Math.abs(Math.cos(phase)) * (animState === 'sprint' ? 0.065 : 0.035);
      targetBodyPitch = animState === 'sprint' ? 0.22 : 0.12;
      bodyPivot.rotation.y = THREE.MathUtils.lerp(bodyPivot.rotation.y, Math.sin(phase) * 0.08, blend);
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
