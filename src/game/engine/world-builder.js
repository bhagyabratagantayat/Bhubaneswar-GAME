import * as THREE from 'three';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';
import {
  createAsphaltTexture,
  createSidewalkTexture,
  createCheckeredCurbTexture,
  createTripathyShopTexture,
  createAsianBusBannersTexture,
  createMahadevShopTexture,
  createIsbtFasciaTexture,
  createLateriteDirtTexture,
  createBarkTexture,
  createAmaBusSideTexture,
} from './textures.js';
import { createCharacterModel } from '../characters/character-factory.js';
import { createChunkManager } from '../world/chunk-manager.js';
import { getTerrainHeight } from '../world/terrain.js';
import { buildSplineRoadGeometry } from '../world/spline-roads.js';
import { buildWaterBodies } from '../world/water-shader.js';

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

function buildParkedBus(x, z, yaw, amaBus = false) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = yaw;

  const sideMat = amaBus
    ? new THREE.MeshStandardMaterial({ map: createAmaBusSideTexture(), roughness: 0.4, metalness: 0.1 })
    : new THREE.MeshStandardMaterial({ color: 0x1d6fe8, roughness: 0.45, metalness: 0.1 });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.7, 9.6),
    amaBus ? [sideMat, sideMat, new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 }), sideMat, sideMat, sideMat] : sideMat
  );
  body.position.y = 1.65;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  if (!amaBus) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.66, 0.45, 9.65),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    stripe.position.y = 1.65;
    grp.add(stripe);
  }

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.64, 0.85, 8.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.35 })
  );
  glass.position.y = 2.35;
  grp.add(glass);

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  for (const [wx, wz] of [[-1.25, 3.1], [1.25, 3.1], [-1.25, -3.1], [1.25, -3.1]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.45, wz);
    w.castShadow = true;
    grp.add(w);
  }
  return grp;
}

/**
 * Builds the bright daylight Baramunda Bus Stand & Maa Kali Temple 3D streetscape.
 */
