import * as THREE from 'three';

/**
 * Creates a detailed low-poly White Sedan Car or Green/Yellow Indian Auto-Rickshaw
 * modeled after the Baramunda Street View vehicles, with rotating wheels.
 */
export function createVehicleModel(type = 'car') {
  const root = new THREE.Group();
  const wheels = [];

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });

  function addWheel(x, y, z) {
    const wGrp = new THREE.Group();
    wGrp.position.set(x, y, z);
    wGrp.add(new THREE.Mesh(wheelGeo, wheelMat));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.24, 8), rimMat);
    rim.rotation.z = Math.PI / 2;
    wGrp.add(rim);
    root.add(wGrp);
    wheels.push(wGrp);
  }

  if (type === 'auto' || type === 'auto_black') {
    const isBlack = type === 'auto_black';
    const greenMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x18181b : 0x15803d, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const roofMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x09090b : 0x1f2937, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.2 });

    // Lower chassis & front nose
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.65, 2.45), greenMat);
    base.position.set(0, 0.58, 0);
    base.castShadow = true;
    root.add(base);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 2.48), yellowMat);
    trim.position.set(0, 0.36, 0);
    root.add(trim);

    // Canopy roof & pillars
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.22, 2.1), roofMat);
    roof.position.set(0, 1.62, -0.1);
    roof.castShadow = true;
    root.add(roof);

    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.62, 0.08), glassMat);
    frontShield.position.set(0, 1.22, 0.92);
    frontShield.rotation.x = -0.2;
    root.add(frontShield);

    // Headlight & taillights
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    head.position.set(0, 0.65, 1.24);
    root.add(head);

    // 3-wheel Indian Auto silhouette
    addWheel(0, 0.28, 0.95);
    addWheel(-0.68, 0.28, -0.82);
    addWheel(0.68, 0.28, -0.82);
  } else {
    // White Sedan Car (matching Street View sedan)
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.3 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

    // Lower body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.66, 4.1), whiteMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    root.add(body);

    // Cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.56, 2.05), whiteMat);
    cabin.position.set(0, 1.2, -0.15);
    cabin.castShadow = true;
    root.add(cabin);

    // Windows
    const winSide = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.4, 1.85), glassMat);
    winSide.position.set(0, 1.2, -0.15);
    root.add(winSide);

    // Bumpers
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.2, 0.16), darkMat);
    bumperF.position.set(0, 0.36, 2.05);
    root.add(bumperF);

    // Headlights & Taillights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.06), hlMat);
      hl.position.set(sx, 0.65, 2.06);
      root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), tlMat);
      tl.position.set(sx, 0.68, -2.06);
      root.add(tl);
    }

    addWheel(-0.92, 0.32, 1.28);
    addWheel(0.92, 0.32, 1.28);
    addWheel(-0.92, 0.32, -1.28);
    addWheel(0.92, 0.32, -1.28);
  }

  function updateWheels(speed, dt) {
    const spin = speed * dt * 2.8;
    for (const w of wheels) {
      w.rotation.x += spin;
    }
  }

  return { group: root, updateWheels };
}
