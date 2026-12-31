import * as THREE from 'three';

/**
 * Lightweight 2-bone analytical Inverse Kinematics (Law of Cosines) solver.
 * Used to keep the motorcycle rider's hands locked to handlebars and feet locked to footpegs
 * while leaning smoothly into turns.
 */
export function solveTwoBoneIK(rootPos, targetPos, len1, len2) {
  const dx = targetPos.x - rootPos.x;
  const dy = targetPos.y - rootPos.y;
  const dz = targetPos.z - rootPos.z;
  const dist = Math.min(len1 + len2 - 0.005, Math.max(0.05, Math.hypot(dx, dy, dz)));

  const cosKnee = Math.max(-1, Math.min(1, (len1 * len1 + len2 * len2 - dist * dist) / (2 * len1 * len2)));
  const bendAngle = Math.PI - Math.acos(cosKnee);

  const cosHip = Math.max(-1, Math.min(1, (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)));
  const pitchToTarget = Math.atan2(dz, -dy);
  const hipAngle = pitchToTarget + Math.acos(cosHip);

  return { hipAngle, bendAngle };
}

/**
 * Creates a seated IK motorcycle rider rig attached to a Royal Enfield bike frame.
 * Hands track handlebar grip targets and legs bend onto footpegs dynamically.
 */
export function createBikeRiderRig(role = 'police') {
  const isChor = role === 'chor';
  const root = new THREE.Group();
  const matCloth = new THREE.MeshStandardMaterial({ color: isChor ? 0x2c2f36 : 0x1b365d, roughness: 0.7 });
  const matPants = new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.8 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xd99e73, roughness: 0.62 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.88 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.82 });

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.88, -0.22);
  root.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.48, 10), matCloth);
  torso.position.set(0, 0.25, 0.08);
  torso.rotation.x = 0.28; // Forward athletic riding posture
  torso.castShadow = true;
  pelvis.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), matSkin);
  head.position.set(0, 0.56, 0.18);
  head.castShadow = true;
  pelvis.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.116, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    matHair
  );
  hair.position.set(0, 0.57, 0.17);
  pelvis.add(hair);

  // Articulated arm pair (upper + forearm) solved by 2-bone IK to handlebar grips
  const lenUpperArm = 0.28;
  const lenForeArm = 0.26;
  const lenThigh = 0.36;
  const lenShin = 0.34;

  function buildLimb(xOffset, yOffset, l1, l2, mat1, mat2) {
    const joint1 = new THREE.Group();
    joint1.position.set(xOffset, yOffset, 0);
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, l1, 8), mat1);
    seg1.position.y = -l1 / 2;
    seg1.castShadow = true;
    joint1.add(seg1);

    const joint2 = new THREE.Group();
    joint2.position.y = -l1;
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, l2, 8), mat2);
    seg2.position.y = -l2 / 2;
    seg2.castShadow = true;
    joint2.add(seg2);

    joint1.add(joint2);
    pelvis.add(joint1);
    return { joint1, joint2 };
  }

  const lArm = buildLimb(-0.2, 0.43, lenUpperArm, lenForeArm, matCloth, matCloth);
  const rArm = buildLimb(0.2, 0.43, lenUpperArm, lenForeArm, matCloth, matCloth);
  const lLeg = buildLimb(-0.14, 0.02, lenThigh, lenShin, matPants, matDark);
  const rLeg = buildLimb(0.14, 0.02, lenThigh, lenShin, matPants, matDark);

  function updateIK(steer = 0, speed = 0) {
    // Lean body into turn proportional to steering & speed
    const leanTarget = -steer * Math.min(1, Math.abs(speed) / 10) * 0.26;
    pelvis.rotation.z = THREE.MathUtils.lerp(pelvis.rotation.z, leanTarget, 0.2);

    // Handlebar grip targets in pelvis-local coordinates (shift opposite sides when steering!)
    const steerZ = steer * 0.08;
    const lGrip = { x: -0.32, y: 0.14, z: 0.68 - steerZ };
    const rGrip = { x: 0.32, y: 0.14, z: 0.68 + steerZ };

    const laIK = solveTwoBoneIK({ x: -0.2, y: 0.43, z: 0 }, lGrip, lenUpperArm, lenForeArm);
    lArm.joint1.rotation.x = -laIK.hipAngle;
    lArm.joint1.rotation.z = -0.22;
    lArm.joint2.rotation.x = -laIK.bendAngle * 0.55;

    const raIK = solveTwoBoneIK({ x: 0.2, y: 0.43, z: 0 }, rGrip, lenUpperArm, lenForeArm);
    rArm.joint1.rotation.x = -raIK.hipAngle;
    rArm.joint1.rotation.z = 0.22;
    rArm.joint2.rotation.x = -raIK.bendAngle * 0.55;

    // Footpeg targets in pelvis-local coordinates
    const lPeg = { x: -0.22, y: -0.5, z: 0.22 };
    const rPeg = { x: 0.22, y: -0.5, z: 0.22 };

    const llIK = solveTwoBoneIK({ x: -0.14, y: 0.02, z: 0 }, lPeg, lenThigh, lenShin);
    lLeg.joint1.rotation.x = -llIK.hipAngle;
    lLeg.joint2.rotation.x = llIK.bendAngle * 0.85;

    const rlIK = solveTwoBoneIK({ x: 0.14, y: 0.02, z: 0 }, rPeg, lenThigh, lenShin);
    rLeg.joint1.rotation.x = -rlIK.hipAngle;
    rLeg.joint2.rotation.x = rlIK.bendAngle * 0.85;
  }

  updateIK(0, 0);
  return { group: root, updateIK };
}
