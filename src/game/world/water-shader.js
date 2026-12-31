import * as THREE from 'three';

/**
 * Animated Gerstner / ripple GLSL Water Shader with Fresnel sky reflection,
 * sun specular glint, and shallow-to-deep Odisha lake coloring.
 */
export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.36, -0.75).normalize() },
      uSunColor: { value: new THREE.Color(0xffd2a6) },
      uSkyColor: { value: new THREE.Color(0xf4b183) },
      uDeepColor: { value: new THREE.Color(0x0c3c5c) },
      uShallowColor: { value: new THREE.Color(0x1f7a8c) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.22 + uTime * 1.4) * 0.08;
        float w2 = cos(wp.z * 0.19 - uTime * 1.1) * 0.06;
        wp.y += w1 + w2;
        vWave = w1 + w2;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        // Animated ripple normal perturbation
        vec2 p = vWorldPos.xz;
        float rx = cos(p.x * 0.65 + uTime * 1.9) * 0.12 + sin(p.y * 0.9 - uTime * 1.3) * 0.08;
        float rz = sin(p.y * 0.72 + uTime * 1.6) * 0.12 + cos(p.x * 0.85 + uTime * 1.4) * 0.08;
        vec3 n = normalize(vec3(rx, 1.0, rz));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);

        // Specular sun glint
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 64.0);

        vec3 waterBase = mix(uDeepColor, uShallowColor, 0.35 + vWave * 2.5);
        vec3 col = mix(waterBase, uSkyColor, clamp(fresnel * 0.75, 0.0, 0.85));
        col += uSunColor * spec * 1.15;

        gl_FragColor = vec4(col, 0.86);
      }
    `,
  });
}

/**
 * Builds water polygon meshes from OSM water bodies + a scenic Baramunda Pond beside the park.
 */
export function buildWaterBodies(scene, waterPolygons = []) {
  const mat = createWaterMaterial();
  const group = new THREE.Group();

  // Add real OSM lakes/ponds from Patia -> Khandagiri corridor
  for (const w of waterPolygons) {
    if (!w.polygon || w.polygon.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(w.polygon[0].x, -w.polygon[0].z);
    for (let i = 1; i < w.polygon.length; i++) {
      shape.lineTo(w.polygon[i].x, -w.polygon[i].z);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 4);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.08;
    group.add(mesh);
  }

  // Scenic Baramunda Park Pond right beside the corridor (x = 42, z = 28) so ripples are immediately visible
  const pondGeo = new THREE.CircleGeometry(14, 28);
  pondGeo.rotateX(-Math.PI / 2);
  const pond = new THREE.Mesh(pondGeo, mat);
  pond.position.set(32, 0.06, 30);
  group.add(pond);

  scene.add(group);
  return {
    material: mat,
    update(timeSec) {
      mat.uniforms.uTime.value = timeSec;
    },
  };
}