export function buildBhubaneswarWorld(scene) {
  // 250m Spatial Chunk Streaming (Splat-Mapped Terrain + Poisson Trees + Wind-Sway Grass)
  const chunkManager = createChunkManager(scene);
  chunkManager.update(0, 0, 0, 1);

  // Animated Ripple Water Bodies (real OSM lakes + scenic Baramunda Pond)
  const waterSystem = buildWaterBodies(scene, LEVEL_DATA.waters || []);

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

  // Real OSM Spline Roads (CatmullRomCurve3 aligned to terrain across Patia <-> Baramunda <-> Khandagiri)
  const roadMatMajor = new THREE.MeshStandardMaterial({ color: 0x474c54, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide });
  const roadMatMinor = new THREE.MeshStandardMaterial({ color: 0x565c66, roughness: 0.85, side: THREE.DoubleSide });
  for (const r of LEVEL_DATA.roads) {
    const isMajor = r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'trunk';
    const width = isMajor ? 12.0 : r.kind === 'trunk_link' || r.kind === 'primary_link' ? 8.0 : 6.0;
    const geo = buildSplineRoadGeometry(r.points, width, 0.08);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, isMajor ? roadMatMajor : roadMatMinor);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Continuous 185m paved Baramunda corridor (x = -62 to +125) with procedural asphalt & sidewalks
  const asphaltTex = createAsphaltTexture(32, 3);
  asphaltTex.colorSpace = THREE.SRGBColorSpace;
  const mainAsphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(188, 13.6),
    new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.82, metalness: 0.06 })
  );
  mainAsphalt.rotation.x = -Math.PI / 2;
  mainAsphalt.position.set(32, 0.035, 0);
  mainAsphalt.receiveShadow = true;
  scene.add(mainAsphalt);

  // Concrete sidewalks + Black-and-White Checkered Curbs on BOTH sides (matching MAP.mp4 & screenshots)
  const sidewalkTex = createSidewalkTexture(56, 1);
  sidewalkTex.colorSpace = THREE.SRGBColorSpace;
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.88 });
  const curbL = new THREE.Mesh(new THREE.BoxGeometry(188, 0.18, 2.4), sidewalkMat);
  curbL.position.set(32, 0.09, -6.9);
  curbL.receiveShadow = true;
  scene.add(curbL);
  const curbR = new THREE.Mesh(new THREE.BoxGeometry(188, 0.18, 2.2), sidewalkMat);
  curbR.position.set(32, 0.09, 6.8);
  curbR.receiveShadow = true;
  scene.add(curbR);

  const checkeredTex = createCheckeredCurbTexture(76);
  const checkeredMat = new THREE.MeshLambertMaterial({ map: checkeredTex });
  const curbStripL = new THREE.Mesh(new THREE.BoxGeometry(188, 0.2, 0.28), checkeredMat);
  curbStripL.position.set(32, 0.1, -5.7);
  const curbStripR = new THREE.Mesh(new THREE.BoxGeometry(188, 0.2, 0.28), checkeredMat);
  curbStripR.position.set(32, 0.1, 5.75);
  scene.add(curbStripL, curbStripR);

  // Green median hedge strip in front of Zone 1 Travel Shops (x = -58 to -16)
  const hedge = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.72, 0.9),
    new THREE.MeshLambertMaterial({ color: 0x2f7d32 })
  );
  hedge.position.set(-37, 0.45, -6.1);
  scene.add(hedge);

  // Instanced dashed white center line along full 185m stretch
  const dashCount = 36;
  const dashGeo = new THREE.PlaneGeometry(2.6, 0.18);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMesh = new THREE.InstancedMesh(dashGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }), dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(-56 + i * 5.2, 0.05, 0);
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

  // Real vertical black iron picket fences along left temple/park (z = -7.8) & right park (z = +7.2) for 180m
  const picketGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
  const railGeo = new THREE.BoxGeometry(188, 0.07, 0.08);
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const picketCount = 520;
  const picketMesh = new THREE.InstancedMesh(picketGeo, fenceMat, picketCount);
  let pIdx = 0;
  for (let i = 0; i < 260; i++) {
    const fx = -58 + i * 0.7;
    // Left iron fence only in front of Temple & ISBT (skip travel shop entrances)
    const fy = fx > -16 && fx < 22 ? 0.65 : -10;
    dummy.position.set(fx, fy, -7.8);
    dummy.updateMatrix();
    picketMesh.setMatrixAt(pIdx++, dummy.matrix);

    dummy.position.set(fx, 0.65, 7.2);
    dummy.updateMatrix();
    picketMesh.setMatrixAt(pIdx++, dummy.matrix);
  }
  scene.add(picketMesh);

  for (const ry of [0.35, 1.08]) {
    const railR = new THREE.Mesh(railGeo, fenceMat);
    railR.position.set(32, ry, 7.2);
    scene.add(railR);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(38, 0.07, 0.08), fenceMat);
    railL.position.set(3, ry, -7.8);
    scene.add(railL);
  }

  // Chunked Real OSM Extruded Buildings (57 real buildings around Baramunda <-> Fire Station)
  const chunks = new Map();
  const osmPalette = [
    new THREE.MeshStandardMaterial({ color: 0xe6d9c6, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xd8c3a5, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0xcab9a3, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0xbfcdd9, roughness: 0.75 }),
    new THREE.MeshStandardMaterial({ color: 0xd9bfa8, roughness: 0.82 }),
  ];

  for (const b of LEVEL_DATA.buildings) {
    const key = getChunkKey(b.x, b.z);
    if (!chunks.has(key)) {
      const grp = new THREE.Group();
      chunks.set(key, grp);
      scene.add(grp);
    }

    const baseY = getTerrainHeight(b.x, b.z);
    const mat = osmPalette[Math.abs(b.osmId) % osmPalette.length];
    let mesh;
    if (b.polygon && b.polygon.length >= 3) {
      const shape = new THREE.Shape();
      shape.moveTo(b.polygon[0].x, -b.polygon[0].z);
      for (let i = 1; i < b.polygon.length; i++) shape.lineTo(b.polygon[i].x, -b.polygon[i].z);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = baseY;
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      mesh.position.set(b.x, baseY + b.h / 2, b.z);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chunks.get(key).add(mesh);
  }

  // Zone 1, 2, 3 Street-level Baramunda Shops, Temple, and ISBT Terminal
  scene.add(buildOdishaTemple(3, -13.5));

  const tripathyTex = createTripathyShopTexture();
  const asianBusTex = createAsianBusBannersTexture();
  const mahadevTex = createMahadevShopTexture();
  const isbtTex = createIsbtFasciaTexture();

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

    if (s.kind === 'shop_tripathy' || s.kind === 'shop_asianbus' || s.kind === 'shop_mahadev') {
      const tex =
        s.kind === 'shop_tripathy'
          ? tripathyTex
          : s.kind === 'shop_asianbus'
            ? asianBusTex
            : mahadevTex;
      const facade = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w - 0.2, s.h - 0.1),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      facade.position.set(s.x, s.y, s.z + s.d / 2 + 0.04);
      scene.add(facade);

      if (s.kind === 'shop_asianbus') {
        // Rooftop billboard steel frame seen above asianbus.in
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(11, 2.8, 0.15),
          new THREE.MeshBasicMaterial({ color: 0x334155, wireframe: true })
        );
        frame.position.set(s.x, s.h + 1.4, s.z + 1.0);
        scene.add(frame);
      }
    } else if (s.kind === 'isbt_terminal') {
      // Modern glass curtain wall + overhanging canopy + Odia/English ISBT fascia (MAP.mp4)
      const glassWall = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w - 2, s.h - 1.6),
        new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.2, metalness: 0.5 })
      );
      glassWall.position.set(s.x, s.y - 0.4, s.z + s.d / 2 + 0.05);
      scene.add(glassWall);

      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 2, 0.5, 4.5),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
      );
      canopy.position.set(s.x, s.h - 0.2, s.z + s.d / 2 + 2.0);
      scene.add(canopy);

      const fascia = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w, 1.9),
        new THREE.MeshBasicMaterial({ map: isbtTex })
      );
      fascia.position.set(s.x, s.h - 0.2, s.z + s.d / 2 + 4.28);
      scene.add(fascia);

      // Structural pillars along ISBT frontage + orange traffic barricades (MAP.mp4)
      for (let px = s.x - 34; px <= s.x + 34; px += 11) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, s.h, 0.65),
          new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
        );
        pillar.position.set(px, s.h / 2, s.z + s.d / 2 + 3.6);
        scene.add(pillar);
      }
      for (let bx = s.x - 28; bx <= s.x + 28; bx += 7) {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(2.0, 0.95, 0.35),
          new THREE.MeshLambertMaterial({ color: 0xf97316 })
        );
        bar.position.set(bx, 0.55, -7.2);
        scene.add(bar);
      }
    }
  }

  // Parked Odisha Buses at Baramunda Bus Stand bays (AMA Electric Bus + Blue Mo Bus)
  scene.add(buildParkedBus(50, 62, Math.PI / 2, true));
  scene.add(buildParkedBus(64, 62, Math.PI / 2, false));

  // South U-Turn Loop Island (road ends stay open to connect onto NH-16 Khandagiri <-> Fire Station)

  // Rounded U-turn paved loop apron & landscaped central island at x = 89, z = 0
  const uturnApron = new THREE.Mesh(
    new THREE.CircleGeometry(8.2, 28),
    new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.82 })
  );
  uturnApron.rotation.x = -Math.PI / 2;
  uturnApron.position.set(89, 0.036, 0);
  uturnApron.receiveShadow = true;
  scene.add(uturnApron);

  const islandCurb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.25, 0.24, 20),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
  );
  islandCurb.position.set(89, 0.12, 0);
  islandCurb.receiveShadow = true;
  const islandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 0.26, 20),
    new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85 })
  );
  islandGrass.position.set(89, 0.14, 0);
  const islandTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 2.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.9 })
  );
  islandTrunk.position.set(89, 1.4, 0);
  islandTrunk.castShadow = true;
  const islandCrown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.4, 1),
    new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85, flatShading: true })
  );
  islandCrown.position.set(89, 3.0, 0);
  islandCrown.castShadow = true;
  scene.add(islandCurb, islandGrass, islandTrunk, islandCrown);

  // Potted terracotta street planters along the Baramunda sidewalks
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9a4626, roughness: 0.85 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
  for (let px = -50; px <= 94; px += 12) {
    for (const pz of [-6.0, 6.0]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 8), potMat);
      pot.position.set(px, 0.38, pz);
      pot.castShadow = true;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), shrubMat);
      bush.position.set(px, 0.72, pz);
      bush.castShadow = true;
      scene.add(pot, bush);
    }
  }

  // Lush Realistic Shade Trees (volumetric multi-cluster foliage casting crisp dappled shadows)
  const barkTex = createBarkTexture();
  const treeCoords = [];
  for (let i = 0; i < 32; i++) {
    treeCoords.push({ x: -42 + i * 5.2, z: 9.6, s: 0.92 + (i % 3) * 0.14 });
    treeCoords.push({ x: -40 + i * 5.2, z: 14.6, s: 1.0 + (i % 2) * 0.16 });
  }
  for (const lx of [-48, -32, -20, -4, 14, 30]) {
    treeCoords.push({ x: lx, z: -7.9, s: 1.05 });
  }

  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.25, 3.6, 8),
    new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 }),
    treeCoords.length
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const crownGeo = new THREE.IcosahedronGeometry(1.35, 1);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d32,
    roughness: 0.88,
    flatShading: true,
  });
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length * 4);
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;

  let leafIdx = 0;
  const clusterOffsets = [
    [0, 4.7, 0, 1.15],
    [-0.85, 4.15, 0.45, 0.85],
    [0.85, 4.2, -0.45, 0.85],
    [0.15, 4.25, 0.75, 0.8],
  ];
  treeCoords.forEach((tc, i) => {
    dummy.position.set(tc.x, 1.8 * tc.s, tc.z);
    dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);
    dummy.scale.set(tc.s, tc.s, tc.s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);

    for (const [ox, oy, oz, cs] of clusterOffsets) {
      dummy.position.set(tc.x + ox * tc.s, oy * tc.s, tc.z + oz * tc.s);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(tc.s * cs, tc.s * cs * 0.82, tc.s * cs);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(leafIdx++, dummy.matrix);
    }
  });
  scene.add(trunkMesh);
  scene.add(crownMesh);

  // Twin-arm Y-shaped Bhubaneswar Street Lamps (instanced along 150m stretch)
  const lampPts = [];
  for (let i = -30; i <= 115; i += 18) {
    lampPts.push({ x: i, z: 7.4 });
  }
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.14, 5.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 }),
    lampPts.length
  );
  const armMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.2, 0.14, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 }),
    lampPts.length
  );
  lampPts.forEach((p, i) => {
    dummy.position.set(p.x, 2.75, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 5.45, p.z);
    dummy.updateMatrix();
    armMesh.setMatrixAt(i, dummy.matrix);
  });
  poleMesh.castShadow = true;
  scene.add(poleMesh);
  scene.add(armMesh);

  // Overhead festival bunting flags strung across the Baramunda road (like GTA Bhubaneswar video)
  const buntingColors = [0xef4444, 0xfbbf24, 0x22c55e, 0x3b82f6, 0xf97316];
  const flagGeo = new THREE.ConeGeometry(0.18, 0.34, 3);
  flagGeo.rotateX(Math.PI);
  for (const bx of [-26, 0, 26, 52, 78]) {
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 14.4, 4),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    wire.rotation.x = Math.PI / 2;
    wire.position.set(bx, 5.4, 0);
    scene.add(wire);
    for (let f = 0; f < 16; f++) {
      const fz = -6.2 + f * 0.82;
      const flag = new THREE.Mesh(
        flagGeo,
        new THREE.MeshBasicMaterial({ color: buntingColors[f % buntingColors.length] })
      );
      flag.position.set(bx, 5.22 - Math.sin((f / 15) * Math.PI) * 0.35, fz);
      scene.add(flag);
    }
  }

  // Parked Scooters & Motorcycles outside Zone 1 Travel Shops
  const scooterBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.35 });
  const scooterWheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  for (const [sx, sz, syaw] of [
    [-47, -6.5, 0.25],
    [-42.5, -6.6, -0.15],
    [-33.5, -6.5, 0.35],
    [-28.8, -6.6, 0.1],
    [-21.5, -6.5, -0.22],
  ]) {
    const sc = new THREE.Group();
    sc.position.set(sx, 0.18, sz);
    sc.rotation.y = syaw;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 1.45), scooterBodyMat);
    frame.position.y = 0.45;
    frame.castShadow = true;
    sc.add(frame);
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.12), scooterBodyMat);
    handlebar.position.set(0, 0.92, 0.48);
    sc.add(handlebar);
    for (const wz of [-0.52, 0.52]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), scooterWheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.22, wz);
      sc.add(w);
    }
    scene.add(sc);
  }

  // Autonomous Articulated Walking Humans roaming along Baramunda sidewalks
  const pedestrians = [];
  for (let i = 0; i < 8; i++) {
    const ped = createCharacterModel(i % 2 === 0 ? 'chor' : 'police', '');
    const startX = -48 + i * 19;
    const zLane = i % 2 === 0 ? -6.7 : 6.4;
    ped.group.position.set(startX, 0.18, zLane);
    scene.add(ped.group);
    pedestrians.push({
      model: ped,
      minX: -54,
      maxX: 98,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 1.35 + (i % 3) * 0.25,
    });
  }

  // Multi-frond Coconut Palms behind temple & shops
  const palmCount = 18;
  const palmTrunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.15, 0.24, 7.8, 6),
    new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 }),
    palmCount
  );
  palmTrunk.castShadow = true;
  const frondGeo = new THREE.BoxGeometry(2.6, 0.1, 0.55);
  const palmLeaf = new THREE.InstancedMesh(
    frondGeo,
    new THREE.MeshStandardMaterial({ color: 0x3a8f3e, roughness: 0.75 }),
    palmCount * 6
  );
  palmLeaf.castShadow = true;
  let frondIdx = 0;
  for (let i = 0; i < palmCount; i++) {
    const px = -28 + i * 7.5;
    const pz = -19 - (i % 2) * 3;
    dummy.position.set(px, 3.9, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    palmTrunk.setMatrixAt(i, dummy.matrix);

    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      dummy.position.set(px + Math.cos(ang) * 1.1, 7.75, pz + Math.sin(ang) * 1.1);
      dummy.rotation.set(0, -ang, -0.28);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      palmLeaf.setMatrixAt(frondIdx++, dummy.matrix);
    }
  }
  scene.add(palmTrunk);
  scene.add(palmLeaf);

  function updateStreaming(px, pz, dt = 0.016, timeSec = 0) {
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    for (const [key, grp] of chunks.entries()) {
      const [cx, cz] = key.split(',').map(Number);
      grp.visible = Math.abs(cx - pcx) <= 5 && Math.abs(cz - pcz) <= 5;
    }
    chunkManager.update(px, pz, timeSec, 1);
    waterSystem.update(timeSec);
    for (const ped of pedestrians) {
      ped.model.group.position.x += ped.dir * ped.speed * dt;
      if (ped.model.group.position.x > ped.maxX) ped.dir = -1;
      if (ped.model.group.position.x < ped.minX) ped.dir = 1;
      ped.model.group.rotation.y = ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      ped.model.updateAnimation('walk', dt);
    }
  }

  return {
    updateStreaming,
    setAtmosphere(atm) {
      chunkManager.setAtmosphere(atm);
      waterSystem.material.uniforms.uSunDir.value.copy(atm.sunDir);
      waterSystem.material.uniforms.uSunColor.value.copy(atm.sunColor);
      waterSystem.material.uniforms.uSkyColor.value.copy(atm.fogColor);
    },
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
