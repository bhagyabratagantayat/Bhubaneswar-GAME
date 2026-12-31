import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GRAPHICS_TUNING } from './quality-manager.js';

/**
 * Custom Warm Sunset / Day / Night Color Grading Pass:
 * Subtle contrast, saturation boost, vignette, low film grain, and micro chromatic aberration.
 */
const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(1.04, 0.99, 0.94) },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.018 },
    uChromaticAberration: { value: 0.0009 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec3 uTint;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromaticAberration;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 offset = (vUv - 0.5) * uChromaticAberration;
      vec3 col;
      if (uChromaticAberration > 0.00001) {
        col.r = texture2D(tDiffuse, vUv + offset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - offset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Color tint
      col *= uTint;

      // Subtle contrast around midpoint
      col = (col - 0.5) * uContrast + 0.5;

      // Saturation boost
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Soft vignette
      float d = distance(vUv, vec2(0.5));
      col *= smoothstep(0.95, 0.35, d * uVignette + (1.0 - uVignette) * 0.35);

      // Very subtle film grain
      if (uGrain > 0.0001) {
        col += (rand(vUv + fract(uTime)) - 0.5) * uGrain;
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

/**
 * Post-Processing Pipeline (Systems 5, 7, 11):
 * Order: RenderPass -> GTAOPass (High/Ultra) -> UnrealBloomPass -> ColorGrade -> OutputPass.
 * Gracefully falls back to standard renderer.render() if WebGL lacks support.
 */
export function createPostProcessingPipeline(renderer, scene, camera, width, height) {
  let composer = null;
  let gtaoPass = null;
  let bloomPass = null;
  let colorGradePass = null;
  let outputPass = null;
  let enabled = true;
  let available = false;
  let timeSec = 0;

  try {
    composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    try {
      gtaoPass = new GTAOPass(scene, camera, Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2)));
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.enabled = false;
      if (gtaoPass.updateGtaoMaterial) {
        gtaoPass.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.0, scale: 0.55, samples: 8 });
      }
      composer.addPass(gtaoPass);
    } catch {
      gtaoPass = null;
    }

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      GRAPHICS_TUNING.bloom.strengthSunset,
      GRAPHICS_TUNING.bloom.radius,
      GRAPHICS_TUNING.bloom.threshold
    );
    composer.addPass(bloomPass);

    colorGradePass = new ShaderPass(ColorGradeShader);
    composer.addPass(colorGradePass);

    outputPass = new OutputPass();
    composer.addPass(outputPass);
    available = true;
  } catch {
    available = false;
    composer = null;
  }

  function setSize(w, h) {
    if (!composer) return;
    const sw = Math.max(1, w);
    const sh = Math.max(1, h);
    composer.setSize(sw, sh);
    if (bloomPass) bloomPass.resolution.set(sw, sh);
    if (gtaoPass) gtaoPass.setSize(Math.max(1, Math.floor(sw / 2)), Math.max(1, Math.floor(sh / 2)));
  }

  function setQuality(tier) {
    if (!available) return;
    if (gtaoPass) {
      gtaoPass.enabled = Boolean(tier.ssao) && enabled;
      if (tier.ssao && gtaoPass.updateGtaoMaterial) {
        gtaoPass.updateGtaoMaterial({
          radius: tier.ssaoRadius || 0.35,
          distanceExponent: 1.5,
          thickness: 1.0,
          scale: tier.ssaoScale || 0.55,
          samples: tier.id === 'ultra' ? 12 : 8,
        });
      }
    }
    if (bloomPass) {
      bloomPass.enabled = Boolean(tier.bloom) && enabled;
    }
    if (colorGradePass) {
      colorGradePass.enabled = Boolean(tier.colorGrade) && enabled;
      colorGradePass.uniforms.uGrain.value = tier.filmGrain || 0;
      colorGradePass.uniforms.uChromaticAberration.value = tier.chromaticAberration || 0;
    }
  }

  function setAtmosphere(atm) {
    if (!available) return;
    if (bloomPass) {
      bloomPass.strength = atm.bloomStrength ?? GRAPHICS_TUNING.bloom.strengthSunset;
    }
    if (colorGradePass) {
      if (atm.preset === 'sunset') {
        colorGradePass.uniforms.uTint.value.setRGB(1.04, 0.96, 0.88);
        colorGradePass.uniforms.uContrast.value = 1.06;
        colorGradePass.uniforms.uSaturation.value = 1.15;
        colorGradePass.uniforms.uVignette.value = 0.25;
      } else if (atm.preset === 'night') {
        colorGradePass.uniforms.uTint.value.setRGB(0.95, 1.0, 1.1);
        colorGradePass.uniforms.uContrast.value = 1.04;
        colorGradePass.uniforms.uSaturation.value = 1.06;
        colorGradePass.uniforms.uVignette.value = 0.28;
      } else {
        colorGradePass.uniforms.uTint.value.setRGB(1.0, 1.01, 1.02);
        colorGradePass.uniforms.uContrast.value = 1.05;
        colorGradePass.uniforms.uSaturation.value = 1.08;
        colorGradePass.uniforms.uVignette.value = 0.18;
      }
    }
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
  }

  function render(dt) {
    timeSec += dt;
    if (available && enabled && composer) {
      if (colorGradePass) colorGradePass.uniforms.uTime.value = timeSec;
      try {
        composer.render();
        return;
      } catch {
        // Fallback silently on broken software GL framebuffers
        available = false;
      }
    }
    renderer.render(scene, camera);
  }

  return {
    setSize,
    setQuality,
    setAtmosphere,
    setEnabled,
    render,
    get available() {
      return available;
    },
  };
}
