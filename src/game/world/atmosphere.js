import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * Dynamic Atmospheric Scattering Sky (Rayleigh + Mie) + Volumetric FBM Cloud Deck Shader.
 * Supports smooth daylight / golden-hour sunset lighting.
 */
export function createAtmosphere(scene, renderer, preset = 'sunset') {
  const sky = new Sky();
  sky.scale.setScalar(5500);
  scene.add(sky);

  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.25, -0.75).normalize() },
      uCloudColor: { value: new THREE.Color(0xfff4e6) },
      uShadowColor: { value: new THREE.Color(0x8e7291) },
      uSunTint: { value: new THREE.Color(0xff9f5a) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uCloudColor;
      uniform vec3 uShadowColor;
      uniform vec3 uSunTint;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (vDir.y <= 0.03) discard;
        vec2 uv = (vDir.xz / (vDir.y + 0.18)) * 1.45 + vec2(uTime * 0.014, uTime * 0.008);
        float d = fbm(uv);
        float density = smoothstep(0.46, 0.78, d);
        if (density < 0.01) discard;

        // Volumetric sun-facing silver lining & soft shadow underbelly
        float sunAlign = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        float lit = smoothstep(0.4, 0.75, fbm(uv + normalize(uSunDir.xz) * 0.18));
        vec3 col = mix(uCloudColor, uShadowColor, lit * 0.55);
        col += uSunTint * pow(sunAlign, 6.0) * 0.85;

        float horizonFade = smoothstep(0.03, 0.24, vDir.y);
        gl_FragColor = vec4(col, density * horizonFade * 0.78);
      }
    `,
  });

  const cloudDome = new THREE.Mesh(new THREE.SphereGeometry(2800, 16, 10), cloudMat);
  scene.add(cloudDome);

  const sunVec = new THREE.Vector3();
  const sunColor = new THREE.Color();
  const fogColor = new THREE.Color();

  function applyPreset(name) {
    const u = sky.material.uniforms;
    const isSunset = name === 'sunset';
    if (isSunset) {
      u['turbidity'].value = 8.0;
      u['rayleigh'].value = 2.6;
      u['mieCoefficient'].value = 0.006;
      u['mieDirectionalG'].value = 0.86;
      const phi = THREE.MathUtils.degToRad(90 - 16); // Golden-hour sunset
      const theta = THREE.MathUtils.degToRad(135);
      sunVec.setFromSphericalCoords(1, phi, theta).normalize();
      sunColor.setHex(0xffc994);
      fogColor.setHex(0xe5b899);
      cloudMat.uniforms.uCloudColor.value.setHex(0xffe7cf);
      cloudMat.uniforms.uShadowColor.value.setHex(0x886f93);
      cloudMat.uniforms.uSunTint.value.setHex(0xff8c42);
    } else {
      u['turbidity'].value = 4.2;
      u['rayleigh'].value = 1.4;
      u['mieCoefficient'].value = 0.004;
      u['mieDirectionalG'].value = 0.82;
      const phi = THREE.MathUtils.degToRad(90 - 46);
      const theta = THREE.MathUtils.degToRad(140);
      sunVec.setFromSphericalCoords(1, phi, theta).normalize();
      sunColor.setHex(0xfff1d6);
      fogColor.setHex(0xc4dcf2);
      cloudMat.uniforms.uCloudColor.value.setHex(0xffffff);
      cloudMat.uniforms.uShadowColor.value.setHex(0x94a3b8);
      cloudMat.uniforms.uSunTint.value.setHex(0xfff4d6);
    }
    u['sunPosition'].value.copy(sunVec);
    cloudMat.uniforms.uSunDir.value.copy(sunVec);
    scene.fog = new THREE.FogExp2(fogColor.getHex(), isSunset ? 0.00095 : 0.00075);

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(sky, 0.04).texture;
      pmrem.dispose();
    } catch {
      // Fallback for headless software WebGL
    }
    return { sunDir: sunVec, sunColor, fogColor, fogDensity: scene.fog.density };
  }

  const current = applyPreset(preset);

  return {
    current,
    applyPreset,
    update(timeSec, px, pz) {
      cloudMat.uniforms.uTime.value = timeSec;
      cloudDome.position.set(px, 0, pz);
    },
  };
}
