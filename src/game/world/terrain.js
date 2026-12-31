import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic terrain heightfield for Bhubaneswar corridor.
 * Flat (0.0m) across Baramunda Bus Terminal & service road so shops, temple, and ISBT sit cleanly.
 * Rises into Khandagiri / Udayagiri rocky hills and gentle rolling laterite mounds along the edges.
 */
export function getTerrainHeight(x, z) {
  // Distance outside the flat Baramunda Terminal & service corridor
  const dx = Math.max(0, Math.abs(x - 15) - 110);
  const dz = Math.max(0, Math.abs(z - 15) - 85);
  const flatBlend = smoothstep(0, 140, Math.hypot(dx, dz));
  if (flatBlend <= 0.0001) return 0;

  // Rolling Odisha laterite hills (gentle)
  const wave =
    Math.sin(x * 0.0065) * Math.cos(z * 0.0055) * 9.0 +
    Math.sin(x * 0.017 + z * 0.013) * 3.2;

  // Prominent Khandagiri / Udayagiri hill cluster in the south-west
  const kDist = Math.hypot(x - -1050, z - 1550);
  const khandagiriHill = Math.max(0, 1 - kDist / 680);
  const khandagiriH = khandagiriHill * khandagiriHill * 68;

  // Secondary scenic hill ridge west of Baramunda so sunset clouds frame the horizon
  const ridgeDist = Math.hypot(x - -480, z - -360);
  const ridge = Math.max(0, 1 - ridgeDist / 360);
  const ridgeH = ridge * ridge * 34;

  // Distant north-east ridge behind Patia
  const pDist = Math.hypot(x - 1650, z - -5600);
  const pHill = Math.max(0, 1 - pDist / 900);
  const pH = pHill * pHill * 42;

  return Math.max(0, (wave + 4.0) * 0.45 * flatBlend + khandagiriH + ridgeH + pH);
}

/**
 * Custom GLSL Splat-Mapping terrain material blending:
 * - Lush green grass (flat low ground)
 * - Odisha laterite soil / mud (mid elevation / trails)
 * - Slate rock cliffs (steep slopes vNormalY < 0.86 or high elevation)
 * - High pale hilltop / mineral cap
 * - Subtle wet rain darkening + specular sheen when rain is enabled
 */
export function createSplatTerrainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.55, 0.36, -0.75).normalize() },
      uSunColor: { value: new THREE.Color(0xffd2a6) },
      uFogColor: { value: new THREE.Color(0xe6be9e) },
      uFogDensity: { value: 0.00085 },
      uWetness: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWetness;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vFogDepth;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float h = vWorldPos.y;
        float slope = 1.0 - clamp(vNormalW.y, 0.0, 1.0);
        float n1 = noise(vWorldPos.xz * 0.045);
        float n2 = noise(vWorldPos.xz * 0.22);
        float n3 = noise(vWorldPos.xz * 0.95);

        vec3 grassCol = mix(vec3(0.18, 0.39, 0.14), vec3(0.32, 0.54, 0.20), n1 * 0.55 + n2 * 0.3 + n3 * 0.15);
        vec3 lateriteCol = mix(vec3(0.52, 0.30, 0.19), vec3(0.68, 0.45, 0.29), n2 * 0.65 + n3 * 0.35);
        vec3 rockCol = mix(vec3(0.31, 0.30, 0.28), vec3(0.52, 0.48, 0.43), n1 * 0.6 + n3 * 0.4);
        vec3 capCol = vec3(0.76, 0.74, 0.70);

        float soilMask = smoothstep(0.32, 0.72, n1) * 0.58 + smoothstep(0.08, 0.22, slope) * 0.4;
        vec3 base = mix(grassCol, lateriteCol, clamp(soilMask, 0.0, 0.85));

        float rockMask = smoothstep(0.18, 0.42, slope) + smoothstep(14.0, 28.0, h) * 0.85;
        base = mix(base, rockCol, clamp(rockMask, 0.0, 1.0));

        float capMask = smoothstep(42.0, 66.0, h);
        base = mix(base, capCol, capMask * 0.65);

        // Crevice / slope AO approximation
        float ao = mix(0.72, 1.0, clamp(vNormalW.y, 0.0, 1.0)) * (0.9 + n3 * 0.14);
        base *= ao;

        // Rain wetness darkening
        base *= mix(1.0, 0.72, uWetness);

        // Warm directional + hemisphere lighting + subtle wet specular
        vec3 n = normalize(vNormalW + vec3((n3 - 0.5) * 0.12, 0.0, (n2 - 0.5) * 0.12));
        vec3 lDir = normalize(uSunDir);
        float diff = max(dot(n, lDir), 0.0);
        float hemi = 0.45 + 0.55 * clamp(n.y, 0.0, 1.0);
        vec3 lit = base * (hemi * 0.62 + uSunColor * diff * 0.88);

        if (uWetness > 0.05) {
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          vec3 hVec = normalize(lDir + vDir);
          float spec = pow(max(dot(n, hVec), 0.0), 28.0);
          lit += uSunColor * spec * uWetness * 0.22;
        }

        // Exponential distance fog matching atmospheric sky
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        vec3 col = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Builds a single terrain chunk geometry centered at (cx, cz).
 */
export function buildTerrainChunkGeometry(cx, cz, size = 250, segments = 24) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + cx;
    const wz = pos.getZ(i) + cz;
    pos.setY(i, getTerrainHeight(wx, wz));
  }
  geo.computeVertexNormals();
  return geo;
}
