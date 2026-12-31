import * as THREE from 'three';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';
import {
  createCheckeredCurbTexture,
  createTripathyShopTexture,
  createAsianBusBannersTexture,
  createMahadevShopTexture,
  createIsbtFasciaTexture,
  createAmaBusSideTexture,
} from './textures.js';
import { getPBRTextureSet, getBuildingWindowSet, ensureUv2 } from '../graphics/pbr-textures.js';
import { createCharacterModel } from '../characters/character-factory.js';
import { createChunkManager } from '../world/chunk-manager.js';
import { getTerrainHeight } from '../world/terrain.js';
import { buildSplineRoadGeometry } from '../world/spline-roads.js';
import { buildWaterBodies } from '../world/water-shader.js';

const CHUNK_SIZE = 140;

function getChunkKey(x, z) {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;
}

function buildOdishaTemple(x, z) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);

  const stoneSet = getPBRTextureSet('stone', 2, 1);
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf6f3ee,
    map: stoneSet.map,
    normalMap: stoneSet.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: stoneSet.roughnessMap,
    aoMap: stoneSet.aoMap,
    aoMapIntensity: 0.48,
    roughness: 0.72,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc23131,
    normalMap: stoneSet.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.64,
    metalness: 0.04,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xde1d48,
    normalMap: stoneSet.normalMap,
    roughness: 0.52,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.7,
  });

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
    const geo = ensureUv2(new THREE.BoxGeometry(t.w, t.h, t.w));
    const m = new THREE.Mesh(geo, t.mat);
    m.position.y = t.y;
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.surface = 'concrete';
    grp.add(m);
  }

  // Amalaka & Kalasha spire
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 1.1, 18), pinkMat);
  dome.position.y = 6.35;
  dome.castShadow = true;
  grp.add(dome);
  const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 14), goldMat);
  kalasha.position.y = 7.45;
  kalasha.castShadow = true;
  grp.add(kalasha);

  return grp;
}

function buildParkedBus(x, z, yaw, amaBus = false) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = yaw;

  const sideMat = amaBus
    ? new THREE.MeshPhysicalMaterial({ map: createAmaBusSideTexture(), roughness: 0.3, metalness: 0.14, clearcoat: 0.6, envMapIntensity: 1.2 })
    : new THREE.MeshPhysicalMaterial({ color: 0x1d6fe8, roughness: 0.35, metalness: 0.18, clearcoat: 0.55, envMapIntensity: 1.2 });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.7, 9.6),
    amaBus ? [sideMat, sideMat, new THREE.MeshPhysicalMaterial({ color: 0x22c55e, roughness: 0.32, clearcoat: 0.6 }), sideMat, sideMat, sideMat] : sideMat
  );
  body.position.y = 1.65;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  if (!amaBus) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.66, 0.45, 9.65),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 })
    );
    stripe.position.y = 1.65;
    grp.add(stripe);
  }

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(2.64, 0.85, 8.8),
    new THREE.MeshPhysicalMaterial({ color: 0x111e30, roughness: 0.06, metalness: 0.6, clearcoat: 1.0, reflectivity: 1.0, envMapIntensity: 1.8 })
  );
  glass.position.y = 2.35;
  grp.add(glass);

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.88 });
  for (const [wx, wz] of [[-1.25, 3.1], [1.25, 3.1], [-1.25, -3.1], [1.25, -3.1]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.45, wz);
    w.castShadow = true;
    grp.add(w);
  }
  return grp;
}

/**
 * Builds the Baramunda Bus Stand & Maa Kali Temple 3D streetscape with full PBR materials,
 * Sobel normal maps, AO maps, glowing emissive windows/lamps, sky-reflective glass, and instancing.
 */
