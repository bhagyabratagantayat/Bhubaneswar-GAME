import * as THREE from 'three';

/**
 * Procedural PBR Texture Suite (System 2):
 * Generates albedo + Sobel normal map + roughness map + contact AO map
 * strictly with offscreen Canvas (zero external CDN URLs, deterministic seeds).
 */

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

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

/**
 * Computes a tangent-space normal map canvas from a height/albedo canvas
 * using a 3x3 Sobel edge-detection kernel.
 */
export function heightToNormalCanvas(srcCanvas, strength = 2.2) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const { canvas: dst, ctx: dstCtx } = makeCanvas(w, h);
  const out = dstCtx.createImageData(w, h);
  const od = out.data;

  const lum = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    const i = (wy * w + wx) * 4;
    return (srcData[i] * 0.299 + srcData[i + 1] * 0.587 + srcData[i + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = lum(x - 1, y - 1);
      const t = lum(x, y - 1);
      const tr = lum(x + 1, y - 1);
      const l = lum(x - 1, y);
      const r = lum(x + 1, y);
      const bl = lum(x - 1, y + 1);
      const b = lum(x, y + 1);
      const br = lum(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      od[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  dstCtx.putImageData(out, 0, 0);
  return dst;
}

/**
 * Generates an ambient occlusion canvas that darkens edges/crevices/contact seams.
 */
function createAOCanvas(w, h, baseLevel = 240, bottomDarken = 0.28, edgeDarken = 0.14) {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = `rgb(${baseLevel},${baseLevel},${baseLevel})`;
  ctx.fillRect(0, 0, w, h);

  // Bottom contact AO gradient (building bases / walls)
  if (bottomDarken > 0) {
    const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${bottomDarken})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
  }
  // Subtle edge/corner vignette AO
  if (edgeDarken > 0) {
    const gx = ctx.createLinearGradient(0, 0, w, 0);
    gx.addColorStop(0, `rgba(0,0,0,${edgeDarken})`);
    gx.addColorStop(0.14, 'rgba(0,0,0,0)');
    gx.addColorStop(0.86, 'rgba(0,0,0,0)');
    gx.addColorStop(1, `rgba(0,0,0,${edgeDarken})`);
    ctx.fillStyle = gx;
    ctx.fillRect(0, 0, w, h);
  }
  return canvas;
}

function configureTexture(canvas, isColor, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Copies uv -> uv2 so Three.js aoMap binds correctly on any geometry.
 */
export function ensureUv2(geometry) {
  if (geometry && geometry.attributes?.uv && !geometry.attributes.uv2) {
    geometry.setAttribute('uv2', geometry.attributes.uv.clone());
  }
  return geometry;
}

const pbrCache = new Map();

function buildRawCanvasSet(kind) {
  const size = 256;
  const rng = mulberry32(kind.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const { canvas: albedo, ctx } = makeCanvas(size, size);
  const { canvas: height, ctx: hctx } = makeCanvas(size, size);
  const { canvas: rough, ctx: rctx } = makeCanvas(size, size);
  let aoCanvas = createAOCanvas(size, size, 244, 0.16, 0.08);

  if (kind === 'asphalt') {
    ctx.fillStyle = '#3f444c';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#7f7f7f';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#cfcfcf'; // ~0.81 matte asphalt
    rctx.fillRect(0, 0, size, size);

    // Subtle aggregate grain + worn tire ruts
    for (let i = 0; i < 4200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = 46 + Math.floor(rng() * 38);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
      const hv = 90 + Math.floor(rng() * 80);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 2, 2);
    }
    // Tire ruts (slightly darker + smoother)
    for (const rx of [62, 194]) {
      const g = ctx.createLinearGradient(rx - 22, 0, rx + 22, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(18,20,24,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx - 22, 0, 44, size);

      const rg = rctx.createLinearGradient(rx - 22, 0, rx + 22, 0);
      rg.addColorStop(0, 'rgba(140,140,140,0)');
      rg.addColorStop(0.5, 'rgba(140,140,140,0.45)');
      rg.addColorStop(1, 'rgba(140,140,140,0)');
      rctx.fillStyle = rg;
      rctx.fillRect(rx - 22, 0, 44, size);
    }
    // Faint wet mud patches near road shoulders
    for (let i = 0; i < 4; i++) {
      const mx = rng() > 0.5 ? rng() * 32 : size - rng() * 32;
      const my = rng() * size;
      ctx.fillStyle = 'rgba(110, 74, 48, 0.22)';
      ctx.beginPath();
      ctx.ellipse(mx, my, 18 + rng() * 14, 24 + rng() * 20, 0, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = 'rgba(70, 70, 70, 0.35)';
      rctx.beginPath();
      rctx.ellipse(mx, my, 14, 18, 0, 0, Math.PI * 2);
      rctx.fill();
    }
    aoCanvas = createAOCanvas(size, size, 248, 0.0, 0.2);
  } else if (kind === 'grass') {
    ctx.fillStyle = '#3f6e33';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#707070';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#e2e2e2';
    rctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 3600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const g = 88 + Math.floor(rng() * 58);
      const r = 42 + Math.floor(rng() * 34);
      const b = 30 + Math.floor(rng() * 24);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, 2, 4);
      const hv = 95 + Math.floor(rng() * 90);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 2, 3);
    }
  } else if (kind === 'mud' || kind === 'dirt') {
    const isMud = kind === 'mud';
    ctx.fillStyle = isMud ? '#6e472f' : '#a4704f';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = isMud ? '#9a9a9a' : '#dedede';
    rctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 3400; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const d = (rng() - 0.5) * 45;
      ctx.fillStyle = `rgb(${Math.round((isMud ? 108 : 162) + d)},${Math.round((isMud ? 68 : 112) + d * 0.7)},${Math.round((isMud ? 46 : 78) + d * 0.5)})`;
      ctx.fillRect(x, y, 3, 3);
      const hv = 95 + Math.floor(rng() * 85);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 3, 3);
    }
  } else if (kind === 'bark') {
    ctx.fillStyle = '#5a4332';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#606060';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#ebebeb';
    rctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 6) {
      const dark = rng() > 0.45;
      ctx.fillStyle = dark ? '#3e2d22' : '#735742';
      ctx.fillRect(x, 0, 3 + Math.floor(rng() * 3), size);
      hctx.fillStyle = dark ? '#383838' : '#b8b8b8';
      hctx.fillRect(x, 0, 3 + Math.floor(rng() * 3), size);
      for (let y = 0; y < size; y += 28) {
        if (rng() > 0.6) {
          ctx.fillStyle = '#2d2018';
          ctx.fillRect(x, y, 4, 8);
          hctx.fillStyle = '#1a1a1a';
          hctx.fillRect(x, y, 4, 8);
        }
      }
    }
  } else if (kind === 'stone' || kind === 'concrete') {
    const isStone = kind === 'stone';
    ctx.fillStyle = isStone ? '#cfc4b2' : '#b8b2a8';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = isStone ? '#d9d9d9' : '#d2d2d2';
    rctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2800; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = (rng() - 0.5) * 32;
      ctx.fillStyle = `rgba(${180 + v},${172 + v},${160 + v},0.35)`;
      ctx.fillRect(x, y, 3, 3);
      const hv = 110 + Math.floor(rng() * 65);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(x, y, 3, 3);
    }
    if (isStone) {
      ctx.strokeStyle = 'rgba(60,50,40,0.28)';
      hctx.strokeStyle = '#303030';
      ctx.lineWidth = 2;
      hctx.lineWidth = 3;
      for (let y = 0; y < size; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
        hctx.beginPath();
        hctx.moveTo(0, y);
        hctx.lineTo(size, y);
        hctx.stroke();
      }
    } else {
      // Concrete form seams
      ctx.strokeStyle = 'rgba(70,70,70,0.18)';
      hctx.strokeStyle = '#505050';
      for (let p = 0; p < size; p += 64) {
        ctx.strokeRect(p, 0, 64, size);
        hctx.strokeRect(p, 0, 64, size);
      }
    }
    aoCanvas = createAOCanvas(size, size, 240, 0.34, 0.14);
  } else if (kind === 'brick') {
    ctx.fillStyle = '#9c523b';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#e0e0e0';
    rctx.fillRect(0, 0, size, size);
    const bh = 24;
    const bw = 56;
    for (let row = 0; row < size / bh + 1; row++) {
      const y = row * bh;
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < size + bw; x += bw) {
        const shade = (rng() - 0.5) * 34;
        ctx.fillStyle = `rgb(${Math.round(158 + shade)},${Math.round(80 + shade * 0.6)},${Math.round(58 + shade * 0.5)})`;
        ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
        hctx.fillStyle = '#d4d4d4';
        hctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
        // Mortar recessed
        ctx.strokeStyle = '#b9afa2';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + off, y, bw, bh);
        hctx.strokeStyle = '#2c2c2c';
        hctx.lineWidth = 3;
        hctx.strokeRect(x + off, y, bw, bh);
      }
    }
    aoCanvas = createAOCanvas(size, size, 238, 0.34, 0.16);
  } else if (kind === 'footpath') {
    ctx.fillStyle = '#bf8267';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#b8b8b8';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#dadada';
    rctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 32) {
      for (let x = 0; x < size; x += 32) {
        const alt = (x + y) % 64 === 0;
        ctx.fillStyle = alt ? '#b37256' : '#c98b70';
        ctx.fillRect(x + 2, y + 2, 28, 28);
        hctx.fillStyle = alt ? '#c2c2c2' : '#d2d2d2';
        hctx.fillRect(x + 2, y + 2, 28, 28);
        ctx.strokeStyle = '#6c493b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 32, 32);
        hctx.strokeStyle = '#383838';
        hctx.lineWidth = 2;
        hctx.strokeRect(x, y, 32, 32);
      }
    }
    aoCanvas = createAOCanvas(size, size, 240, 0.24, 0.12);
  } else if (kind === 'metal') {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#5c5c5c'; // ~0.36 metallic sheen
    rctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const s = Math.floor((rng() - 0.5) * 18);
      ctx.fillStyle = `rgb(${100 + s},${116 + s},${139 + s})`;
      ctx.fillRect(0, y, size, 2);
      const hv = 120 + s;
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(0, y, size, 2);
    }
  } else {
    // buildingFacade with subtle lit + unlit windows + warm plaster
    ctx.fillStyle = '#dfd3c1';
    ctx.fillRect(0, 0, size, size);
    hctx.fillStyle = '#b4b4b4';
    hctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d8d8d8';
    rctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1200; i++) {
      const v = Math.floor((rng() - 0.5) * 20);
      ctx.fillStyle = `rgba(${200 + v},${190 + v},${176 + v},0.28)`;
      ctx.fillRect(rng() * size, rng() * size, 4, 4);
    }
    aoCanvas = createAOCanvas(size, size, 242, 0.38, 0.18);
  }

  return { albedo, normal: heightToNormalCanvas(height, kind === 'bark' ? 3.2 : 2.0), rough, ao: aoCanvas };
}

