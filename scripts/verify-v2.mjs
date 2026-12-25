import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
mkdirSync('screenshots/v2', { recursive: true });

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

async function checkNoOverflow(page, label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  if (overflow) throw new Error(`Horizontal overflow at 375px on ${label}`);
}

const wrangler = spawn('npx', ['wrangler', 'dev', '--port', '8787', '--local'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
});

try {
  await waitForServer();
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const errors = [];

  function attachErrorListeners(page, tag) {
    page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${tag} console.error: ${m.text()}`);
    });
  }

  // Test 2P, 3P, and 4P online matches
  for (const playerCount of [2, 3, 4]) {
    const contexts = [];
    const pages = [];

    for (let i = 0; i < playerCount; i++) {
      const vp = i === 0 && playerCount === 4 ? { width: 1280, height: 800 } : { width: 375, height: 812 };
      const ctx = await browser.newContext({ viewport: vp, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await ctx.newPage();
      attachErrorListeners(page, `${playerCount}P-ctx${i}`);
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      contexts.push(ctx);
      pages.push(page);
    }

    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Home');
      await pages[1].screenshot({ path: 'screenshots/v2/home-375px.png' });
    }

    // Host navigates to Create Room
    await pages[0].click('#btn-nav-create');
    await pages[0].waitForSelector('#screen-create.active');
    await pages[0].fill('#create-nickname', 'PiluBhai');
    await pages[0].click(`.cap-btn[data-cap="${playerCount}"]`);
    if (playerCount === 4) {
      await pages[0].screenshot({ path: 'screenshots/v2/create-1280px.png' });
    }
    await pages[0].click('#btn-create-submit');
    await pages[0].waitForSelector('#screen-lobby.active');

    const roomCode = (await pages[0].locator('#lobby-room-code').textContent()).trim();
    if (!/^[A-Z2-9]{6}$/.test(roomCode)) {
      throw new Error(`Invalid generated room code: ${roomCode}`);
    }

    // Verify Copy Code button works
    await pages[0].click('#btn-copy-code');
    await pages[0].waitForSelector('#copy-feedback:not(.hidden)');

    if (playerCount === 4) {
      await pages[0].screenshot({ path: 'screenshots/v2/lobby-1280px.png' });
    }

    // Test invalid room code error on Join screen once
    if (playerCount === 2) {
      await pages[1].click('#btn-nav-join');
      await pages[1].waitForSelector('#screen-join.active');
      await pages[1].fill('#join-room-code', 'ZZZZZZ');
      await pages[1].click('#btn-join-submit');
      await pages[1].waitForSelector('#join-error:not(.hidden)');
      await checkNoOverflow(pages[1], 'Join Error');
      await pages[1].screenshot({ path: 'screenshots/v2/join-error-375px.png' });
    } else {
      await pages[1].click('#btn-nav-join');
    }

    // All guests join
    for (let i = 1; i < playerCount; i++) {
      if (i > 1) await pages[i].click('#btn-nav-join');
      await pages[i].waitForSelector('#screen-join.active');
      await pages[i].fill('#join-nickname', `Friend${i}`);
      await pages[i].fill('#join-room-code', roomCode);
      if (playerCount === 4 && i === 1) {
        await checkNoOverflow(pages[1], 'Join');
        await pages[1].screenshot({ path: 'screenshots/v2/join-375px.png' });
      }
      await pages[i].click('#btn-join-submit');
      await pages[i].waitForSelector('#screen-lobby.active');
    }

    // Verify lobby count syncs on host
    const countText = await pages[0].locator('#lobby-count').textContent();
    if (!countText.includes(`${playerCount} / ${playerCount}`)) {
      throw new Error(`Expected ${playerCount}/${playerCount} in lobby, got: ${countText}`);
    }

    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Lobby');
      await pages[1].screenshot({ path: 'screenshots/v2/lobby-375px.png' });
    }

    // Verify reload reconnect does NOT duplicate player in lobby
    if (playerCount === 2) {
      await pages[1].reload({ waitUntil: 'domcontentloaded' });
      await pages[1].waitForSelector('#screen-lobby.active');
      const countAfterReload = await pages[0].locator('#lobby-count').textContent();
      if (!countAfterReload.includes('2 / 2')) {
        throw new Error(`Reload duplicated or dropped player: ${countAfterReload}`);
      }
    }

    // Start match
    await pages[0].waitForSelector('#btn-start-online:not([disabled])');
    await pages[0].click('#btn-start-online');

    // Role Reveal screen on all players
    for (const p of pages) {
      await p.waitForSelector('#screen-role.active');
    }
    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Role Reveal');
      await pages[1].screenshot({ path: 'screenshots/v2/role-375px.png' });
    }
    for (const p of pages) {
      await p.click('#btn-confirm-role');
      await p.waitForSelector('#screen-game.active');
    }

    if (playerCount === 4) {
      await pages[1].waitForTimeout(2000);
      await checkNoOverflow(pages[1], 'Game');
      await pages[1].screenshot({ path: 'screenshots/v2/game-375px.png' });
      await pages[0].screenshot({ path: 'screenshots/v2/game-1280px.png' });
    }

    // Play full match to completion
    let guard = 0;
    while (guard < 160) {
      guard++;
      const done = await Promise.all(pages.map((p) => p.locator('#screen-result.active').count()));
      if (done.every((c) => c > 0)) break;

      for (const p of pages) {
        const btns = p.locator('#move-controls .move-btn');
        const cnt = await btns.count();
        for (let b = 0; b < cnt; b++) {
          try {
            const txt = await btns.nth(b).textContent({ timeout: 1000 });
            if (txt && !txt.startsWith('Select ')) {
              await btns.nth(b).click({ timeout: 1500 });
              await p.waitForTimeout(50);
              break;
            }
          } catch {
            // turn changed concurrently
          }
        }
      }
      await new Promise((r) => setTimeout(r, 60));
    }

    for (const p of pages) {
      await p.waitForSelector('#screen-result.active');
    }
    const resTitle = await pages[0].locator('#result-title').textContent();
    if (playerCount === 4) {
      await checkNoOverflow(pages[1], 'Result');
      await pages[1].screenshot({ path: 'screenshots/v2/result-375px.png' });
      await pages[0].screenshot({ path: 'screenshots/v2/result-1280px.png' });
    }

    console.log(`V2 ${playerCount}P online match PASSED (${roomCode}): "${resTitle}"`);
    for (const ctx of contexts) await ctx.close();
  }

  if (errors.length > 0) {
    throw new Error(`Console/page errors:\n${errors.join('\n')}`);
  }
  console.log('V2 ALL 2P/3P/4P online tests & mobile/desktop screenshots PASSED with 0 errors.');
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
