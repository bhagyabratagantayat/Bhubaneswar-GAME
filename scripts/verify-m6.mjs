import { spawn, execSync } from 'node:child_process';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';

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

  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const contexts = [];
  const pages = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    contexts.push(ctx);
    pages.push(page);
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.fill('#input-nickname', `P${i + 1}`);
  }

  // Test friendly error state on bad room code
  await pages[1].fill('#input-room-code', 'NOPE99');
  await pages[1].click('#btn-join-room');
  await pages[1].waitForSelector('#home-error:not(.hidden)');

  // Create & join 3P room
  await pages[0].click('#btn-create-room');
  await pages[0].waitForSelector('#screen-lobby.active');
  const roomCode = (await pages[0].locator('#lobby-room-code').textContent()).trim();

  for (let i = 1; i < 3; i++) {
    await pages[i].fill('#input-room-code', roomCode);
    await pages[i].click('#btn-join-room');
    await pages[i].waitForSelector('#screen-lobby.active');
  }

  await pages[0].waitForSelector('#btn-start-online:not(.hidden)');
  await pages[0].click('#btn-start-online');
  for (const p of pages) await p.waitForSelector('#screen-game.active');

  // Record who is Chor in Match 1
  const roles1 = await Promise.all(pages.map((p) => p.locator('#hud-role-badge').textContent()));
  const chorIdx1 = roles1.indexOf('CHOR');
  if (chorIdx1 === -1) throw new Error('No Chor found in Match 1');

  // Finish Match 1
  let guard = 0;
  while (guard < 140) {
    guard++;
    const done = await Promise.all(pages.map((p) => p.locator('#screen-result.active').count()));
    if (done.every((c) => c > 0)) break;
    for (const p of pages) {
      const btn = p.locator('#move-controls .move-btn').first();
      if ((await btn.count()) > 0) {
        const txt = await btn.textContent();
        if (!txt.startsWith('Select ')) {
          await btn.click();
          await p.waitForTimeout(70);
        }
      }
    }
    await new Promise((r) => setTimeout(r, 70));
  }

  for (const p of pages) await p.waitForSelector('#screen-result.active');

  // Verify D1 history persisted Match 1
  const hist = await fetch(`${BASE}/api/history`).then((r) => r.json());
  const matchRow = hist.matches.find((m) => m.room_code === roomCode);
  if (!matchRow || matchRow.status !== 'completed' || matchRow.move_count < 1) {
    throw new Error(`D1 history missing or incomplete for ${roomCode}: ${JSON.stringify(matchRow)}`);
  }
  console.log(`D1 history verified: room=${roomCode}, winner=${matchRow.winner}, moves=${matchRow.move_count}`);

  // Rematch -> verify Chor rotates!
  await pages[0].click('#btn-rematch');
  for (const p of pages) await p.waitForSelector('#screen-game.active');
  const roles2 = await Promise.all(pages.map((p) => p.locator('#hud-role-badge').textContent()));
  const chorIdx2 = roles2.indexOf('CHOR');
  if (chorIdx2 === -1 || chorIdx2 === chorIdx1) {
    throw new Error(`Chor did not rotate on rematch: match1=${chorIdx1}, match2=${chorIdx2}`);
  }
  console.log(`Rematch Chor rotation verified: P${chorIdx1 + 1} -> P${chorIdx2 + 1}`);

  for (const ctx of contexts) await ctx.close();
  await browser.close();
  console.log('M6 E2E suite (D1 history + rematch + error UI) PASSED.');
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
