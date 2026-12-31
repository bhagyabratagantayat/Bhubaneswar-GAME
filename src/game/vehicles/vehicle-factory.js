import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createLicensePlateTexture, createAmaBusSideTexture } from '../engine/textures.js';
import { createBikeRiderRig } from '../characters/rider-ik.js';

/**
 * Creates detailed driveable Odisha vehicles modeled after real Bhubaneswar streets:
 * - suv (Red/Black Brezza-style SUV, OD 02 CZ 2366)
 * - car (White Sedan Car, OD 02 BW 1042)
 * - ama_bus (Green/White AMA Electric Bus, OD 02 XN 3765)
 * - bike (Royal Enfield Classic motorcycle, OD 02 AQ 4884)
 * - auto / auto_black (Green/Yellow & Black/Yellow Indian Auto-Rickshaws)
 * Upgraded with beveled RoundedBoxGeometry, clearcoat PBR paint, reflective glass,
 * wheel arches, chrome trim, and bloom-ready emissive headlights/taillights.
 */
export function createVehicleModel(type = 'car') {
  const root = new THREE.Group();
  const wheels = [];
  const lightMats = [];
  let riderRig = null;

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.23, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.88, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.18, metalness: 0.92, envMapIntensity: 1.4 });
  const archMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.15 });

  function makeEmissiveLight(colorHex, baseIntensity = 2.6) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: baseIntensity,
      roughness: 0.12,
      metalness: 0.1,
      toneMapped: false,
    });
    lightMats.push({ mat, baseIntensity });
    return mat;
  }

  function addWheel(x, y, z, scale = 1, withArch = false) {
    const wGrp = new THREE.Group();
    wGrp.position.set(x, y, z);
    wGrp.scale.setScalar(scale);
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wGrp.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12), rimMat);
    rim.rotation.z = Math.PI / 2;
    wGrp.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.27, 8), rimMat);
    hub.rotation.z = Math.PI / 2;
    wGrp.add(hub);
    root.add(wGrp);
    wheels.push(wGrp);

    if (withArch) {
      const archGeo = new THREE.TorusGeometry(0.39 * scale, 0.045 * scale, 6, 12, Math.PI);
      archGeo.rotateY(Math.PI / 2);
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(x + (x > 0 ? 0.04 : -0.04), y + 0.02, z);
      root.add(arch);
    }
  }

  function addPlate(plateText, x, y, z, rotY = Math.PI) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.14),
      new THREE.MeshStandardMaterial({ map: createLicensePlateTexture(plateText), roughness: 0.4, metalness: 0.1 })
    );
    plate.position.set(x, y, z);
    plate.rotation.y = rotY;
    root.add(plate);
  }

  if (type === 'ama_bus') {
    const sideMat = new THREE.MeshPhysicalMaterial({ map: createAmaBusSideTexture(), roughness: 0.28, metalness: 0.15, clearcoat: 0.65, clearcoatRoughness: 0.18, envMapIntensity: 1.2 });
    const greenMat = new THREE.MeshPhysicalMaterial({ color: 0x22c55e, roughness: 0.28, metalness: 0.18, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 1.25 });
    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.12, clearcoat: 0.5, envMapIntensity: 1.15 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.06, metalness: 0.55, clearcoat: 1.0, reflectivity: 1.0, envMapIntensity: 1.7, transparent: true, opacity: 0.78 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.75 });

    const lowerBody = new THREE.Mesh(
      new RoundedBoxGeometry(2.45, 1.35, 8.6, 2, 0.12),
      [sideMat, sideMat, whiteMat, whiteMat, greenMat, greenMat]
    );
    lowerBody.position.set(0, 1.12, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    root.add(lowerBody);

    const roof = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.24, 8.5, 2, 0.09), greenMat);
    roof.position.set(0, 2.75, 0);
    roof.castShadow = true;
    root.add(roof);

    for (let sz = -2.8; sz <= 2.6; sz += 1.05) {
      for (const sx of [-0.72, 0.72]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.45), seatMat);
        seat.position.set(sx, 1.85, sz);
        root.add(seat);
      }
    }

    const glassWrap = new THREE.Mesh(new RoundedBoxGeometry(2.43, 0.92, 8.3, 2, 0.06), glassMat);
    glassWrap.position.set(0, 2.22, 0);
    root.add(glassWrap);

    const tlMat = makeEmissiveLight(0xff3b30, 2.6);
    const hlMat = makeEmissiveLight(0xfff4d0, 3.0);
    for (const sx of [-0.95, 0.95]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.06), tlMat);
      tl.position.set(sx, 1.05, -4.32);
      root.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.06), hlMat);
      hl.position.set(sx, 0.85, 4.32);
      root.add(hl);
    }
    addPlate('OD 02 XN 3765', 0, 0.65, -4.32, Math.PI);
    addPlate('OD 02 XN 3765', 0, 0.65, 4.32, 0);

    addWheel(-1.16, 0.42, 2.75, 1.25, true);
    addWheel(1.16, 0.42, 2.75, 1.25, true);
    addWheel(-1.16, 0.42, -2.75, 1.25, true);
    addWheel(1.16, 0.42, -2.75, 1.25, true);
  } else if (type === 'bike') {
    const tankMat = new THREE.MeshPhysicalMaterial({ color: 0xb8a378, roughness: 0.24, metalness: 0.55, clearcoat: 0.85, envMapIntensity: 1.4 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xecf2f9, roughness: 0.12, metalness: 0.96, envMapIntensity: 1.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.72, metalness: 0.2 });

    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.38, 1.45, 2, 0.05), darkMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const engine = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.32, 0.42, 2, 0.04), chromeMat);
    engine.position.set(0, 0.48, 0.08);
    root.add(engine);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.18, 12), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.18, 0.34, -0.35);
    root.add(exhaust);

    const tank = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.25, 0.56, 3, 0.08), tankMat);
    tank.position.set(0, 0.86, 0.24);
    tank.castShadow = true;
    root.add(tank);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.12, 0.48, 2, 0.04), darkMat);
    seat.position.set(0, 0.78, -0.25);
    root.add(seat);

    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.68, 0.08), chromeMat);
    fork.position.set(0, 0.68, 0.62);
    fork.rotation.x = -0.32;
    root.add(fork);

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.78, 8), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.02, 0.52);
    root.add(handlebar);

    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 12), makeEmissiveLight(0xfff4d0, 3.1));
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.92, 0.74);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), makeEmissiveLight(0xff3b30, 2.5));
    tl.position.set(0, 0.74, -0.74);
    root.add(tl);
    addPlate('OD 02 AQ 4884', 0, 0.52, -0.78, Math.PI);

    addWheel(0, 0.34, 0.72, 0.92);
    addWheel(0, 0.34, -0.66, 0.92);

    riderRig = createBikeRiderRig('police');
    riderRig.group.visible = false;
    root.add(riderRig.group);
  } else if (type === 'auto' || type === 'auto_black') {
    const isBlack = type === 'auto_black';
    const greenMat = new THREE.MeshPhysicalMaterial({ color: isBlack ? 0x18181b : 0x15803d, roughness: 0.32, metalness: 0.25, clearcoat: 0.6, envMapIntensity: 1.25 });
    const yellowMat = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.34, metalness: 0.15, clearcoat: 0.55, envMapIntensity: 1.2 });
    const roofMat = new THREE.MeshStandardMaterial({ color: isBlack ? 0x09090b : 0x1f2937, roughness: 0.86 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, roughness: 0.06, metalness: 0.35, clearcoat: 1.0, envMapIntensity: 1.6, transparent: true, opacity: 0.72 });

    const base = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.65, 2.45, 2, 0.1), greenMat);
    base.position.set(0, 0.58, 0);
    base.castShadow = true;
    root.add(base);

    const trim = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.22, 2.48, 2, 0.06), yellowMat);
    trim.position.set(0, 0.36, 0);
    root.add(trim);

    const roof = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.22, 2.1, 2, 0.08), roofMat);
    roof.position.set(0, 1.62, -0.1);
    roof.castShadow = true;
    root.add(roof);

    for (const sx of [-0.62, 0.62]) {
      for (const sz of [0.65, -0.88]) {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), roofMat);
        pil.position.set(sx, 1.2, sz);
        root.add(pil);
      }
    }

    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.62, 0.06), glassMat);
    frontShield.position.set(0, 1.22, 0.92);
    frontShield.rotation.x = -0.2;
    root.add(frontShield);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), makeEmissiveLight(0xfff4c2, 2.8));
    head.position.set(0, 0.65, 1.24);
    root.add(head);
    const tlMat = makeEmissiveLight(0xff3b30, 2.4);
    for (const sx of [-0.46, 0.46]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.05), tlMat);
      tl.position.set(sx, 0.56, -1.24);
      root.add(tl);
    }
    addPlate('OD 02 T 8812', 0, 0.42, -1.24, Math.PI);

    addWheel(0, 0.28, 0.95, 0.84);
    addWheel(-0.68, 0.28, -0.82, 0.84);
    addWheel(0.68, 0.28, -0.82, 0.84);
  } else {
    // Red/Black Brezza-style SUV ('suv') or White Sedan ('car')
    const isSuv = type === 'suv';
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: isSuv ? 0xb91c1c : 0xf4f7fb,
      roughness: 0.2,
      metalness: 0.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.5,
    });
    const roofMat = new THREE.MeshPhysicalMaterial({
      color: isSuv ? 0x11151d : 0xf4f7fb,
      roughness: 0.22,
      metalness: 0.4,
      clearcoat: 0.9,
      envMapIntensity: 1.4,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1322,
      roughness: 0.05,
      metalness: 0.6,
      clearcoat: 1.0,
      reflectivity: 1.0,
      envMapIntensity: 1.9,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.78, metalness: 0.15 });
    const chromeTrimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.92, envMapIntensity: 1.6 });

    const body = new THREE.Mesh(
      new RoundedBoxGeometry(1.92, isSuv ? 0.78 : 0.66, 4.18, 3, 0.13),
      paintMat
    );
    body.position.set(0, isSuv ? 0.7 : 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const cabin = new THREE.Mesh(
      new RoundedBoxGeometry(1.66, isSuv ? 0.62 : 0.56, isSuv ? 2.35 : 2.05, 3, 0.12),
      roofMat
    );
    cabin.position.set(0, isSuv ? 1.38 : 1.2, isSuv ? -0.25 : -0.15);
    cabin.castShadow = true;
    root.add(cabin);

    const winSide = new THREE.Mesh(
      new RoundedBoxGeometry(1.7, isSuv ? 0.46 : 0.4, isSuv ? 2.15 : 1.85, 2, 0.06),
      glassMat
    );
    winSide.position.set(0, isSuv ? 1.36 : 1.2, isSuv ? -0.25 : -0.15);
    root.add(winSide);

    // Chrome grille accent strip
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.05), chromeTrimMat);
    grille.position.set(0, isSuv ? 0.74 : 0.65, 2.11);
    root.add(grille);

    // Side mirrors
    for (const sx of [-0.98, 0.98]) {
      const mir = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.11, 0.14, 2, 0.03), roofMat);
      mir.position.set(sx, isSuv ? 1.15 : 1.02, 0.58);
      root.add(mir);
    }

    // Beveled bumpers & rear diffuser
    const bumperF = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.22, 0.2, 2, 0.05), darkMat);
    bumperF.position.set(0, 0.36, 2.09);
    const bumperR = new THREE.Mesh(new RoundedBoxGeometry(1.94, 0.24, 0.2, 2, 0.05), darkMat);
    bumperR.position.set(0, 0.38, -2.09);
    root.add(bumperF, bumperR);

    // Emissive Headlights & Taillights (bloom intensity > 2)
    const hlMat = makeEmissiveLight(0xfff4d0, 3.0);
    const tlMat = makeEmissiveLight(0xff3b30, 2.6);
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.15, 0.06, 2, 0.02), hlMat);
      hl.position.set(sx, isSuv ? 0.74 : 0.65, 2.11);
      root.add(hl);
      const tl = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.14, 0.06, 2, 0.02), tlMat);
      tl.position.set(sx, isSuv ? 0.84 : 0.68, -2.11);
      root.add(tl);
    }
    addPlate(isSuv ? 'OD 02 CZ 2366' : 'OD 02 BW 1042', 0, isSuv ? 0.62 : 0.56, -2.12, Math.PI);
    addPlate(isSuv ? 'OD 02 CZ 2366' : 'OD 02 BW 1042', 0, isSuv ? 0.52 : 0.48, 2.12, 0);

    addWheel(-0.94, 0.34, 1.32, 1.0, true);
    addWheel(0.94, 0.34, 1.32, 1.0, true);
    addWheel(-0.94, 0.34, -1.32, 1.0, true);
    addWheel(0.94, 0.34, -1.32, 1.0, true);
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

  function setLightsIntensity(mult = 1.0) {
    for (const item of lightMats) {
      item.mat.emissiveIntensity = item.baseIntensity * mult;
    }
  }

  return { group: root, updateWheels, updateRider, setLightsIntensity };
}
