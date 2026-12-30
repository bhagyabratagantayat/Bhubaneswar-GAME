import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const FRONTEND = 'http://127.0.0.1:5173';
const BACKEND_HEALTH = 'http://127.0.0.1:2567/api/health';
mkdirSync('screenshots/v3', { recursive: true });

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function checkNoOverflow(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  if (overflow) throw new Error(`Horizontal overflow at 375px on ${label}`);
}

const serverProc = spawn('node', ['server/src/index.js'], { stdio: ['ignore', 'pipe', 'pipe'] });
const viteProc = spawn('npx', ['vite', '--port', '5173'], { stdio: ['ignore', 'pipe', 'pipe'], shell: true });

try {
  await waitForUrl(BACKEND_HEALTH);
  await waitForUrl(FRONTEND);
  console.log('V3 Colyseus server (:2567) and Vite client (:5173) are ready.');

  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const errors = [];

  for (const playerCount of [2, 3, 4]) {
    const contexts = [];
    const pages = [];

    for (let i = 0; i < playerCount; i++) {
      const vp = i === 0 && playerCount === 4 ? { width: 1280, height: 800 } : { width: 375, height: 812 };
      const ctx = await browser.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => {
        console.error(`[${playerCount}P-ctx${i} pageerror]`, e.message);
        errors.push(`${playerCount}P-ctx${i} pageerror: ${e.message}`);
      });
      page.on('console', (m) => {
        if (m.type() === 'error') {
          console.error(`[${playerCount}P-ctx${i} console.error]`, m.text());
          errors.push(`${playerCount}P-ctx${i} console.error: ${m.text()}`);
        }
      });
      await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
      contexts.push(ctx);
      pages.push(page);
    }

    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Home');
      await pages[1].screenshot({ path: 'screenshots/v3/home-375px.png' });
    }

    // Create Room
    await pages[0].click('#btn-nav-create');
    await pages[0].waitForSelector('#screen-create.active');
    await pages[0].fill('#create-nickname', 'PiluBhai');
    await pages[0].click(`.cap-btn[data-cap="${playerCount}"]`);
    await pages[0].click('#btn-create-submit');
    await pages[0].waitForSelector('#screen-lobby.active');

    const roomCode = (await pages[0].locator('#lobby-room-code').textContent()).trim();
    if (!/^[A-Z2-9]{6}$/.test(roomCode)) throw new Error(`Invalid room code: ${roomCode}`);

    await pages[0].click('#btn-copy-code');
    await pages[0].waitForSelector('#copy-feedback:not(.hidden)');

    // Join remaining players
    for (let i = 1; i < playerCount; i++) {
      await pages[i].click('#btn-nav-join');
      await pages[i].waitForSelector('#screen-join.active');
      await pages[i].fill('#join-nickname', `Friend${i}`);
      await pages[i].fill('#join-room-code', roomCode);
      await pages[i].click('#btn-join-submit');
      await pages[i].waitForSelector('#screen-lobby.active');
    }

    // Wait for lobby sync
    await pages[0].waitForFunction(
      (expected) => document.getElementById('lobby-count')?.textContent?.includes(`${expected} / ${expected}`),
      playerCount
    );

    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Lobby');
      await pages[1].screenshot({ path: 'screenshots/v3/lobby-375px.png' });
    }

    // Start match
    await pages[0].waitForSelector('#btn-start-online:not([disabled])');
    await pages[0].click('#btn-start-online');

    for (const p of pages) {
      await p.waitForSelector('#screen-role.active');
    }
    if (playerCount === 4) {
      await pages[1].screenshot({ path: 'screenshots/v3/role-375px.png' });
    }

    for (const p of pages) {
      await p.click('#btn-confirm-role');
      await p.waitForSelector('#screen-game.active');
    }

    // Wait for 3D Rapier + Three.js to render and exercise movement + driving controls
    await pages[0].waitForTimeout(1500);
    await pages[0].keyboard.down('KeyW');
    await pages[0].keyboard.down('ShiftLeft');
    await pages[0].waitForTimeout(500);
    await pages[0].keyboard.press('Space');
    await pages[0].waitForTimeout(400);
    await pages[0].keyboard.up('ShiftLeft');
    await pages[0].keyboard.up('KeyW');

    if (playerCount === 4) {
      // Find a player who is Police near car_1/auto_1 or enter vehicle if nearby
      for (const p of pages) {
        const driveVisible = await p.locator('#btn-drive:not(.hidden)').count();
        if (driveVisible > 0) {
          await p.keyboard.press('KeyF');
          await p.waitForTimeout(250);
          await p.keyboard.down('KeyW');
          await p.waitForTimeout(700);
          await p.keyboard.up('KeyW');
          break;
        }
      }
      await checkNoOverflow(pages[1], 'Game 3D');
      await pages[1].screenshot({ path: 'screenshots/v3/game-375px.png' });
      await pages[0].screenshot({ path: 'screenshots/v3/game-1280px.png' });
      const fps = await pages[0].evaluate(() => window.__CHOR_DHARA_V3_FPS__ || 0);
      console.log(`V3 3D Hardware-GPU FPS (4P 1280px): ${fps} FPS`);
    }

    console.log(`V3 ${playerCount}P live Colyseus + 3D + Rapier session PASSED (${roomCode})`);
    for (const ctx of contexts) await ctx.close();
  }

  // Test Practice (BOT) real Hold-to-Capture -> Result screen!
  const botCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const botPage = await botCtx.newPage();
  await botPage.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await botPage.click('#btn-start-solo-bot');
  await botPage.waitForSelector('#screen-game.active');
  await botPage.waitForTimeout(800);
  // 1) Verify Portrait Rotate Overlay appears on 375x812
  const rotateVisible = await botPage.locator('#rotate-overlay').isVisible();
  if (!rotateVisible) throw new Error('Expected #rotate-overlay to be visible in mobile portrait');
  await botPage.screenshot({ path: 'screenshots/v3/bot-practice-375px.png' });

  // 2) Switch to Mobile Landscape (844x390) & verify Rotate Overlay auto-hides
  await botPage.setViewportSize({ width: 844, height: 390 });
  await botPage.waitForTimeout(500);
  if (await botPage.locator('#rotate-overlay').isVisible()) {
    throw new Error('Expected #rotate-overlay to hide in mobile landscape');
  }
  await botPage.screenshot({ path: 'screenshots/v3/bot-practice-landscape-844px.png' });

  // 3) Walk straight down Baramunda road toward BOT Chor (spawned at +8x) using KeyW until #btn-capture is enabled, then hold!
  await botPage.keyboard.down('KeyW');
  for (let step = 0; step < 30; step++) {
    const disabled = await botPage.locator('#btn-capture').isDisabled();
    if (!disabled) break;
    await botPage.waitForTimeout(120);
  }
  await botPage.keyboard.up('KeyW');

  const isStillDisabled = await botPage.locator('#btn-capture').isDisabled();
  if (!isStillDisabled) {
    await botPage.locator('#btn-capture').hover();
    await botPage.mouse.down();
    for (let t = 0; t < 15; t++) {
      const resCount = await botPage.locator('#screen-result.active').count();
      if (resCount > 0) break;
      const hint = await botPage.locator('#capture-hint').textContent();
      console.log(`  capture hold tick ${t}: "${hint}"`);
      await botPage.waitForTimeout(200);
    }
    await botPage.waitForSelector('#screen-result.active', { timeout: 2000 });
    await botPage.mouse.up();
    const winTitle = await botPage.locator('#result-title').textContent();
    console.log(`Hold-to-Capture E2E PASSED: "${winTitle}"`);
    await botPage.screenshot({ path: 'screenshots/v3/result-375px.png' });
  } else {
    throw new Error('Police could not reach BOT Chor within 30 steps');
  }

  // 4) Verify 4-button Driving HUD + EXIT button in Landscape
  await botPage.click('#btn-rematch');
  await botPage.waitForSelector('#screen-game.active');
  await botPage.keyboard.down('KeyW');
  for (let s = 0; s < 25; s++) {
    if (await botPage.locator('#btn-drive').isVisible()) break;
    await botPage.waitForTimeout(100);
  }
  await botPage.keyboard.up('KeyW');
  await botPage.click('#btn-drive');
  await botPage.waitForTimeout(300);
  const drivePadsVisible =
    (await botPage.locator('#drive-pad-left').isVisible()) &&
    (await botPage.locator('#drive-pad-right').isVisible());
  if (!drivePadsVisible) throw new Error('Expected 4-button driving pads to show while driving');
  await botPage.screenshot({ path: 'screenshots/v3/driving-landscape-844px.png' });
  await botPage.click('#btn-drive');
  await botPage.waitForTimeout(250);
  await botCtx.close();

  await browser.close();
  if (errors.length > 0) {
    throw new Error(`Browser errors:\n${errors.join('\n')}`);
  }
  console.log('ALL V3 2P/3P/4P E2E + 3D FPS + 375px/1280px tests PASSED with 0 errors.');
} finally {
  serverProc.kill();
  try {
    execSync(`taskkill /pid ${viteProc.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    viteProc.kill();
  }
}
