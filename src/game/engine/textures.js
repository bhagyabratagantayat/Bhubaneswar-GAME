import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

export function createAsphaltTexture(repeatX = 24, repeatY = 2) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#474c54';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 60 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createSidewalkTexture(repeatX = 48, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = '#c4866b';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      ctx.fillStyle = (x + y) % 64 === 0 ? '#b9785c' : '#cb8f74';
      ctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckeredCurbTexture(repeatX = 65) {
  const { canvas, ctx } = makeCanvas(128, 32);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = '#111827';
  ctx.fillRect(64, 0, 64, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  return tex;
}

export function createTripathyShopTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, 512, 256);
  // Top signboard
  ctx.fillStyle = '#111827';
  ctx.fillRect(10, 12, 492, 66);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 12, 492, 66);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText("TRIPATHY'S TRAVELS", 256, 56);
  // Glass storefront
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 94, 440, 152);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('TOURING & BUS BOOKING', 256, 175);
  return new THREE.CanvasTexture(canvas);
}

export function createAsianBusBannersTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  const banners = [
    { label: 'asian PRO', bg: '#1e3a8a', fg: '#fbbf24' },
    { label: 'asian GRAND', bg: '#0f172a', fg: '#f8fafc' },
    { label: 'asian MAXX', bg: '#991b1b', fg: '#fef08a' },
    { label: 'asian SMILE', bg: '#1e40af', fg: '#ffffff' },
    { label: 'asian NEO', bg: '#166534', fg: '#bbf7d0' },
    { label: 'asian BIG DADDY', bg: '#1d4ed8', fg: '#fde047' },
  ];
  banners.forEach((b, i) => {
    const y = 8 + i * 50;
    ctx.fillStyle = b.bg;
    ctx.fillRect(14, y, 484, 44);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, y, 484, 44);
    ctx.fillStyle = b.fg;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, 256, y + 31);
  });

  // Ground floor blue asianbus.in shopfront
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(14, 316, 484, 186);
  ctx.fillStyle = '#075985';
  ctx.fillRect(36, 375, 440, 127);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('asianbus.in', 256, 358);
  return new THREE.CanvasTexture(canvas);
}

export function createMahadevShopTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 256);
  // Black signboard
  ctx.fillStyle = '#111827';
  ctx.fillRect(16, 16, 480, 74);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAHADEV BUS DAILY SERVICE', 256, 52);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('TICKET COUNTER • BHUBANESWAR', 256, 78);
  // Corrugated yellow shutter lines
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 3;
  for (let y = 112; y < 250; y += 14) {
    ctx.beginPath();
    ctx.moveTo(42, y);
    ctx.lineTo(470, y);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

export function createIsbtFasciaTexture() {
  const { canvas, ctx } = makeCanvas(1024, 192);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 148, 1024, 44);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px "Noto Sans Oriya", "Nirmala UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ବାବା ସାହେବ ଭୀମରାଓ ଆମ୍ବେଦକର ବସ୍ ଟର୍ମିନାଲ', 512, 76);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('BARAMUNDA ISBT • BHUBANESWAR', 512, 130);
  return new THREE.CanvasTexture(canvas);
}

export function createLateriteDirtTexture(repeatX = 36, repeatY = 24) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#a87454';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const shade = Math.random();
    ctx.fillStyle =
      shade < 0.35
        ? 'rgba(122, 74, 46, 0.35)'
        : shade < 0.7
          ? 'rgba(196, 148, 112, 0.3)'
          : 'rgba(84, 52, 34, 0.25)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeafClusterTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const greens = ['#1f5f24', '#2d7a32', '#3a913f', '#4ca64e', '#1a4d1e'];
  for (let i = 0; i < 110; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 92;
    const cx = 128 + Math.cos(angle) * rad;
    const cy = 128 + Math.sin(angle) * rad;
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18 + Math.random() * 14, 10 + Math.random() * 8, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarkTexture() {
  const { canvas, ctx } = makeCanvas(128, 256);
  ctx.fillStyle = '#5c4636';
  ctx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? '#433226' : '#6e5442';
    ctx.fillRect(x, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLicensePlateTexture(plate = 'OD 02 CZ 2366') {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(6, 6, 22, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IND', 17, 46);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(plate, 140, 42);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAmaBusSideTexture() {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillRect(0, 128, 512, 32);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(256, 80, 32, 0, Math.PI * 2);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AMA BUS', 256, 86);
  ctx.fillStyle = '#166534';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('ELECTRIC BUS • ZERO EMISSION', 256, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
