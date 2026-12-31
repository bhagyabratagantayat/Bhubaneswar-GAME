import * as THREE from 'three';
import { createSoftGlowTexture } from './pbr-textures.js';
import { GRAPHICS_TUNING } from './quality-manager.js';

/**
 * Environmental Atmosphere Systems (Systems 8 & 9):
 * - Cheap additive God Rays / light shafts angled along sun direction
 * - Sunlit floating Dust Particles following the camera
 * - Animated circling Birds with real wing-flap motion
 * - Camera-following Rain streak volume (optional toggle)
 */
export function createEnvironmentEffects(scene) {
  const glowTex = createSoftGlowTexture();

  // =============================================
  // 1. CHEAP ADDITIVE GOD RAYS / LIGHT SHAFTS
  // =============================================
  const godRaysGroup = new THREE.Group();
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xffc985) },
      uIntensity: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        // Taper horizontally & fade vertically near ends
        float edge = sin(vUv.x * 3.14159265);
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.1, vUv.y);
        float alpha = pow(edge, 2.2) * vertical * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const rayPositions = [
    [-26, 12, -2],
    [3, 14, -8],
    [22, 13, 6],
    [48, 13, 4],
    [76, 12, -4],
  ];
  const rayMeshes = [];
  for (let i = 0; i < rayPositions.length; i++) {
    const [rx, ry, rz] = rayPositions[i];
    const geo = new THREE.PlaneGeometry(7.5 + (i % 2) * 2.5, 32);
    const shaft = new THREE.Mesh(geo, rayMat);
    shaft.position.set(rx, ry, rz);
    shaft.rotation.z = -0.58;
    shaft.rotation.y = 0.42;
    godRaysGroup.add(shaft);
    rayMeshes.push(shaft);
  }
  scene.add(godRaysGroup);

  // =============================================
  // 2. FLOATING SUNLIT DUST PARTICLES
  // =============================================
  const maxDust = GRAPHICS_TUNING.particles.dustUltra;
  const dustBaseOffsets = new Float32Array(maxDust * 3);
  const dustPositions = new Float32Array(maxDust * 3);
  const dustSeeds = new Float32Array(maxDust);
  for (let i = 0; i < maxDust; i++) {
    dustBaseOffsets[i * 3] = (Math.random() - 0.5) * 44;
    dustBaseOffsets[i * 3 + 1] = 0.6 + Math.random() * 10;
    dustBaseOffsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    dustSeeds[i] = Math.random() * Math.PI * 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffd7a3,
    size: 0.24,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  // =============================================
  // 3. CIRCLING FLOCK OF FLAPPING BIRDS
  // =============================================
  const birdsGroup = new THREE.Group();
  const birdBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const maxBirds = 14;
  const birds = [];
  for (let i = 0; i < maxBirds; i++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 5), birdBodyMat);
    body.rotation.x = Math.PI / 2;
    bird.add(body);

    const wingGeo = new THREE.BoxGeometry(0.55, 0.035, 0.22);
    const leftPivot = new THREE.Group();
    const leftWing = new THREE.Mesh(wingGeo, birdBodyMat);
    leftWing.position.x = -0.27;
    leftPivot.add(leftWing);

    const rightPivot = new THREE.Group();
    const rightWing = new THREE.Mesh(wingGeo, birdBodyMat);
    rightWing.position.x = 0.27;
    rightPivot.add(rightWing);

    bird.add(leftPivot, rightPivot);
    const s = 0.8 + (i % 4) * 0.16;
    bird.scale.setScalar(s);
    birdsGroup.add(bird);

    birds.push({
      mesh: bird,
      leftPivot,
      rightPivot,
      radius: 18 + (i * 7.3) % 34,
      height: 15 + (i * 3.1) % 16,
      speed: 0.22 + (i % 5) * 0.055,
      flapSpeed: 6.5 + (i % 4) * 1.4,
      phase: i * 1.17,
      cx: 18 + ((i % 3) - 1) * 26,
      cz: -4 + ((i % 2) * 2 - 1) * 18,
    });
  }
  scene.add(birdsGroup);

  // =============================================
  // 4. CAMERA-FOLLOWING RAIN STREAKS
  // =============================================
  const maxRain = GRAPHICS_TUNING.particles.rainUltra;
  const rainOffsets = new Float32Array(maxRain * 3);
  const rainPositions = new Float32Array(maxRain * 2 * 3);
  for (let i = 0; i < maxRain; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 48;
    rainOffsets[i * 3 + 1] = Math.random() * 24;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 48;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);

  let activeDustCount = 240;
  let activeRainCount = 1200;
  let activeBirdCount = 10;
  let godRaysAllowed = true;
  let isRain = false;
  let timePreset = 'sunset';

  function refreshVisibility() {
    godRaysGroup.visible = godRaysAllowed && !isRain && timePreset !== 'night';
    rayMat.uniforms.uIntensity.value = timePreset === 'sunset' ? 0.075 : 0.035;
    dustMat.opacity = timePreset === 'night' ? 0.18 : isRain ? 0.15 : 0.52;
    dustMat.color.setHex(timePreset === 'sunset' ? 0xffd29a : timePreset === 'day' ? 0xffffff : 0x8fb0e8);
    rainLines.visible = isRain;
    dustGeo.setDrawRange(0, activeDustCount);
    rainGeo.setDrawRange(0, activeRainCount * 2);
    for (let i = 0; i < birds.length; i++) {
      birds[i].mesh.visible = i < activeBirdCount && !isRain;
    }
  }

  return {
    setQuality(tier) {
      godRaysAllowed = Boolean(tier.godRays);
      activeDustCount = Math.min(maxDust, tier.dustCount || 120);
      activeRainCount = Math.min(maxRain, tier.rainCount || 600);
      activeBirdCount = Math.min(maxBirds, tier.birdCount || 6);
      refreshVisibility();
    },
    setAtmosphere(atm) {
      timePreset = atm.preset || 'sunset';
      rayMat.uniforms.uColor.value.copy(atm.sunColor);
      refreshVisibility();
    },
    setRain(active) {
      isRain = Boolean(active);
      refreshVisibility();
    },
    update(timeSec, dt, px, py, pz) {
      // Drift sunlit dust around player
      const dArr = dustGeo.attributes.position.array;
      for (let i = 0; i < activeDustCount; i++) {
        const s = dustSeeds[i];
        dArr[i * 3] = px + dustBaseOffsets[i * 3] + Math.sin(timeSec * 0.25 + s) * 2.2;
        dArr[i * 3 + 1] = py + ((dustBaseOffsets[i * 3 + 1] + timeSec * 0.18 + s) % 10);
        dArr[i * 3 + 2] = pz + dustBaseOffsets[i * 3 + 2] + Math.cos(timeSec * 0.21 + s) * 2.2;
      }
      dustGeo.attributes.position.needsUpdate = true;

      // Update god ray subtle pulse
      if (godRaysGroup.visible) {
        for (let i = 0; i < rayMeshes.length; i++) {
          rayMeshes[i].rotation.y = 0.42 + Math.sin(timeSec * 0.18 + i) * 0.08;
        }
      }

      // Animate circling birds with real wing flaps
      if (!isRain) {
        for (let i = 0; i < activeBirdCount; i++) {
          const b = birds[i];
          const ang = timeSec * b.speed + b.phase;
          const bx = b.cx + Math.cos(ang) * b.radius;
          const bz = b.cz + Math.sin(ang) * b.radius;
          const by = b.height + Math.sin(timeSec * 0.8 + b.phase) * 1.4;
          b.mesh.position.set(bx, by, bz);
          b.mesh.rotation.y = -ang;
          const flap = Math.sin(timeSec * b.flapSpeed + b.phase) * 0.62;
          b.leftPivot.rotation.z = flap;
          b.rightPivot.rotation.z = -flap;
        }
      }

      // Update camera-following rain volume
      if (isRain) {
        const rArr = rainGeo.attributes.position.array;
        const fallSpeed = 24.0 * dt;
        const windX = 2.6;
        for (let i = 0; i < activeRainCount; i++) {
          rainOffsets[i * 3 + 1] -= fallSpeed;
          if (rainOffsets[i * 3 + 1] < -1.0) {
            rainOffsets[i * 3 + 1] += 25.0;
          }
          const rx = px + rainOffsets[i * 3];
          const ry = py + rainOffsets[i * 3 + 1];
          const rz = pz + rainOffsets[i * 3 + 2];
          const base = i * 6;
          rArr[base] = rx;
          rArr[base + 1] = ry;
          rArr[base + 2] = rz;
          rArr[base + 3] = rx - windX * 0.04;
          rArr[base + 4] = ry - 0.95;
          rArr[base + 5] = rz - 0.06;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
