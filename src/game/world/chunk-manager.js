import * as THREE from 'three';
import { buildTerrainChunkGeometry, createSplatTerrainMaterial, getTerrainHeight } from './terrain.js';
import { samplePoissonPoints, createWindGrassMaterial, createGrassTuftGeometry } from './foliage.js';
import { getPBRTextureSet, ensureUv2 } from '../graphics/pbr-textures.js';

const CHUNK_SIZE = 250;

function isInsideBaramundaFlatZone(x, z) {
  return x >= -95 && x <= 145 && z >= -42 && z <= 48;
}

/**
 * Spatial Chunk Streaming Manager (250m chunks).
 * Dynamically loads/unloads splat-mapped terrain, Poisson-scattered trees with PBR bark,
 * and wind-swaying grass around the player as they ride from Patia to Khandagiri.
 */
export function createChunkManager(scene) {
  const terrainMat = createSplatTerrainMaterial();
  const grassMat = createWindGrassMaterial();
  const grassGeo = createGrassTuftGeometry();
  const barkSet = getPBRTextureSet('bark', 1, 2);

  const trunkGeo = ensureUv2(new THREE.CylinderGeometry(0.18, 0.3, 3.8, 8));
  const crownGeo = new THREE.IcosahedronGeometry(1.65, 1);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkSet.map,
    normalMap: barkSet.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: barkSet.roughnessMap,
    aoMap: barkSet.aoMap,
    aoMapIntensity: 0.45,
    roughness: 0.92,
  });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85, metalness: 0.02 });

  const activeChunks = new Map(); // key -> THREE.Group
  const dummy = new THREE.Object3D();

  function buildChunk(cxIdx, czIdx) {
    const cx = cxIdx * CHUNK_SIZE;
    const cz = czIdx * CHUNK_SIZE;
    const grp = new THREE.Group();

    // 1. Splat-mapped terrain tile (subdivided for smooth rolling Odisha hills)
    const tGeo = buildTerrainChunkGeometry(cx, cz, CHUNK_SIZE, 16);
    const tMesh = new THREE.Mesh(tGeo, terrainMat);
    tMesh.position.set(cx, -0.08, cz);
    tMesh.receiveShadow = true;
    tMesh.userData.surface = 'dirt';
    grp.add(tMesh);

    // 2. Poisson-scattered trees across the chunk (skipping Baramunda flat terminal/shops)
    const seed = (cxIdx * 73856093) ^ (czIdx * 19349663);
    const treePts = samplePoissonPoints(
      cx - CHUNK_SIZE / 2,
      cx + CHUNK_SIZE / 2,
      cz - CHUNK_SIZE / 2,
      cz + CHUNK_SIZE / 2,
      28,
      14,
      seed
    ).filter((p) => !isInsideBaramundaFlatZone(p.x, p.z));

    if (treePts.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePts.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePts.length);
      trunks.castShadow = true;
      trunks.receiveShadow = true;
      crowns.castShadow = true;
      crowns.receiveShadow = true;
      treePts.forEach((p, i) => {
        const py = getTerrainHeight(p.x, p.z);
        dummy.position.set(p.x, py + 1.9 * p.scale, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.x, py + 4.5 * p.scale, p.z);
        dummy.scale.set(p.scale, p.scale * 0.85, p.scale);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);
      });
      grp.add(trunks, crowns);
    }

    // 3. Wind-swaying instanced grass tufts
    const grassPts = samplePoissonPoints(
      cx - CHUNK_SIZE / 2,
      cx + CHUNK_SIZE / 2,
      cz - CHUNK_SIZE / 2,
      cz + CHUNK_SIZE / 2,
      14,
      36,
      seed ^ 0x9e3779b9
    ).filter((p) => !(p.x >= -64 && p.x <= 104 && p.z >= -9 && p.z <= 9));

    if (grassPts.length > 0) {
      const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassPts.length);
      grassPts.forEach((p, i) => {
        const py = getTerrainHeight(p.x, p.z);
        dummy.position.set(p.x, py, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(0.9 + (p.scale - 0.8) * 0.8);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
      });
      grp.add(grass);
    }

    scene.add(grp);
    return grp;
  }

  function disposeChunk(grp) {
    scene.remove(grp);
    grp.traverse((child) => {
      if (child.isMesh && child.geometry && child.geometry !== grassGeo && child.geometry !== trunkGeo && child.geometry !== crownGeo) {
        child.geometry.dispose();
      }
    });
  }

  function update(px, pz, timeSec, radius = 1) {
    grassMat.uniforms.uTime.value = timeSec;
    const pcx = Math.round(px / CHUNK_SIZE);
    const pcz = Math.round(pz / CHUNK_SIZE);

    const needed = new Set();
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const key = `${pcx + dx},${pcz + dz}`;
        needed.add(key);
        if (!activeChunks.has(key)) {
          activeChunks.set(key, buildChunk(pcx + dx, pcz + dz));
        }
      }
    }

    for (const [key, grp] of activeChunks.entries()) {
      if (!needed.has(key)) {
        disposeChunk(grp);
        activeChunks.delete(key);
      }
    }
  }

  return {
    update,
    terrainMaterial: terrainMat,
    grassMaterial: grassMat,
    setAtmosphere({ sunDir, sunColor, fogColor, fogDensity, rain }) {
      terrainMat.uniforms.uSunDir.value.copy(sunDir);
      terrainMat.uniforms.uSunColor.value.copy(sunColor);
      terrainMat.uniforms.uFogColor.value.copy(fogColor);
      terrainMat.uniforms.uFogDensity.value = fogDensity;
      if (typeof rain === 'boolean') {
        terrainMat.uniforms.uWetness.value = rain ? 0.78 : 0.0;
      }
    },
    setRain(active) {
      terrainMat.uniforms.uWetness.value = active ? 0.78 : 0.0;
    },
  };
}
