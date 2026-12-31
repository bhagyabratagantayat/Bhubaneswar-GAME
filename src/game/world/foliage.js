import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic Bridson-style Poisson-disc sampling inside a 2D chunk rectangle.
 * Guarantees natural spacing (minDist) with zero overlapping trees.
 */
export function samplePoissonPoints(minX, maxX, minZ, maxZ, minDist = 18, maxCount = 28, seed = 1) {
  const rng = mulberry32(seed);
  const pts = [];
  const minDistSq = minDist * minDist;
  const maxAttempts = maxCount * 14;

  for (let i = 0; i < maxAttempts && pts.length < maxCount; i++) {
    const x = minX + rng() * (maxX - minX);
    const z = minZ + rng() * (maxZ - minZ);
    let ok = true;
    for (const p of pts) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minDistSq) {
        ok = false;
        break;
      }
    }
    if (ok) pts.push({ x, z, scale: 0.8 + rng() * 0.55, rot: rng() * Math.PI * 2 });
  }
  return pts;
}

/**
 * Custom vertex-shader Wind-Sway material for instanced grass blades.
 * Uses uTime to animate gentle natural breeze ripples across Bhubaneswar parks & hills.
 */
export function createWindGrassMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(0x285e1e) },
      uTipColor: { value: new THREE.Color(0x6fb33b) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vTip;
      void main() {
        vec3 p = position;
        float tip = clamp(p.y / 0.65, 0.0, 1.0);
        vTip = tip;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        float sway = sin(uTime * 2.2 + wp.x * 0.25 + wp.z * 0.18) * 0.18 * tip * tip;
        wp.x += sway;
        wp.z += sway * 0.45;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      varying float vTip;
      void main() {
        vec3 col = mix(uBaseColor, uTipColor, vTip);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Builds a single crossed grass-tuft geometry for instanced wind grass.
 */
export function createGrassTuftGeometry() {
  const geo = new THREE.PlaneGeometry(0.45, 0.65, 1, 2);
  geo.translate(0, 0.325, 0);
  return geo;
}
