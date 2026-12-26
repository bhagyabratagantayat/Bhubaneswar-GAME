import * as THREE from 'three';
import { LEVEL_DATA } from '../level/bhubaneswar-level.js';

/**
 * Builds the compact 3D Bhubaneswar neighbourhood from LEVEL_DATA.
 * Uses InstancedMesh for trees and street lamps to keep draw calls low for Android.
 */
export function buildBhubaneswarWorld(scene) {
  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshLambertMaterial({ color: 0x0b162a })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Roads
  for (const r of LEVEL_DATA.roads) {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(r.w, r.d),
      new THREE.MeshLambertMaterial({ color: r.color })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(r.x, 0.015, r.z);
    road.receiveShadow = true;
    scene.add(road);
  }

  // Central Ekamra Park grass
  for (const pk of LEVEL_DATA.parks) {
    const park = new THREE.Mesh(
      new THREE.PlaneGeometry(pk.w, pk.d),
      new THREE.MeshLambertMaterial({ color: pk.color })
    );
    park.rotation.x = -Math.PI / 2;
    park.position.set(pk.x, 0.02, pk.z);
    park.receiveShadow = true;
    scene.add(park);
  }

  // Solid buildings, temple, walls, crates, benches
  for (const s of LEVEL_DATA.solids) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, s.h, s.d),
      new THREE.MeshLambertMaterial({ color: s.color })
    );
    mesh.position.set(s.x, s.y, s.z);
    mesh.castShadow = s.kind !== 'boundary';
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Subtle warm window accent on buildings
    if (s.kind === 'building') {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.06, 0.35, s.d + 0.06),
        new THREE.MeshBasicMaterial({ color: 0xf7c65b })
      );
      strip.position.set(s.x, s.y + s.h * 0.25, s.z);
      scene.add(strip);
    }
  }

  // Instanced Trees (2 draw calls total)
  const treeCount = LEVEL_DATA.trees.length;
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.38, 2.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x5c4033 }),
    treeCount
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.7, 3.6, 7),
    new THREE.MeshLambertMaterial({ color: 0x15803d }),
    treeCount
  );
  const dummy = new THREE.Object3D();
  LEVEL_DATA.trees.forEach((t, i) => {
    dummy.position.set(t.x, 1.1, t.z);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, 3.6, t.z);
    dummy.updateMatrix();
    crownMesh.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunkMesh);
  scene.add(crownMesh);

  // Instanced Street Lamps (2 draw calls total)
  const lampCount = LEVEL_DATA.lamps.length;
  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.14, 4.5, 6),
    new THREE.MeshLambertMaterial({ color: 0x475569 }),
    lampCount
  );
  const bulbMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    lampCount
  );
  LEVEL_DATA.lamps.forEach((l, i) => {
    dummy.position.set(l.x, 2.25, l.z);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(l.x, 4.6, l.z);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
  });
  scene.add(poleMesh);
  scene.add(bulbMesh);

  return {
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