/**
 * Returns a cached PBR texture map set { map, normalMap, roughnessMap, aoMap }.
 */
export function getPBRTextureSet(kind, repeatX = 1, repeatY = 1) {
  const key = `${kind}:${repeatX}:${repeatY}`;
  if (pbrCache.has(key)) return pbrCache.get(key);
  const raw = buildRawCanvasSet(kind);
  const set = {
    map: configureTexture(raw.albedo, true, repeatX, repeatY),
    normalMap: configureTexture(raw.normal, false, repeatX, repeatY),
    roughnessMap: configureTexture(raw.rough, false, repeatX, repeatY),
    aoMap: configureTexture(raw.ao, false, repeatX, repeatY),
  };
  pbrCache.set(key, set);
  return set;
}

let cachedWindowSet = null;

/**
 * Returns building facade window texture set including an emissiveMap for lit windows
 * so buildings glow softly at sunset and strongly at night.
 */
export function getBuildingWindowSet(seed = 42) {
  if (cachedWindowSet) return cachedWindowSet;
  const rng = mulberry32(seed);
  const size = 256;
  const { canvas: albedo, ctx } = makeCanvas(size, size);
  const { canvas: emissive, ctx: ectx } = makeCanvas(size, size);
  const { canvas: rough, ctx: rctx } = makeCanvas(size, size);
  const { canvas: height, ctx: hctx } = makeCanvas(size, size);
  const aoCanvas = createAOCanvas(size, size, 240, 0.42, 0.18);

  // Neutral plaster wall (tinted by material.color so each building keeps its palette!)
  ctx.fillStyle = '#ece6dc';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#d0d0d0';
  hctx.fillRect(0, 0, size, size);

  // Subtle floor ledge lines
  for (let row = 0; row < 4; row++) {
    const yFloor = row * 64;
    ctx.fillStyle = 'rgba(80,72,62,0.18)';
    ctx.fillRect(0, yFloor, size, 5);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, yFloor, size, 5);

    for (let col = 0; col < 4; col++) {
      const wx = col * 64 + 14;
      const wy = yFloor + 16;
      const ww = 36;
      const wh = 34;
      const isLit = rng() < 0.38;

      // Recessed window frame
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      hctx.fillStyle = '#323232';
      hctx.fillRect(wx, wy, ww, wh);
      // Window glass (smooth / glossy)
      rctx.fillStyle = '#242424';
      rctx.fillRect(wx, wy, ww, wh);

      if (isLit) {
        ctx.fillStyle = '#f8d28c';
        ctx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = rng() > 0.35 ? '#ffb75e' : '#ffe3a8';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      } else {
        ctx.fillStyle = '#203247';
        ctx.fillRect(wx, wy, ww, wh);
      }
      // Mullion crossbars
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
      ectx.fillStyle = '#000000';
      ectx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      ectx.fillRect(wx, wy + wh / 2 - 1, ww, 2);
    }
  }

  cachedWindowSet = {
    map: configureTexture(albedo, true, 1, 1),
    emissiveMap: configureTexture(emissive, true, 1, 1),
    roughnessMap: configureTexture(rough, false, 1, 1),
    normalMap: configureTexture(heightToNormalCanvas(height, 2.0), false, 1, 1),
    aoMap: configureTexture(aoCanvas, false, 1, 1),
  };
  return cachedWindowSet;
}

/**
 * Generates a soft radial glow sprite texture for sunlit dust particles & light flares.
 */
export function createSoftGlowTexture() {
  const { canvas, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 244, 214, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 214, 150, 0.55)');
  g.addColorStop(1, 'rgba(255, 190, 120, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
