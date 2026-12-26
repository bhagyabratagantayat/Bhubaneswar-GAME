import * as THREE from 'three';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';

const CHUNK_SIZE = 120;

function getChunkKey(x, z) {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;
}

function buildRoadRibbonGeometry(points, width) {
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

    positions.push(p.x + nx * half, 0.03, p.z + nz * half);
    positions.push(p.x - nx * half, 0.03, p.z - nz * half);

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

/**
 * Builds the real OpenStreetMap Bhubaneswar 3D district with chunked sector streaming,
 * extruded building footprints, real road ribbons, and readable golden-dusk lighting.
 */
export function buildBhubaneswarWorld(scene) {
  // Readable golden-dusk sky & ground
  scene.background = new THREE.Color(0x1f3456);
  scene.fog = new THREE.FogExp2(0x1f3456, 0.0042);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520),
    new THREE.MeshLambertMaterial({ color: 0x263244 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Real OSM Roads
  const roadMatMajor = new THREE.MeshLambertMaterial({ color: 0x1a2230, side: THREE.DoubleSide });
  const roadMatMinor = new THREE.MeshLambertMaterial({ color: 0x202a3b, side: THREE.DoubleSide });
  for (const r of LEVEL_DATA.roads) {
    const isMajor = r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'trunk';
    const width = isMajor ? 8.0 : r.kind === 'tertiary' ? 6.0 : 4.2;
    const geo = buildRoadRibbonGeometry(r.points, width);
    const mesh = new THREE.Mesh(geo, isMajor ? roadMatMajor : roadMatMinor);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Chunked Real OSM Extruded Buildings
  const chunks = new Map(); // key -> THREE.Group
  const matWarm = new THREE.MeshStandardMaterial({ color: 0xd8c7b0, roughness: 0.82 });
  const matTerracotta = new THREE.MeshStandardMaterial({ color: 0xc49c7c, roughness: 0.82 });
  const matSlate = new THREE.MeshStandardMaterial({ color: 0x8ea1b8, roughness: 0.78 });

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
      for (let i = 1; i < b.polygon.length; i++) {
        shape.lineTo(b.polygon[i].x, -b.polygon[i].z);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const mat = b.osmId % 3 === 0 ? matTerracotta : b.osmId % 2 === 0 ? matWarm : matSlate;
      mesh = new THREE.Mesh(geo, mat);
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), matWarm);
      mesh.position.set(b.x, b.h / 2, b.z);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    chunks.get(key).add(mesh);
  }

  // Boundary walls
  const boundMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  for (const s of LEVEL_DATA.solids) {
    if (s.kind !== 'boundary') continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), boundMat);
    m.position.set(s.x, s.y, s.z);
    scene.add(m);
  }

  // Instanced Street Lamps & Decorative Trees along OSM roads
  const lampPoints = [];
  for (let i = 0; i < LEVEL_DATA.roads.length; i += 2) {
    const pt = LEVEL_DATA.roads[i].points[0];
    if (pt) lampPoints.push(pt);
  }
  const lampCount = Math.min(40, lampPoints.length);
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.13, 4.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x475569 }),
    Math.max(1, lampCount)
  );
  const bulbMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    Math.max(1, lampCount)
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < lampCount; i++) {
    const pt = lampPoints[i];
    dummy.position.set(pt.x + 2.2, 2.1, pt.z);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(pt.x + 2.2, 4.3, pt.z);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(poleMesh);
  scene.add(bulbMesh);

  // Decorative Trees (sensible 3.2m height so they never block camera)
  const treeCount = Math.min(30, lampPoints.length);
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.25, 1.4, 6),
    new THREE.MeshLambertMaterial({ color: 0x5c4033 }),
    Math.max(1, treeCount)
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.1, 2.2, 7),
    new THREE.MeshLambertMaterial({ color: 0x15803d }),
    Math.max(1, treeCount)
  );
  for (let i = 0; i < treeCount; i++) {
    const pt = lampPoints[i];
    dummy.position.set(pt.x - 2.6, 0.7, pt.z + 1.5);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(pt.x - 2.6, 2.3, pt.z + 1.5);
    dummy.updateMatrix();
    crownMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(trunkMesh);
  scene.add(crownMesh);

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
    },
    setLampsVisible(visible) {
      poleMesh.visible = visible;
      bulbMesh.visible = visible;
    },
  };
}
