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
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 61, 125);
  ctx.strokeRect(65.5, 1.5, 61, 125);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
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
