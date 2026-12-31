import * as THREE from 'three';
import { createLicensePlateTexture, createAmaBusSideTexture } from '../engine/textures.js';
import { createBikeRiderRig } from '../characters/rider-ik.js';

/**
 * Creates detailed driveable Odisha vehicles modeled after real Bhubaneswar streets:
 * - suv (Red/Black Brezza-style SUV, OD 02 CZ 2366)
 * - car (White Sedan Car, OD 02 BW 1042)
 * - ama_bus (Green/White AMA Electric Bus, OD 02 XN 3765)
 * - bike (Royal Enfield Classic motorcycle, OD 02 AQ 4884)
 * - auto / auto_black (Green/Yellow & Black/Yellow Indian Auto-Rickshaws)
 */
export function createVehicleModel(type = 'car') {
  const root = new THREE.Group();
  const wheels = [];
  let riderRig = null;

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.23, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.75 });

  function addWheel(x, y, z, scale = 1) {
    const wGrp = new THREE.Group();
    wGrp.position.set(x, y, z);
    wGrp.scale.setScalar(scale);
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    tire.castShadow = true;
    wGrp.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    wGrp.add(rim);
    root.add(wGrp);
    wheels.push(wGrp);
  }

  function addPlate(plateText, x, y, z, rotY = Math.PI) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.14),
      new THREE.MeshBasicMaterial({ map: createLicensePlateTexture(plateText) })
    );
    plate.position.set(x, y, z);
    plate.rotation.y = rotY;
    root.add(plate);
  }

  if (type === 'ama_bus') {
    const sideMat = new THREE.MeshStandardMaterial({ map: createAmaBusSideTexture(), roughness: 0.35, metalness: 0.12 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35, metalness: 0.15 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.82 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 });

    const lowerBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 1.35, 8.6),
      [sideMat, sideMat, whiteMat, whiteMat, greenMat, greenMat]
    );
    lowerBody.position.set(0, 1.12, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    root.add(lowerBody);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 8.5), greenMat);
    roof.position.set(0, 2.75, 0);
    roof.castShadow = true;
    root.add(roof);

    // Interior blue bus seats visible through glass
    for (let sz = -2.8; sz <= 2.6; sz += 1.05) {
      for (const sx of [-0.72, 0.72]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.45), seatMat);
        seat.position.set(sx, 1.85, sz);
        root.add(seat);
      }
    }

    const glassWrap = new THREE.Mesh(new THREE.BoxGeometry(2.43, 0.92, 8.3), glassMat);
    glassWrap.position.set(0, 2.22, 0);
    root.add(glassWrap);

    // Rear & Front Taillights / Headlights + Destination LED
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (const sx of [-0.95, 0.95]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.06), tlMat);
      tl.position.set(sx, 1.05, -4.32);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.06), hlMat);
      hl.position.set(sx, 0.85, 4.32);
      root.add(hl);
    }
    addPlate('OD 02 XN 3765', 0, 0.65, -4.32, Math.PI);
    addPlate('OD 02 XN 3765', 0, 0.65, 4.32, 0);

    addWheel(-1.16, 0.42, 2.75, 1.25);
    addWheel(1.16, 0.42, 2.75, 1.25);
    addWheel(-1.16, 0.42, -2.75, 1.25);
    addWheel(1.16, 0.42, -2.75, 1.25);
  } else if (type === 'bike') {
    // Royal Enfield Classic Motorcycle
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xb8a378, roughness: 0.35, metalness: 0.4 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 1.45), darkMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.42), chromeMat);
    engine.position.set(0, 0.48, 0.08);
    root.add(engine);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.15, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.18, 0.34, -0.35);
    root.add(exhaust);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.55), tankMat);
    tank.position.set(0, 0.86, 0.24);
    tank.castShadow = true;
    root.add(tank);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.48), darkMat);
    seat.position.set(0, 0.78, -0.25);
    root.add(seat);

    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.68, 0.08), chromeMat);
    fork.position.set(0, 0.68, 0.62);
    fork.rotation.x = -0.32;
    root.add(fork);

    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.06), chromeMat);
    handlebar.position.set(0, 1.02, 0.52);
    root.add(handlebar);

    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.92, 0.74);
    root.add(hl);
    addPlate('OD 02 AQ 4884', 0, 0.52, -0.78, Math.PI);

    addWheel(0, 0.34, 0.72, 0.92);
    addWheel(0, 0.34, -0.66, 0.92);

    riderRig = createBikeRiderRig('police');
    riderRig.group.visible = false;
    root.add(riderRig.group);
  } else if (type === 'auto' || type === 'auto_black') {
    const isBlack = type === 'auto_black';
    const greenMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x18181b : 0x15803d, roughness: 0.42, metalness: 0.18 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x09090b : 0x1f2937, roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.75 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.65, 2.45), greenMat);
    base.position.set(0, 0.58, 0);
    base.castShadow = true;
    root.add(base);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 2.48), yellowMat);
    trim.position.set(0, 0.36, 0);
    root.add(trim);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.22, 2.1), roofMat);
    roof.position.set(0, 1.62, -0.1);
    roof.castShadow = true;
    root.add(roof);

    // Side canopy pillars
    for (const sx of [-0.62, 0.62]) {
      for (const sz of [0.65, -0.88]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.06), roofMat);
        pil.position.set(sx, 1.2, sz);
        root.add(pil);
      }
    }

    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.62, 0.08), glassMat);
    frontShield.position.set(0, 1.22, 0.92);
    frontShield.rotation.x = -0.2;
    root.add(frontShield);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    head.position.set(0, 0.65, 1.24);
    root.add(head);
    addPlate('OD 02 T 8812', 0, 0.42, -1.24, Math.PI);

    addWheel(0, 0.28, 0.95, 0.84);
    addWheel(-0.68, 0.28, -0.82, 0.84);
    addWheel(0.68, 0.28, -0.82, 0.84);
  } else {
    // Red/Black Brezza-style SUV ('suv') or White Sedan ('car')
    const isSuv = type === 'suv';
    const paintMat = new THREE.MeshStandardMaterial({
      color: isSuv ? 0xb91c1c : 0xf8fafc,
      roughness: 0.24,
      metalness: 0.45,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: isSuv ? 0x111827 : 0xf8fafc,
      roughness: 0.26,
      metalness: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.92, isSuv ? 0.78 : 0.66, 4.18), paintMat);
    body.position.set(0, isSuv ? 0.7 : 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, isSuv ? 0.62 : 0.56, isSuv ? 2.35 : 2.05), roofMat);
    cabin.position.set(0, isSuv ? 1.38 : 1.2, isSuv ? -0.25 : -0.15);
    cabin.castShadow = true;
    root.add(cabin);

    const winSide = new THREE.Mesh(new THREE.BoxGeometry(1.7, isSuv ? 0.46 : 0.4, isSuv ? 2.15 : 1.85), glassMat);
    winSide.position.set(0, isSuv ? 1.36 : 1.2, isSuv ? -0.25 : -0.15);
    root.add(winSide);

    // Side mirrors
    for (const sx of [-0.96, 0.96]) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.14), roofMat);
      mir.position.set(sx, isSuv ? 1.15 : 1.02, 0.58);
      root.add(mir);
    }

    // Bumpers & rear diffuser
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.18), darkMat);
    bumperF.position.set(0, 0.36, 2.1);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.18), darkMat);
    bumperR.position.set(0, 0.38, -2.1);
    root.add(bumperF, bumperR);

    // Headlights & Taillights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.06), hlMat);
      hl.position.set(sx, isSuv ? 0.74 : 0.65, 2.11);
      root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.06), tlMat);
      tl.position.set(sx, isSuv ? 0.84 : 0.68, -2.11);
      root.add(tl);
    }
    addPlate(isSuv ? 'OD 02 CZ 2366' : 'OD 02 BW 1042', 0, isSuv ? 0.62 : 0.56, -2.12, Math.PI);
    addPlate(isSuv ? 'OD 02 CZ 2366' : 'OD 02 BW 1042', 0, isSuv ? 0.52 : 0.48, 2.12, 0);

    addWheel(-0.94, 0.34, 1.32);
    addWheel(0.94, 0.34, 1.32);
    addWheel(-0.94, 0.34, -1.32);
    addWheel(0.94, 0.34, -1.32);
  }

  function updateWheels(speed, dt) {
    const spin = speed * dt * 2.8;
    for (const w of wheels) {
      w.rotation.x += spin;
    }
  }

  function updateRider(visible, steer = 0, speed = 0) {
    if (!riderRig) return;
    riderRig.group.visible = visible;
    if (visible) {
      riderRig.updateIK(steer, speed);
    }
  }

  return { group: root, updateWheels, updateRider };
}
