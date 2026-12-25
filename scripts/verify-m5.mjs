import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
mkdirSync('screenshots', { recursive: true });

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('wrangler dev did not start in time');
}

const wrangler = spawn('npx', ['wrangler', 'dev', '--port', '8787', '--local'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
});

try {
  await waitForServer();
  const browser = await chromium.launch({
    headless: true,
    channel: 'msedge',
  });
  const errors = [];

  // 1. 375px mobile Chor view
  const ctxMobile = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const p1 = await ctxMobile.newPage();
  p1.on('pageerror', (e) => errors.push(`p1 pageerror: ${e.message}`));
  p1.on('console', (m) => {
    if (m.type() === 'error') errors.push(`p1 console.error: ${m.text()}`);
  });

  // 2. 1280px desktop Police view
  const ctxDesk = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p2 = await ctxDesk.newPage();
  p2.on('pageerror', (e) => errors.push(`p2 pageerror: ${e.message}`));
  p2.on('console', (m) => {
    if (m.type() === 'error') errors.push(`p2 console.error: ${m.text()}`);
  });

  await p1.goto(BASE, { waitUntil: 'domcontentloaded' });
  await p2.goto(BASE, { waitUntil: 'domcontentloaded' });

  await p1.fill('#input-nickname', 'MobileHost');
  await p1.click('#btn-create-room');
  await p1.waitForSelector('#screen-lobby.active');
  const code = (await p1.locator('#lobby-room-code').textContent()).trim();

  await p2.fill('#input-nickname', 'DeskFriend');
  await p2.fill('#input-room-code', code);
  await p2.click('#btn-join-room');
  await p2.waitForSelector('#screen-lobby.active');

  await p1.waitForSelector('#btn-start-online:not(.hidden)');
  await p1.click('#btn-start-online');
  await p1.waitForSelector('#screen-game.active');
  await p2.waitForSelector('#screen-game.active');

  // Wait for 3D map & buildings to render
  await p1.waitForTimeout(3500);

  // Check 375px no horizontal overflow
  const overflow = await p1.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (overflow) throw new Error('Horizontal scroll detected at 375px');

  // Trigger Chor move and capture mid-animation screenshot on mobile (bring p1 to front)
  await p1.bringToFront();
  await p1.click('#btn-follow-piece');
  await p1.waitForTimeout(600);
  const firstMove = p1.locator('#move-controls .move-btn').first();
  if ((await firstMove.count()) > 0) {
    await firstMove.click();
    await p1.waitForTimeout(450);
  }
  await p1.screenshot({ path: 'screenshots/m5-mobile-375px.png' });

  // Bring p2 to front, center on Police piece, and drive a 1.5s active repaint loop to measure hardware GPU FPS
  await p2.bringToFront();
  await p2.click('#btn-follow-piece');
  await p2.waitForTimeout(700);
  await p2.evaluate(async () => {
    const start = performance.now();
    await new Promise((resolve) => {
      function tick() {
        const canvas = document.querySelector('#map canvas');
        if (canvas) {
          // Tiny back-and-forth pointer drag / wheel 0 to trigger continuous MapLibre repaints without zooming off-map
          canvas.dispatchEvent(new MouseEvent('mousemove', { clientX: 640, clientY: 400, bubbles: true }));
        }
        if (performance.now() - start < 1500) {
          requestAnimationFrame(tick);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  });

  // Trigger a Police move so p2 also captures an active character/vehicle on the 30-spot board
  const p2Moves = p2.locator('#move-controls .move-btn');
  const p2Count = await p2Moves.count();
  for (let i = 0; i < p2Count; i++) {
    const txt = await p2Moves.nth(i).textContent();
    if (!txt.startsWith('Select ')) {
      await p2Moves.nth(i).click();
      await p2.waitForTimeout(450);
      break;
    }
  }
  await p2.screenshot({ path: 'screenshots/m5-desktop-1280px.png' });

  // Test 2D/3D toggle and Low Quality toggle
  await p2.click('#btn-toggle-3d');
  await p2.waitForTimeout(500);
  await p2.click('#btn-toggle-3d');
  await p2.click('#btn-low-quality');
  await p2.click('#btn-low-quality');

  const fpsDesk = await p2.evaluate(() => window.__CHOR_DHARA_FPS__ || 0);
  console.log(`Measured desktop hardware-GPU FPS: ${fpsDesk}`);

  if (errors.length > 0) {
    throw new Error(`Console/page errors:\n${errors.join('\n')}`);
  }

  await ctxMobile.close();
  await ctxDesk.close();
  await browser.close();
  console.log('M5 3D city verification PASSED with 0 console/page errors.');
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