export function buildBhubaneswarWorld(scene) {
  // 250m Spatial Chunk Streaming (Splat-Mapped Terrain + Poisson Trees + Wind-Sway Grass)
  const chunkManager = createChunkManager(scene);
  chunkManager.update(0, 0, 0, 1);

  // Animated Ripple Water Bodies + Planar Reflector + Road Puddles
  const waterSystem = buildWaterBodies(scene, LEVEL_DATA.waters || []);

  // Reusable PBR texture sets (cached in pbr-textures.js)
  const grassSet = getPBRTextureSet('grass', 10, 10);
  const asphaltSet = getPBRTextureSet('asphalt', 32, 3);
  const asphaltMajorSet = getPBRTextureSet('asphalt', 1, 1);
  const footpathSet = getPBRTextureSet('footpath', 56, 1);
  const barkSet = getPBRTextureSet('bark', 1, 2);
  const concreteSet = getPBRTextureSet('concrete', 2, 2);
  const metalSet = getPBRTextureSet('metal', 2, 2);
  const stoneSet = getPBRTextureSet('stone', 2, 2);
  const windowSet = getBuildingWindowSet();

  // Real OSM Parks & Baramunda Bus Stand tarmac (converted from Lambert to PBR)
  const parkMat = new THREE.MeshStandardMaterial({
    color: 0x5c8b4a,
    map: grassSet.map,
    normalMap: grassSet.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: grassSet.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const busLotMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    map: asphaltMajorSet.map,
    normalMap: asphaltMajorSet.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: asphaltMajorSet.roughnessMap,
    roughness: 0.84,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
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
    mesh.userData.surface = pk.kind === 'bus_station' ? 'concrete' : 'grass';
    scene.add(mesh);
  }

  // Green park strip on right side of Baramunda Street View road (160m stretch)
  const rightPark = new THREE.Mesh(
    ensureUv2(new THREE.PlaneGeometry(165, 20, 4, 2)),
    parkMat
  );
  rightPark.rotation.x = -Math.PI / 2;
  rightPark.position.set(42, 0.02, 17);
  rightPark.receiveShadow = true;
  rightPark.userData.surface = 'grass';
  scene.add(rightPark);

  // Real OSM Spline Roads (CatmullRomCurve3 with subtle camber + PBR asphalt)
  const roadMatMajor = new THREE.MeshStandardMaterial({
    color: 0x5c636e,
    map: asphaltMajorSet.map,
    normalMap: asphaltMajorSet.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: asphaltMajorSet.roughnessMap,
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  const roadMatMinor = new THREE.MeshStandardMaterial({
    color: 0x6b717c,
    map: asphaltMajorSet.map,
    normalMap: asphaltMajorSet.normalMap,
    normalScale: new THREE.Vector2(0.15, 0.15),
    roughnessMap: asphaltMajorSet.roughnessMap,
    roughness: 0.84,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  for (const r of LEVEL_DATA.roads) {
    const isMajor = r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'trunk';
    const width = isMajor ? 12.0 : r.kind === 'trunk_link' || r.kind === 'primary_link' ? 8.0 : 6.0;
    const geo = buildSplineRoadGeometry(r.points, width, 0.08);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, isMajor ? roadMatMajor : roadMatMinor);
    mesh.receiveShadow = true;
    mesh.userData.surface = 'concrete';
    scene.add(mesh);
  }

  // Continuous 185m paved Baramunda corridor (x = -62 to +125) with PBR asphalt + normal/roughness/AO
  const mainAsphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltSet.map,
    normalMap: asphaltSet.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: asphaltSet.roughnessMap,
    aoMap: asphaltSet.aoMap,
    aoMapIntensity: 0.25,
    roughness: 0.8,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });
  const mainAsphalt = new THREE.Mesh(
    ensureUv2(new THREE.PlaneGeometry(188, 13.6, 12, 4)),
    mainAsphaltMat
  );
  mainAsphalt.rotation.x = -Math.PI / 2;
  mainAsphalt.position.set(32, 0.035, 0);
  mainAsphalt.receiveShadow = true;
  mainAsphalt.userData.surface = 'concrete';
  scene.add(mainAsphalt);

  // Concrete sidewalks + Black-and-White Checkered Curbs on BOTH sides
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: footpathSet.map,
    normalMap: footpathSet.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: footpathSet.roughnessMap,
    aoMap: footpathSet.aoMap,
    aoMapIntensity: 0.4,
    roughness: 0.86,
  });
  const curbL = new THREE.Mesh(ensureUv2(new THREE.BoxGeometry(188, 0.18, 2.4)), sidewalkMat);
  curbL.position.set(32, 0.09, -6.9);
  curbL.receiveShadow = true;
  curbL.userData.surface = 'concrete';
  scene.add(curbL);
  const curbR = new THREE.Mesh(ensureUv2(new THREE.BoxGeometry(188, 0.18, 2.2)), sidewalkMat);
  curbR.position.set(32, 0.09, 6.8);
  curbR.receiveShadow = true;
  curbR.userData.surface = 'concrete';
  scene.add(curbR);

  const checkeredTex = createCheckeredCurbTexture(76);
  checkeredTex.colorSpace = THREE.SRGBColorSpace;
  const checkeredMat = new THREE.MeshStandardMaterial({
    map: checkeredTex,
    normalMap: concreteSet.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.8,
  });
  const curbStripL = new THREE.Mesh(new THREE.BoxGeometry(188, 0.2, 0.28), checkeredMat);
  curbStripL.position.set(32, 0.1, -5.7);
  curbStripL.receiveShadow = true;
  const curbStripR = new THREE.Mesh(new THREE.BoxGeometry(188, 0.2, 0.28), checkeredMat);
  curbStripR.position.set(32, 0.1, 5.75);
  curbStripR.receiveShadow = true;
  scene.add(curbStripL, curbStripR);

  // Green median hedge strip in front of Zone 1 Travel Shops
  const hedge = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.72, 0.9),
    new THREE.MeshStandardMaterial({
      color: 0x357a38,
      map: grassSet.map,
      normalMap: grassSet.normalMap,
      roughness: 0.88,
    })
  );
  hedge.position.set(-37, 0.45, -6.1);
  hedge.castShadow = true;
  hedge.receiveShadow = true;
  scene.add(hedge);

  // Instanced dashed white center line along full 185m stretch (PBR painted markings)
  const paintLineMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, metalness: 0.04 });
  const dashCount = 36;
  const dashGeo = new THREE.PlaneGeometry(2.6, 0.18);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMesh = new THREE.InstancedMesh(dashGeo, paintLineMat, dashCount);
  dashMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    dummy.position.set(-56 + i * 5.2, 0.05, 0);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashMesh);

  // Zebra crossing & overhead gantry at x = +86m
  const zebraGeo = new THREE.PlaneGeometry(2.8, 0.65);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraMesh = new THREE.InstancedMesh(zebraGeo, paintLineMat, 8);
  zebraMesh.receiveShadow = true;
  for (let i = 0; i < 8; i++) {
    dummy.position.set(86, 0.055, -4.5 + i * 1.3);
    dummy.updateMatrix();
    zebraMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(zebraMesh);

  // Overhead highway gantry sign (PBR steel)
  const gantryMat = new THREE.MeshStandardMaterial({
    color: 0x3b485a,
    map: metalSet.map,
    normalMap: metalSet.normalMap,
    roughnessMap: metalSet.roughnessMap,
    metalness: 0.78,
    roughness: 0.35,
    envMapIntensity: 1.35,
  });
  const gPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 12), gantryMat);
  gPostL.position.set(90, 3.1, -6.5);
  gPostL.castShadow = true;
  const gPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 12), gantryMat);
  gPostR.position.set(90, 3.1, 6.5);
  gPostR.castShadow = true;
  const gBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 1.8, 9.5),
    new THREE.MeshStandardMaterial({ color: 0x138808, roughness: 0.42, metalness: 0.15 })
  );
  gBoard.position.set(90, 5.4, 0);
  gBoard.castShadow = true;
  scene.add(gPostL, gPostR, gBoard);

  // Vertical black iron picket fences (PBR metal)
  const picketGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
  const railGeo = new THREE.BoxGeometry(188, 0.07, 0.08);
  const fenceMat = new THREE.MeshStandardMaterial({
    color: 0x1c2432,
    metalness: 0.75,
    roughness: 0.38,
    envMapIntensity: 1.2,
  });
  const picketCount = 520;
  const picketMesh = new THREE.InstancedMesh(picketGeo, fenceMat, picketCount);
  let pIdx = 0;
  for (let i = 0; i < 260; i++) {
    const fx = -58 + i * 0.7;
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
    const railL = new THREE.Mesh(new THREE.BoxGeometry(38, 0.07, 0.08), fenceMat);
    railL.position.set(3, ry, -7.8);
    scene.add(railR, railL);
  }

  // Chunked Real OSM Extruded Buildings (57 real buildings) with PBR windows, normal/AO & emissive glow!
  const chunks = new Map();
  const osmColors = [0xe6d9c6, 0xd8c3a5, 0xcab9a3, 0xbfcdd9, 0xd9bfa8];
  const osmPalette = osmColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        map: windowSet.map,
        emissive: new THREE.Color(0xffb75e),
        emissiveMap: windowSet.emissiveMap,
        emissiveIntensity: 0.9,
        normalMap: windowSet.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: windowSet.roughnessMap,
        aoMap: windowSet.aoMap,
        aoMapIntensity: 0.52,
        roughness: 0.72,
        metalness: 0.12,
        envMapIntensity: 1.1,
      })
  );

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
      ensureUv2(geo);
      mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = baseY;
    } else {
      const geo = ensureUv2(new THREE.BoxGeometry(b.w, b.h, b.d));
      mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, baseY + b.h / 2, b.z);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.surface = 'concrete';
    chunks.get(key).add(mesh);
  }

  // Zone 1, 2, 3 Street-level Baramunda Shops, Temple, and ISBT Terminal
  scene.add(buildOdishaTemple(3, -13.5));

  const tripathyTex = createTripathyShopTexture();
  tripathyTex.colorSpace = THREE.SRGBColorSpace;
  const asianBusTex = createAsianBusBannersTexture();
  asianBusTex.colorSpace = THREE.SRGBColorSpace;
  const mahadevTex = createMahadevShopTexture();
  mahadevTex.colorSpace = THREE.SRGBColorSpace;
  const isbtTex = createIsbtFasciaTexture();
  isbtTex.colorSpace = THREE.SRGBColorSpace;

  const shopWallMatCache = new Map();
  const getShopWallMat = (color) => {
    if (!shopWallMatCache.has(color)) {
      shopWallMatCache.set(
        color,
        new THREE.MeshStandardMaterial({
          color,
          map: concreteSet.map,
          normalMap: concreteSet.normalMap,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughnessMap: concreteSet.roughnessMap,
          aoMap: concreteSet.aoMap,
          aoMapIntensity: 0.48,
          roughness: 0.78,
        })
      );
    }
    return shopWallMatCache.get(color);
  };

  for (const s of LEVEL_DATA.designedSolids) {
    if (s.kind === 'temple') continue;
    const m = new THREE.Mesh(
      ensureUv2(new THREE.BoxGeometry(s.w, s.h, s.d)),
      getShopWallMat(s.color)
    );
    m.position.set(s.x, s.y, s.z);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.surface = 'concrete';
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
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.45,
          metalness: 0.15,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: tex,
          emissiveIntensity: 0.28,
        })
      );
      facade.position.set(s.x, s.y, s.z + s.d / 2 + 0.04);
      scene.add(facade);

      if (s.kind === 'shop_asianbus') {
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(11, 2.8, 0.15),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4, wireframe: true })
        );
        frame.position.set(s.x, s.h + 1.4, s.z + 1.0);
        scene.add(frame);
      }
    } else if (s.kind === 'isbt_terminal') {
      // Sky-reflecting glass curtain wall (MeshPhysicalMaterial) + canopy + Odia/English ISBT fascia
      const glassWall = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w - 2, s.h - 1.6),
        new THREE.MeshPhysicalMaterial({
          color: 0x1a3658,
          roughness: 0.06,
          metalness: 0.72,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 1.0,
          envMapIntensity: 2.0,
        })
      );
      glassWall.position.set(s.x, s.y - 0.4, s.z + s.d / 2 + 0.05);
      scene.add(glassWall);

      const canopy = new THREE.Mesh(
        ensureUv2(new THREE.BoxGeometry(s.w + 2, 0.5, 4.5)),
        new THREE.MeshStandardMaterial({
          color: 0x475569,
          map: metalSet.map,
          normalMap: metalSet.normalMap,
          roughness: 0.45,
          metalness: 0.55,
          envMapIntensity: 1.35,
        })
      );
      canopy.position.set(s.x, s.h - 0.2, s.z + s.d / 2 + 2.0);
      canopy.castShadow = true;
      canopy.receiveShadow = true;
      scene.add(canopy);

      const fascia = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w, 1.9),
        new THREE.MeshStandardMaterial({
          map: isbtTex,
          roughness: 0.38,
          emissive: new THREE.Color(0xfff4d6),
          emissiveMap: isbtTex,
          emissiveIntensity: 0.35,
        })
      );
      fascia.position.set(s.x, s.h - 0.2, s.z + s.d / 2 + 4.28);
      scene.add(fascia);

      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0xa2b0c2,
        map: concreteSet.map,
        normalMap: concreteSet.normalMap,
        roughness: 0.72,
      });
      for (let px = s.x - 34; px <= s.x + 34; px += 11) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, s.h, 0.65), pillarMat);
        pillar.position.set(px, s.h / 2, s.z + s.d / 2 + 3.6);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        scene.add(pillar);
      }
      const barMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.2 });
      for (let bx = s.x - 28; bx <= s.x + 28; bx += 7) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 0.35), barMat);
        bar.position.set(bx, 0.55, -7.2);
        bar.castShadow = true;
        scene.add(bar);
      }
    }
  }

  // Parked Odisha Buses at Baramunda Bus Stand bays
  scene.add(buildParkedBus(50, 62, Math.PI / 2, true));
  scene.add(buildParkedBus(64, 62, Math.PI / 2, false));

  // South U-Turn Loop Island
  const uturnApron = new THREE.Mesh(
    ensureUv2(new THREE.CircleGeometry(8.2, 32)),
    mainAsphaltMat
  );
  uturnApron.rotation.x = -Math.PI / 2;
  uturnApron.position.set(89, 0.036, 0);
  uturnApron.receiveShadow = true;
  uturnApron.userData.surface = 'concrete';
  scene.add(uturnApron);

  const islandCurb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.25, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, normalMap: concreteSet.normalMap, roughness: 0.72 })
  );
  islandCurb.position.set(89, 0.12, 0);
  islandCurb.receiveShadow = true;
  const islandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 0.26, 24),
    parkMat
  );
  islandGrass.position.set(89, 0.14, 0);
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkSet.map,
    normalMap: barkSet.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: barkSet.roughnessMap,
    aoMap: barkSet.aoMap,
    aoMapIntensity: 0.5,
    roughness: 0.92,
  });
  const islandTrunk = new THREE.Mesh(ensureUv2(new THREE.CylinderGeometry(0.14, 0.22, 2.6, 10)), barkMat);
  islandTrunk.position.set(89, 1.4, 0);
  islandTrunk.castShadow = true;
  const islandCrown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.4, 2),
    new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.82, metalness: 0.02 })
  );
  islandCrown.position.set(89, 3.0, 0);
  islandCrown.castShadow = true;
  scene.add(islandCurb, islandGrass, islandTrunk, islandCrown);

  // Potted terracotta street planters along the Baramunda sidewalks
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9a4626, normalMap: stoneSet.normalMap, roughness: 0.86 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
  for (let px = -50; px <= 94; px += 12) {
    for (const pz of [-6.0, 6.0]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 10), potMat);
      pot.position.set(px, 0.38, pz);
      pot.castShadow = true;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), shrubMat);
      bush.position.set(px, 0.72, pz);
      bush.castShadow = true;
      scene.add(pot, bush);
    }
  }

  // Instanced Park Rocks along grass strips (System 3 detail geometry)
  const rockGeo = new THREE.DodecahedronGeometry(0.45, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x7c7368,
    map: stoneSet.map,
    normalMap: stoneSet.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: stoneSet.roughnessMap,
    roughness: 0.9,
  });
  const rockCount = 26;
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  for (let i = 0; i < rockCount; i++) {
    dummy.position.set(-38 + i * 5.8, 0.14, i % 2 === 0 ? 11.4 + (i % 3) * 1.4 : 21.5 + (i % 3) * 1.1);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
    dummy.scale.set(0.8 + (i % 4) * 0.28, 0.45 + (i % 3) * 0.18, 0.7 + (i % 3) * 0.25);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(rockMesh);

  // Lush Realistic Shade Trees (multi-segment tapered trunks + layered foliage clusters + bark normal map)
  const treeCoords = [];
  for (let i = 0; i < 32; i++) {
    treeCoords.push({ x: -42 + i * 5.2, z: 9.6, s: 0.92 + (i % 3) * 0.14 });
    treeCoords.push({ x: -40 + i * 5.2, z: 14.6, s: 1.0 + (i % 2) * 0.16 });
  }
  for (const lx of [-48, -32, -20, -4, 14, 30]) {
    treeCoords.push({ x: lx, z: -7.9, s: 1.05 });
  }

  const trunkMesh = new THREE.InstancedMesh(
    ensureUv2(new THREE.CylinderGeometry(0.15, 0.27, 3.6, 10, 2)),
    barkMat,
    treeCoords.length
  );
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const crownGeo = new THREE.IcosahedronGeometry(1.32, 2);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x347f36,
    map: grassSet.map,
    normalMap: grassSet.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.84,
    metalness: 0.02,
  });
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length * 5);
  crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;

  let leafIdx = 0;
  const clusterOffsets = [
    [0, 4.8, 0, 1.15],
    [-0.88, 4.18, 0.45, 0.85],
    [0.88, 4.22, -0.45, 0.85],
    [0.15, 4.28, 0.78, 0.8],
    [-0.25, 4.3, -0.72, 0.78],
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
      dummy.scale.set(tc.s * cs, tc.s * cs * 0.8, tc.s * cs);
      dummy.updateMatrix();
      crownMesh.setMatrixAt(leafIdx++, dummy.matrix);
    }
  });
  scene.add(trunkMesh);
  scene.add(crownMesh);

  // Twin-arm Y-shaped Bhubaneswar Street Lamps with emissive bloom bulbs!
  const lampPts = [];
  for (let i = -30; i <= 115; i += 18) {
    lampPts.push({ x: i, z: 7.4 });
  }
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.15, 5.5, 10),
    gantryMat,
    lampPts.length
  );
  const armMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.2, 0.14, 0.16),
    gantryMat,
    lampPts.length
  );
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe9b8,
    emissive: new THREE.Color(0xffc970),
    emissiveIntensity: 1.5,
    roughness: 0.2,
    toneMapped: false,
  });
  const bulbMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    lampBulbMat,
    lampPts.length * 2
  );
  const nightLampLights = [];
  let bIdx = 0;
  lampPts.forEach((p, i) => {
    dummy.position.set(p.x, 2.75, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, 5.45, p.z);
    dummy.updateMatrix();
    armMesh.setMatrixAt(i, dummy.matrix);

    for (const dx of [-0.95, 0.95]) {
      dummy.position.set(p.x + dx, 5.34, p.z);
      dummy.updateMatrix();
      bulbMesh.setMatrixAt(bIdx++, dummy.matrix);
    }

    // Add 3 lightweight warm point lights along corridor for dramatic night glow
    if (i % 3 === 1 && nightLampLights.length < 3) {
      const pl = new THREE.PointLight(0xffb866, 0, 26, 1.5);
      pl.position.set(p.x, 5.2, p.z);
      scene.add(pl);
      nightLampLights.push(pl);
    }
  });
  poleMesh.castShadow = true;
  scene.add(poleMesh, armMesh, bulbMesh);

  // Overhead festival bunting flags strung across the Baramunda road
  const buntingColors = [0xef4444, 0xfbbf24, 0x22c55e, 0x3b82f6, 0xf97316];
  const flagGeo = new THREE.ConeGeometry(0.18, 0.34, 3);
  flagGeo.rotateX(Math.PI);
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
  const flagMats = buntingColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }));
  for (const bx of [-26, 0, 26, 52, 78]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 14.4, 4), wireMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(bx, 5.4, 0);
    scene.add(wire);
    for (let f = 0; f < 16; f++) {
      const fz = -6.2 + f * 0.82;
      const flag = new THREE.Mesh(flagGeo, flagMats[f % flagMats.length]);
      flag.position.set(bx, 5.22 - Math.sin((f / 15) * Math.PI) * 0.35, fz);
      scene.add(flag);
    }
  }

  // Parked Scooters & Motorcycles outside Zone 1 Travel Shops
  const scooterBodyMat = new THREE.MeshPhysicalMaterial({ color: 0x334155, roughness: 0.28, metalness: 0.55, clearcoat: 0.75, envMapIntensity: 1.4 });
  const scooterWheelMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.88 });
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
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.12), gantryMat);
    handlebar.position.set(0, 0.92, 0.48);
    sc.add(handlebar);
    for (const wz of [-0.52, 0.52]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), scooterWheelMat);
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
    ensureUv2(new THREE.CylinderGeometry(0.15, 0.25, 7.8, 8, 2)),
    barkMat,
    palmCount
  );
  palmTrunk.castShadow = true;
  const frondGeo = new THREE.BoxGeometry(2.6, 0.1, 0.55);
  const palmLeaf = new THREE.InstancedMesh(
    frondGeo,
    new THREE.MeshStandardMaterial({ color: 0x3a8f3e, roughness: 0.72 }),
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
  scene.add(palmTrunk, palmLeaf);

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
    waterSystem,
    setAtmosphere(atm) {
      chunkManager.setAtmosphere(atm);
      waterSystem.material.uniforms.uSunDir.value.copy(atm.sunDir);
      waterSystem.material.uniforms.uSunColor.value.copy(atm.sunColor);
      waterSystem.material.uniforms.uSkyColor.value.copy(atm.fogColor);

      const wEm = atm.windowEmissive ?? 0.9;
      for (const m of osmPalette) m.emissiveIntensity = wEm;

      const lEm = atm.lampEmissive ?? 1.5;
      lampBulbMat.emissiveIntensity = lEm;
      for (const pl of nightLampLights) {
        pl.intensity = atm.preset === 'night' ? 32 : atm.preset === 'sunset' ? 6.0 : 0;
        pl.distance = 40;
      }
    },
    setRain(active) {
      waterSystem.setRain(active);
      chunkManager.setRain(active);
      // Wet glossy roads & sidewalks during rain (smooth reflections, low normal bump)
      mainAsphaltMat.roughness = active ? 0.34 : 0.8;
      mainAsphaltMat.envMapIntensity = active ? 1.35 : 0.85;
      mainAsphaltMat.normalScale.set(active ? 0.08 : 0.18, active ? 0.08 : 0.18);
      roadMatMajor.roughness = active ? 0.34 : 0.78;
      roadMatMajor.envMapIntensity = active ? 1.3 : 0.9;
      roadMatMinor.roughness = active ? 0.38 : 0.84;
      sidewalkMat.roughness = active ? 0.42 : 0.86;
    },
    setQuality(tier) {
      waterSystem.setQuality(tier);
      const aniso = tier.anisotropy || 1;
      for (const t of [asphaltSet.map, footpathSet.map, stoneSet.map, windowSet.map, barkSet.map]) {
        if (t) t.anisotropy = aniso;
      }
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
      bulbMesh.visible = visible;
    },
  };
}
