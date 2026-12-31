/**
 * Centralized Quality Tiers, Device Auto-Detection, and Tunable Graphics Constants.
 * All visual effect intensities live here for easy tweaking.
 */

export const GRAPHICS_STORAGE_KEY = 'gta_bbsr_gfx_settings_v1';

/**
 * Easy-to-tweak visual intensity constants for every rendering system.
 */
export const GRAPHICS_TUNING = Object.freeze({
  bloom: {
    threshold: 1.35,
    radius: 0.35,
    strengthDay: 0.18,
    strengthSunset: 0.24,
    strengthNight: 0.42,
  },
  fog: {
    densityDay: 0.00055,
    densitySunset: 0.00085,
    densityNight: 0.00115,
    densityRainBoost: 0.00055,
  },
  exposure: {
    day: 0.88,
    sunset: 0.96,
    night: 1.22,
  },
  ao: {
    highRadius: 0.35,
    highScale: 0.55,
    ultraRadius: 0.45,
    ultraScale: 0.85,
  },
  cameraFeel: {
    bobFreqWalk: 8.5,
    bobFreqSprint: 12.0,
    bobAmpWalk: 0.032,
    bobAmpSprint: 0.052,
    shakeAmpSprint: 0.014,
    baseFov: 65,
    fovKickSprint: 6.5,
    fovKickDrive: 8.0,
    yawLagFactor: 0.035,
    rollTiltAmp: 0.016,
  },
  particles: {
    dustLow: 60,
    dustMedium: 180,
    dustHigh: 320,
    dustUltra: 520,
    rainLow: 450,
    rainMedium: 1100,
    rainHigh: 1900,
    rainUltra: 2800,
  },
  water: {
    reflectResMedium: 512,
    reflectResHigh: 1024,
    reflectResUltra: 1024,
    throttleMedium: 4,
    throttleHigh: 2,
    throttleUltra: 2,
  },
});

export const QUALITY_TIERS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'LOW',
    pixelRatioCap: 1.0,
    shadows: true,
    shadowMapSize: 256,
    trees: true,
    lamps: true,
    planarReflection: false,
    reflectionRes: 0,
    reflectionThrottle: 0,
    bloom: false,
    ssao: false,
    godRays: false,
    colorGrade: true,
    filmGrain: 0.0,
    chromaticAberration: 0.0,
    dustCount: GRAPHICS_TUNING.particles.dustLow,
    rainCount: GRAPHICS_TUNING.particles.rainLow,
    birdCount: 4,
    puddles: false,
    anisotropy: 1,
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'MEDIUM',
    pixelRatioCap: 1.35,
    shadows: true,
    shadowMapSize: 512,
    trees: true,
    lamps: true,
    planarReflection: true,
    reflectionRes: GRAPHICS_TUNING.water.reflectResMedium,
    reflectionThrottle: GRAPHICS_TUNING.water.throttleMedium,
    bloom: true,
    ssao: false,
    godRays: true,
    colorGrade: true,
    filmGrain: 0.012,
    chromaticAberration: 0.0005,
    dustCount: GRAPHICS_TUNING.particles.dustMedium,
    rainCount: GRAPHICS_TUNING.particles.rainMedium,
    birdCount: 7,
    puddles: true,
    anisotropy: 2,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'HIGH',
    pixelRatioCap: 1.75,
    shadows: true,
    shadowMapSize: 1024,
    trees: true,
    lamps: true,
    planarReflection: true,
    reflectionRes: GRAPHICS_TUNING.water.reflectResHigh,
    reflectionThrottle: GRAPHICS_TUNING.water.throttleHigh,
    bloom: true,
    ssao: true,
    ssaoScale: GRAPHICS_TUNING.ao.highScale,
    ssaoRadius: GRAPHICS_TUNING.ao.highRadius,
    godRays: true,
    colorGrade: true,
    filmGrain: 0.018,
    chromaticAberration: 0.0009,
    dustCount: GRAPHICS_TUNING.particles.dustHigh,
    rainCount: GRAPHICS_TUNING.particles.rainHigh,
    birdCount: 10,
    puddles: true,
    anisotropy: 4,
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: 'ULTRA',
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    trees: true,
    lamps: true,
    planarReflection: true,
    reflectionRes: GRAPHICS_TUNING.water.reflectResUltra,
    reflectionThrottle: GRAPHICS_TUNING.water.throttleUltra,
    bloom: true,
    ssao: true,
    ssaoScale: GRAPHICS_TUNING.ao.ultraScale,
    ssaoRadius: GRAPHICS_TUNING.ao.ultraRadius,
    godRays: true,
    colorGrade: true,
    filmGrain: 0.022,
    chromaticAberration: 0.0012,
    dustCount: GRAPHICS_TUNING.particles.dustUltra,
    rainCount: GRAPHICS_TUNING.particles.rainUltra,
    birdCount: 14,
    puddles: true,
    anisotropy: 8,
  }),
});

/**
 * Auto-detects the safest high-quality tier for the current device.
 * mobile -> MEDIUM (low RAM -> LOW), desktop -> HIGH, gaming -> ULTRA.
 */
export function detectQualityTier() {
  try {
    const mem = Number(navigator.deviceMemory || 0);
    const cores = Number(navigator.hardwareConcurrency || 4);
    const isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
      (navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) < 900);

    if (mem > 0 && mem <= 3) return 'low';
    if (isMobile) return cores <= 4 && (mem === 0 || mem <= 4) ? 'low' : 'medium';

    // Desktop heuristic
    if (cores >= 12 && (mem === 0 || mem >= 16)) return 'ultra';
    if (cores >= 8 && mem >= 8) {
      // Probe GPU string lightly if available
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      if (/RTX|Radeon RX 6|Radeon RX 7|M2 Pro|M2 Max|M3|M4/i.test(gpu)) return 'ultra';
    }
    return 'high';
  } catch {
    return 'medium';
  }
}

export function loadGraphicsSettings() {
  const defaults = {
    photoreal: true,
    quality: detectQualityTier(),
    timeOfDay: 'sunset',
    rain: false,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(GRAPHICS_STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return defaults;
    const quality = QUALITY_TIERS[saved.quality] ? saved.quality : defaults.quality;
    const timeOfDay = ['day', 'sunset', 'night'].includes(saved.timeOfDay) ? saved.timeOfDay : 'sunset';
    return {
      photoreal: typeof saved.photoreal === 'boolean' ? saved.photoreal : true,
      quality,
      timeOfDay,
      rain: Boolean(saved.rain),
    };
  } catch {
    return defaults;
  }
}

export function saveGraphicsSettings(settings) {
  try {
    localStorage.setItem(GRAPHICS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function getQualityTier(id) {
  return QUALITY_TIERS[id] || QUALITY_TIERS.medium;
}
