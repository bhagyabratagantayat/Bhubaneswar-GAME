import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/**
 * Animated Gerstner / ripple GLSL Water Shader with Fresnel sky reflection,
 * sun specular glint, normal ripple distortion, and shallow-to-deep Odisha lake coloring.
 */
export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.36, -0.75).normalize() },
      uSunColor: { value: new THREE.Color(0xffd2a6) },
      uSkyColor: { value: new THREE.Color(0xf4b183) },
      uDeepColor: { value: new THREE.Color(0x0c3c5c) },
      uShallowColor: { value: new THREE.Color(0x1f7a8c) },
      uOpacity: { value: 0.72 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.24 + uTime * 1.55) * 0.06;
        float w2 = cos(wp.z * 0.21 - uTime * 1.2) * 0.045;
        float w3 = sin((wp.x + wp.z) * 0.45 + uTime * 2.1) * 0.025;
        wp.y += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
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
      uniform float uOpacity;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec2 p = vWorldPos.xz;
        float rx = cos(p.x * 0.75 + uTime * 2.0) * 0.14 + sin(p.y * 1.05 - uTime * 1.45) * 0.09;
        float rz = sin(p.y * 0.82 + uTime * 1.75) * 0.14 + cos(p.x * 0.95 + uTime * 1.55) * 0.09;
        vec3 n = normalize(vec3(rx, 1.0, rz));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);

        // Specular sun sparkle
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 96.0);
        float sparkle = pow(max(dot(n, halfVec), 0.0), 280.0);

        vec3 waterBase = mix(uDeepColor, uShallowColor, clamp(0.38 + vWave * 2.8, 0.0, 1.0));
        vec3 col = mix(waterBase, uSkyColor, clamp(fresnel * 0.72, 0.0, 0.86));
        col += uSunColor * (spec * 1.2 + sparkle * 2.1);

        gl_FragColor = vec4(col, clamp(uOpacity + fresnel * 0.18, 0.35, 0.92));
      }
    `,
  });
}

function wrapReflectorThrottle(reflector, getThrottle) {
  const originalOnBeforeRender = reflector.onBeforeRender;
  let frameCounter = 0;
  reflector.onBeforeRender = function throttledRender(renderer, scene, camera, geometry, material, group) {
    const step = getThrottle();
    if (step <= 0) return;
    frameCounter++;
    if (frameCounter % step !== 0) return;
    try {
      originalOnBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
    } catch {
      // Safe fallback for software WebGL contexts
    }
  };
}

/**
 * Builds animated water polygon meshes from OSM water bodies, a scenic Baramunda Pond
 * with throttled planar THREE.Reflector reflection, and reflective muddy road puddles.
 */
export function buildWaterBodies(scene, waterPolygons = []) {
  const mat = createWaterMaterial();
  const group = new THREE.Group();
  const puddlesGroup = new THREE.Group();
  const reflectors = [];
  let reflectionThrottle = 2; // High default: every 2nd frame
  let reflectionEnabled = true;
  let rainActive = false;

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
    mesh.userData.surface = 'water';
    group.add(mesh);
  }

  // Scenic Baramunda Park Pond with planar Reflector beneath animated ripple surface
  let pondReflector = null;
  let pondRes = 512;
  const pondGeo = new THREE.CircleGeometry(14, 32);
  try {
    pondReflector = new Reflector(pondGeo.clone(), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x8ea4b8,
    });
    pondReflector.rotation.x = -Math.PI / 2;
    pondReflector.position.set(32, 0.045, 30);
    wrapReflectorThrottle(pondReflector, () => (reflectionEnabled ? reflectionThrottle : 0));
    group.add(pondReflector);
    reflectors.push(pondReflector);
  } catch {
    pondReflector = null;
  }

  const pondSurfaceGeo = pondGeo.clone();
  pondSurfaceGeo.rotateX(-Math.PI / 2);
  const pond = new THREE.Mesh(pondSurfaceGeo, mat);
  pond.position.set(32, 0.075, 30);
  pond.userData.surface = 'water';
  group.add(pond);

  // Subtle decorative stone pond rim so the lake blends smoothly into Baramunda Park
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8a7e6e, roughness: 0.9, metalness: 0.04 });
  const rimGeo = new THREE.TorusGeometry(14.1, 0.35, 6, 36);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.set(32, 0.08, 30);
  rim.receiveShadow = true;
  group.add(rim);

  // Wet muddy road puddles with feathered organic alpha edges (blend naturally into asphalt!)
  const puddleAlphaCanvas = document.createElement('canvas');
  puddleAlphaCanvas.width = 128;
  puddleAlphaCanvas.height = 128;
  const pactx = puddleAlphaCanvas.getContext('2d');
  const pg = pactx.createRadialGradient(64, 64, 12, 64, 64, 60);
  pg.addColorStop(0, 'rgba(255,255,255,0.95)');
  pg.addColorStop(0.55, 'rgba(255,255,255,0.65)');
  pg.addColorStop(1, 'rgba(255,255,255,0.0)');
  pactx.fillStyle = pg;
  pactx.fillRect(0, 0, 128, 128);
  const puddleAlphaTex = new THREE.CanvasTexture(puddleAlphaCanvas);

  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2228,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.85,
    envMapIntensity: 1.15,
    alphaMap: puddleAlphaTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const puddleSpecs = [
    { x: -24, z: 3.6, rx: 3.2, rz: 1.8, rot: 0.2 },
    { x: 14, z: -3.4, rx: 3.8, rz: 1.7, rot: -0.15 },
    { x: 46, z: 3.9, rx: 4.1, rz: 2.0, rot: 0.1 },
    { x: 72, z: -3.2, rx: 3.0, rz: 1.6, rot: 0.3 },
    { x: 2, z: 4.1, rx: 2.8, rz: 1.4, rot: -0.25 },
  ];
  for (const ps of puddleSpecs) {
    const pGeo = new THREE.CircleGeometry(1, 20);
    pGeo.rotateX(-Math.PI / 2);
    const pm = new THREE.Mesh(pGeo, puddleMat);
    pm.scale.set(ps.rx, 1, ps.rz);
    pm.position.set(ps.x, 0.048, ps.z);
    pm.rotation.y = ps.rot;
    pm.userData.surface = 'water';
    puddlesGroup.add(pm);
  }
  // Subtle hero planar puddle reflection (shown in Rain on Medium/High/Ultra)
  let puddleReflector = null;
  try {
    const heroPuddleGeo = new THREE.CircleGeometry(1.9, 24);
    puddleReflector = new Reflector(heroPuddleGeo, {
      clipBias: 0.002,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x3b4856,
    });
    puddleReflector.rotation.x = -Math.PI / 2;
    puddleReflector.scale.set(1.3, 0.55, 1);
    puddleReflector.position.set(14, 0.044, -3.4);
    puddleReflector.visible = false;
    wrapReflectorThrottle(puddleReflector, () => (reflectionEnabled && rainActive ? reflectionThrottle : 0));
    puddlesGroup.add(puddleReflector);
    reflectors.push(puddleReflector);
  } catch {
    puddleReflector = null;
  }

  group.add(puddlesGroup);
  scene.add(group);

  function setQuality(tier) {
    reflectionEnabled = Boolean(tier.planarReflection);
    reflectionThrottle = tier.reflectionThrottle || 0;
    puddlesGroup.visible = Boolean(tier.puddles) || rainActive;
    mat.uniforms.uOpacity.value = reflectionEnabled ? 0.54 : 0.84;
    const targetRes = tier.reflectionRes || 512;
    for (const r of reflectors) {
      r.visible = r === puddleReflector ? reflectionEnabled && rainActive : reflectionEnabled;
      if (reflectionEnabled && targetRes !== pondRes && r.getRenderTarget) {
        try {
          r.getRenderTarget().setSize(targetRes, targetRes);
        } catch {
          // ignore
        }
      }
    }
    pondRes = targetRes;
  }

  function setRain(active) {
    rainActive = Boolean(active);
    puddleMat.opacity = rainActive ? 0.62 : 0.34;
    puddleMat.envMapIntensity = rainActive ? 1.55 : 1.05;
    if (puddleReflector) puddleReflector.visible = reflectionEnabled && rainActive;
    if (rainActive) puddlesGroup.visible = true;
  }

  return {
    material: mat,
    reflectors,
    puddleMaterial: puddleMat,
    setQuality,
    setRain,
    update(timeSec) {
      mat.uniforms.uTime.value = timeSec;
    },
  };
}
