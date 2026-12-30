import * as THREE from 'three';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';

const CHUNK_SIZE = 140;

function getChunkKey(x, z) {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;
}

function buildRoadRibbonGeometry(points, width, yOffset = 0.03) {
  const positions = [];
  const indices = [];
  const half = width / 2;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const nx = -dz;
    const nz = dx;

    positions.push(p.x + nx * half, yOffset, p.z + nz * half);
    positions.push(p.x - nx * half, yOffset, p.z - nz * half);

    if (i > 0) {
      const base = (i - 1) * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildOdishaTemple(x, z) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc83232, roughness: 0.65 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.6 });

  // Stepped white & red-striped Shikhara tiers (matching Maa Kali Temple reference)
  const tiers = [
    { w: 6.8, h: 1.6, y: 0.8, mat: whiteMat },
    { w: 6.9, h: 0.35, y: 1.75, mat: redMat },
    { w: 5.8, h: 1.2, y: 2.5, mat: whiteMat },
    { w: 5.9, h: 0.32, y: 3.25, mat: redMat },
    { w: 4.8, h: 1.0, y: 3.9, mat: whiteMat },
    { w: 4.9, h: 0.28, y: 4.5, mat: redMat },
    { w: 3.6, h: 0.9, y: 5.1, mat: whiteMat },
    { w: 3.7, h: 0.25, y: 5.65, mat: redMat },
  ];
  for (const t of tiers) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), t.mat);
    m.position.y = t.y;
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }

  // Amalaka & Kalasha spire
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 1.1, 12), pinkMat);
  dome.position.y = 6.35;
  grp.add(dome);
  const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 10), goldMat);
  kalasha.position.y = 7.45;
  grp.add(kalasha);

  return grp;
}

function buildParkedBus(x, z, yaw) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = yaw;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.7, 9.6),
    new THREE.MeshStandardMaterial({ color: 0x1d6fe8, roughness: 0.5 })
  );
  body.position.y = 1.65;
  body.castShadow = true;
  grp.add(body);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.66, 0.45, 9.65),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  stripe.position.y = 1.65;
  grp.add(stripe);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.64, 0.85, 8.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 })
  );
  glass.position.y = 2.35;
  grp.add(glass);

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  for (const [wx, wz] of [[-1.25, 3.1], [1.25, 3.1], [-1.25, -3.1], [1.25, -3.1]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.45, wz);
    grp.add(w);
  }
  return grp;
}

/**
 * Builds the bright daylight Baramunda Bus Stand & Maa Kali Temple 3D streetscape.
 */
