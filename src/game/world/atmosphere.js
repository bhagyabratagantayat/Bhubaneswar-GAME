import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { GRAPHICS_TUNING } from '../graphics/quality-manager.js';

/**
 * Dynamic Atmospheric Scattering Sky (Rayleigh + Mie) + Volumetric FBM Cloud Deck Shader
 * + Night Starfield & Moon + PMREM Environment Map Generation.
 * Supports smooth 'day', 'sunset', and 'night' lighting presets.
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
      uOpacity: { value: 0.78 },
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
      uniform float uOpacity;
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

        float sunAlign = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        float lit = smoothstep(0.4, 0.75, fbm(uv + normalize(uSunDir.xz) * 0.18));
        vec3 col = mix(uCloudColor, uShadowColor, lit * 0.55);
        col += uSunTint * pow(sunAlign, 6.0) * 0.85;

        float horizonFade = smoothstep(0.03, 0.24, vDir.y);
        gl_FragColor = vec4(col, density * horizonFade * uOpacity);
      }
    `,
  });

  const cloudDome = new THREE.Mesh(new THREE.SphereGeometry(2800, 16, 10), cloudMat);
  scene.add(cloudDome);

  // Subtle night starfield dome (shown in 'night' preset)
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.12 + Math.random() * 0.88);
    const r = 2400;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 7.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    fog: false,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  scene.add(stars);

  // Glowing moon disc for night preset
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(42, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c9, fog: false })
  );
  moon.visible = false;
  scene.add(moon);

  // Keep reference to night sky fallback backdrop
  const nightBg = new THREE.Color(0x0a1124);
  const sunsetBg = new THREE.Color(0xe5b899);
  const dayBg = new THREE.Color(0xc4dcf2);

  const sunVec = new THREE.Vector3();
  const sunColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const hemiSky = new THREE.Color();
  const hemiGround = new THREE.Color();
  let envRT = null;
  let activePreset = preset;
  let rainActive = false;
  let current = null;

  function applyPreset(name = activePreset, isRain = rainActive) {
    activePreset = ['day', 'sunset', 'night'].includes(name) ? name : 'sunset';
    rainActive = Boolean(isRain);
    const u = sky.material.uniforms;

    let sunIntensity = 2.25;
    let hemiIntensity = 0.92;
    let baseFogDensity = GRAPHICS_TUNING.fog.densitySunset;
    let exposure = GRAPHICS_TUNING.exposure.sunset;
    let windowEmissive = 0.85;
    let lampEmissive = 1.4;
    let vehicleLightMult = 1.6;
    let bloomStrength = GRAPHICS_TUNING.bloom.strengthSunset;

    if (activePreset === 'sunset') {
      sky.visible = true;
      stars.visible = false;
      moon.visible = false;
      u['turbidity'].value = rainActive ? 10.0 : 6.5;
      u['rayleigh'].value = rainActive ? 1.8 : 2.2;
      u['mieCoefficient'].value = 0.0038;
      u['mieDirectionalG'].value = 0.84;
      const phi = THREE.MathUtils.degToRad(90 - 11); // Low golden-hour horizon
      const theta = THREE.MathUtils.degToRad(132);
      sunVec.setFromSphericalCoords(1, phi, theta).normalize();
      sunColor.setHex(rainActive ? 0xcfa07e : 0xffaa5c);
      fogColor.setHex(rainActive ? 0x7c7478 : 0xd99b72);
      hemiSky.setHex(rainActive ? 0x8d99aa : 0xf4b686);
      hemiGround.setHex(0x4b3832);
      cloudMat.uniforms.uCloudColor.value.setHex(rainActive ? 0x8d97a6 : 0xffd7b0);
      cloudMat.uniforms.uShadowColor.value.setHex(rainActive ? 0x454e5d : 0x6f577e);
      cloudMat.uniforms.uSunTint.value.setHex(rainActive ? 0x94a3b8 : 0xff7b29);
      cloudMat.uniforms.uOpacity.value = rainActive ? 0.9 : 0.75;
      scene.background = sunsetBg.clone();
      sunIntensity = rainActive ? 1.25 : 1.75;
      hemiIntensity = rainActive ? 0.75 : 0.82;
      baseFogDensity = GRAPHICS_TUNING.fog.densitySunset;
      exposure = GRAPHICS_TUNING.exposure.sunset;
      windowEmissive = 1.05;
      lampEmissive = 1.9;
      vehicleLightMult = 2.6;
      bloomStrength = GRAPHICS_TUNING.bloom.strengthSunset;
    } else if (activePreset === 'night') {
      sky.visible = false;
      stars.visible = true;
      moon.visible = true;
      const phi = THREE.MathUtils.degToRad(90 - 32);
      const theta = THREE.MathUtils.degToRad(135);
      sunVec.setFromSphericalCoords(1, phi, theta).normalize();
      moon.position.copy(sunVec).multiplyScalar(1800);
      sunColor.setHex(0xb4ccf5);
      fogColor.setHex(rainActive ? 0x111a33 : 0x17264a);
      hemiSky.setHex(0x4d70ad);
      hemiGround.setHex(0x28324a);
      cloudMat.uniforms.uCloudColor.value.setHex(0x32466e);
      cloudMat.uniforms.uShadowColor.value.setHex(0x131d36);
      cloudMat.uniforms.uSunTint.value.setHex(0x7aa0de);
      cloudMat.uniforms.uOpacity.value = rainActive ? 0.82 : 0.5;
      scene.background = new THREE.Color(rainActive ? 0x0f1830 : 0x152345);
      sunIntensity = rainActive ? 0.92 : 1.2;
      hemiIntensity = rainActive ? 0.9 : 1.02;
      baseFogDensity = GRAPHICS_TUNING.fog.densityNight;
      exposure = GRAPHICS_TUNING.exposure.night;
      windowEmissive = 1.75;
      lampEmissive = 2.6;
      vehicleLightMult = 2.5;
      bloomStrength = GRAPHICS_TUNING.bloom.strengthNight;
    } else {
      // Day
      sky.visible = true;
      stars.visible = false;
      moon.visible = false;
      u['turbidity'].value = rainActive ? 8.5 : 3.2;
      u['rayleigh'].value = rainActive ? 1.1 : 1.3;
      u['mieCoefficient'].value = 0.0028;
      u['mieDirectionalG'].value = 0.8;
      const phi = THREE.MathUtils.degToRad(90 - 46);
      const theta = THREE.MathUtils.degToRad(140);
      sunVec.setFromSphericalCoords(1, phi, theta).normalize();
      sunColor.setHex(rainActive ? 0xd2dce8 : 0xffecc9);
      fogColor.setHex(rainActive ? 0x8ea0b2 : 0xb2d1ed);
      hemiSky.setHex(rainActive ? 0x9cb1c4 : 0xb8daf7);
      hemiGround.setHex(0x5e5645);
      cloudMat.uniforms.uCloudColor.value.setHex(rainActive ? 0xb4bec9 : 0xf4f7fb);
      cloudMat.uniforms.uShadowColor.value.setHex(rainActive ? 0x5c6878 : 0x8899ae);
      cloudMat.uniforms.uSunTint.value.setHex(rainActive ? 0xd1dae3 : 0xffecc9);
      cloudMat.uniforms.uOpacity.value = rainActive ? 0.86 : 0.65;
      scene.background = dayBg.clone();
      sunIntensity = rainActive ? 1.25 : 1.75;
      hemiIntensity = rainActive ? 0.78 : 0.85;
      baseFogDensity = GRAPHICS_TUNING.fog.densityDay;
      exposure = GRAPHICS_TUNING.exposure.day;
      windowEmissive = 0.1;
      lampEmissive = 0.12;
      vehicleLightMult = 1.1;
      bloomStrength = GRAPHICS_TUNING.bloom.strengthDay;
    }

    if (rainActive) {
      baseFogDensity += GRAPHICS_TUNING.fog.densityRainBoost;
      scene.background.lerp(fogColor, 0.5);
    }

    u['sunPosition'].value.copy(sunVec);
    cloudMat.uniforms.uSunDir.value.copy(sunVec);
    scene.fog = new THREE.FogExp2(fogColor.getHex(), baseFogDensity);

    // Bake PMREM environment map from sky (or night backdrop) so PBR glass & metal reflect the sky
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      if (activePreset === 'night') {
        envScene.background = new THREE.Color(0x101c3a);
        const mGlow = new THREE.Mesh(
          new THREE.SphereGeometry(4, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xaec6f0 })
        );
        mGlow.position.copy(sunVec).multiplyScalar(20);
        envScene.add(mGlow);
      } else {
        const skyClone = new Sky();
        skyClone.scale.setScalar(200);
        skyClone.material.uniforms['turbidity'].value = u['turbidity'].value;
        skyClone.material.uniforms['rayleigh'].value = u['rayleigh'].value;
        skyClone.material.uniforms['mieCoefficient'].value = u['mieCoefficient'].value;
        skyClone.material.uniforms['mieDirectionalG'].value = u['mieDirectionalG'].value;
        skyClone.material.uniforms['sunPosition'].value.copy(sunVec);
        envScene.add(skyClone);
      }
      const nextRT = pmrem.fromScene(envScene, 0.04);
      if (envRT) envRT.dispose();
      envRT = nextRT;
      scene.environment = envRT.texture;
      pmrem.dispose();
    } catch {
      // Fallback for headless software WebGL
    }

    const result = {
      preset: activePreset,
      rain: rainActive,
      sunDir: sunVec.clone(),
      sunColor: sunColor.clone(),
      fogColor: fogColor.clone(),
      fogDensity: scene.fog.density,
      hemiSky: hemiSky.clone(),
      hemiGround: hemiGround.clone(),
      sunIntensity,
      hemiIntensity,
      exposure,
      windowEmissive,
      lampEmissive,
      vehicleLightMult,
      bloomStrength,
    };
    current = result;
    return result;
  }

  current = applyPreset(preset, false);

  return {
    get current() {
      return current;
    },
    applyPreset,
    update(timeSec, px, pz) {
      cloudMat.uniforms.uTime.value = timeSec;
      cloudDome.position.set(px, 0, pz);
      stars.position.set(px, 0, pz);
      if (moon.visible) {
        moon.position.set(px + sunVec.x * 1800, sunVec.y * 1800, pz + sunVec.z * 1800);
      }
    },
  };
}