export function buildBhubaneswarWorld(scene) {
  // Bright Odisha daytime sky
  scene.background = new THREE.Color(0x9bc4eb);
  scene.fog = new THREE.FogExp2(0xb7d4ef, 0.0028);

  // Warm sunlit earth ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(580, 580),
    new THREE.MeshLambertMaterial({ color: 0x9c9482 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Real OSM Parks & Baramunda Bus Stand tarmac
  const parkMat = new THREE.MeshLambertMaterial({ color: 0x4b7a3c, side: THREE.DoubleSide });
  const busLotMat = new THREE.MeshLambertMaterial({ color: 0x565c66, side: THREE.DoubleSide });
  for (const pk of LEVEL_DATA.parks) {
    if (!pk.polygon || pk.polygon.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(pk.polygon[0].x, -pk.polygon[0].z);
    for (let i = 1; i < pk.polygon.length; i++) shape.lineTo(pk.polygon[i].x, -pk.polygon[i].z);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, pk.kind === 'bus_station' ? busLotMat : parkMat);
    mesh.position.y = 0.015;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Green park strip on right side of Baramunda Street View road (160m stretch: x = -40 to +120)
  const rightPark = new THREE.Mesh(
    new THREE.PlaneGeometry(165, 20),
    new THREE.MeshLambertMaterial({ color: 0x4d7c3f })
  );
  rightPark.rotation.x = -Math.PI / 2;
  rightPark.position.set(42, 0.02, 17);
  rightPark.receiveShadow = true;
  scene.add(rightPark);

  // Real OSM Roads (sunlit grey asphalt)
  const roadMatMajor = new THREE.MeshLambertMaterial({ color: 0x454a52, side: THREE.DoubleSide });
  const roadMatMinor = new THREE.MeshLambertMaterial({ color: 0x565c66, side: THREE.DoubleSide });
  for (const r of LEVEL_DATA.roads) {
    const isMajor = r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'trunk';
    const width = isMajor ? 9.5 : r.kind === 'tertiary' ? 7.5 : 5.2;
    const geo = buildRoadRibbonGeometry(r.points, width, 0.03);
    const mesh = new THREE.Mesh(geo, isMajor ? roadMatMajor : roadMatMinor);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Continuous 165m paved Baramunda Maa Kali Temple Road corridor (x = -40 to +125) so zero dirt shows
  const mainAsphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(165, 13.6),
    new THREE.MeshLambertMaterial({ color: 0x4a5058 })
  );
  mainAsphalt.rotation.x = -Math.PI / 2;
  mainAsphalt.position.set(42, 0.035, 0);
  mainAsphalt.receiveShadow = true;
  scene.add(mainAsphalt);

  // Concrete sidewalks & curbs along full 165m stretch
  const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const curbL = new THREE.Mesh(new THREE.BoxGeometry(165, 0.18, 2.2), sidewalkMat);
  curbL.position.set(42, 0.09, -6.8);
  curbL.receiveShadow = true;
  scene.add(curbL);
  const curbR = new THREE.Mesh(new THREE.BoxGeometry(165, 0.18, 2.0), sidewalkMat);
  curbR.position.set(42, 0.09, 6.8);
  curbR.receiveShadow = true;
  scene.add(curbR);

  // Instanced dashed white center line along full 165m stretch
  const dashCount = 32;
  const dashGeo = new THREE.PlaneGeometry(2.6, 0.18);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMesh = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }), dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(-36 + i * 5.2, 0.05, 0);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashMesh);

  // Zebra crossing & overhead BARAMUNDA BUS STAND / NH-16 gantry at x = +86m
  const zebraGeo = new THREE.PlaneGeometry(2.8, 0.65);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraMesh = new THREE.InstancedMesh(zebraGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }), 8);
  for (let i = 0; i < 8; i++) {
    dummy.position.set(86, 0.055, -4.5 + i * 1.3);
    dummy.updateMatrix();
    zebraMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(zebraMesh);

  // Overhead highway gantry sign at x = +90m
  const gantryMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const gPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), gantryMat);
  gPostL.position.set(90, 3.1, -6.5);
  const gPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), gantryMat);
  gPostR.position.set(90, 3.1, 6.5);
  const gBoard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 9.5), new THREE.MeshLambertMaterial({ color: 0x138808 }));
  gBoard.position.set(90, 5.4, 0);
  scene.add(gPostL, gPostR, gBoard);

  // Real vertical black iron picket fences along left (z = -7.6) & right (z = +7.2) for 160m
  const picketGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
  const railGeo = new THREE.BoxGeometry(165, 0.07, 0.08);
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const picketCount = 460;
  const picketMesh = new THREE.InstancedMesh(picketGeo, fenceMat, picketCount);
  let pIdx = 0;
  for (let i = 0; i < 230; i++) {
    dummy.position.set(-38 + i * 0.7, 0.65, -7.6);
    dummy.updateMatrix();
    picketMesh.setMatrixAt(pIdx++, dummy.matrix);

    dummy.position.set(-38 + i * 0.7, 0.65, 7.2);
    dummy.updateMatrix();
    picketMesh.setMatrixAt(pIdx++, dummy.matrix);
  }
  scene.add(picketMesh);

  for (const rz of [-7.6, 7.2]) {
    for (const ry of [0.35, 1.08]) {
      const rail = new THREE.Mesh(railGeo, fenceMat);
      rail.position.set(42, ry, rz);
      scene.add(rail);
    }
  }

  // Chunked Real OSM Extruded Buildings
  const chunks = new Map();
  const matPlaster = new THREE.MeshStandardMaterial({ color: 0xe6d9c6, roughness: 0.8 });
  const matCream = new THREE.MeshStandardMaterial({ color: 0xd8cab6, roughness: 0.82 });

  for (const b of LEVEL_DATA.buildings) {
    const key = getChunkKey(b.x, b.z);
    if (!chunks.has(key)) {
      const grp = new THREE.Group();
      chunks.set(key, grp);
      scene.add(grp);
    }

    let mesh;
    if (b.polygon && b.polygon.length >= 3) {
      const shape = new THREE.Shape();
      shape.moveTo(b.polygon[0].x, -b.polygon[0].z);
      for (let i = 1; i < b.polygon.length; i++) shape.lineTo(b.polygon[i].x, -b.polygon[i].z);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      mesh = new THREE.Mesh(geo, b.osmId % 2 === 0 ? matPlaster : matCream);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), matPlaster);
      mesh.position.set(b.x, b.h / 2, b.z);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chunks.get(key).add(mesh);
  }

  // Street-level Maa Kali Temple, Hall, Roadside Shops & Baramunda Bus Stand Bays
  scene.add(buildOdishaTemple(3, -13));

  const awningColors = [0xff9933, 0x2589f4, 0x138808];
  for (const s of LEVEL_DATA.designedSolids) {
    if (s.kind === 'temple') continue;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, s.h, s.d),
      new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.78 })
    );
    m.position.set(s.x, s.y, s.z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);

    if (s.kind === 'shop') {
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.4, 0.35, 1.8),
        new THREE.MeshStandardMaterial({ color: awningColors[Math.abs(s.x) % 3], roughness: 0.6 })
      );
      awning.position.set(s.x, 2.7, s.z + s.d / 2 + 0.8);
      awning.rotation.x = 0.25;
      scene.add(awning);
    }
  }

  // Parked Odisha Buses at Baramunda Bus Stand bays
  scene.add(buildParkedBus(50, 62, Math.PI / 2));
  scene.add(buildParkedBus(64, 62, Math.PI / 2));

  // Boundary walls
  const boundMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  for (const s of LEVEL_DATA.solids) {
    if (s.kind !== 'boundary') continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), boundMat);
    m.position.set(s.x, s.y, s.z);
    scene.add(m);
  }

  // Twin-arm Y-shaped Bhubaneswar Street Lamps (instanced along 150m stretch)
  const lampPts = [];
  for (let i = -30; i <= 115; i += 18) {
    lampPts.push({ x: i, z: 7.4 });
  }
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.14, 5.5, 6),
    new THREE.MeshLambertMaterial({ color: 0x334155 }),
    lampPts.length
  );
  const armMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.2, 0.14, 0.16),
    new THREE.MeshLambertMaterial({ color: 0x334155 }),
    lampPts.length
  );
  lampPts.forEach((p, i) => {
    dummy.position.set(p.x, 2.75, p.z);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 5.45, p.z);
    dummy.updateMatrix();
    armMesh.setMatrixAt(i, dummy.matrix);
  });
  scene.add(poleMesh);
  scene.add(armMesh);

  // Lush Green Avenue Trees (right park, 160m) — high canopy (>=3.2m) so characters & camera stay clear
  const treeCount = 72;
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 3.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x5c4033 }),
    treeCount
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1.5, 1),
    new THREE.MeshLambertMaterial({ color: 0x2f7d32 }),
    treeCount
  );
  for (let i = 0; i < treeCount; i++) {
    const tx = -36 + (i % 36) * 4.5;
    const tz = i < 36 ? 10.5 : 14.5;
    dummy.position.set(tx, 1.6, tz);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 4.3, tz);
    dummy.updateMatrix();
    crownMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(trunkMesh);
  scene.add(crownMesh);

  // Multi-frond Coconut Palms behind temple & shops
  const palmCount = 18;
  const palmTrunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.15, 0.24, 7.8, 6),
    new THREE.MeshLambertMaterial({ color: 0x6d523c }),
    palmCount
  );
  const frondGeo = new THREE.BoxGeometry(2.6, 0.1, 0.55);
  const palmLeaf = new THREE.InstancedMesh(
    frondGeo,
    new THREE.MeshLambertMaterial({ color: 0x3a8f3e }),
    palmCount * 6
  );
  let frondIdx = 0;
  for (let i = 0; i < palmCount; i++) {
    const px = -28 + i * 7.5;
    const pz = -19 - (i % 2) * 3;
    dummy.position.set(px, 3.9, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    palmTrunk.setMatrixAt(i, dummy.matrix);

    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      dummy.position.set(px + Math.cos(ang) * 1.1, 7.75, pz + Math.sin(ang) * 1.1);
      dummy.rotation.set(0, -ang, -0.28);
      dummy.updateMatrix();
      palmLeaf.setMatrixAt(frondIdx++, dummy.matrix);
    }
  }
  scene.add(palmTrunk);
  scene.add(palmLeaf);

  function updateStreaming(px, pz) {
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    for (const [key, grp] of chunks.entries()) {
      const [cx, cz] = key.split(',').map(Number);
      grp.visible = Math.abs(cx - pcx) <= 2 && Math.abs(cz - pcz) <= 2;
    }
  }

  return {
    updateStreaming,
    setTreesVisible(visible) {
      trunkMesh.visible = visible;
      crownMesh.visible = visible;
      palmTrunk.visible = visible;
      palmLeaf.visible = visible;
    },
    setLampsVisible(visible) {
      poleMesh.visible = visible;
      armMesh.visible = visible;
    },
  };
}
