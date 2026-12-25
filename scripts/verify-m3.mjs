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

let logs = '';
wrangler.stdout.on('data', (d) => (logs += d.toString()));
wrangler.stderr.on('data', (d) => (logs += d.toString()));

try {
  await waitForServer();
  console.log('wrangler dev is ready on :8787');

  // 1. Duplicate moveId & Late move & Rejoin WS tests
  const createRes = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Host' }),
  }).then((r) => r.json());
  const joinRes = await fetch(`${BASE}/api/rooms/${createRes.roomCode}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Guest' }),
  }).then((r) => r.json());
  if (!createRes.token || !joinRes.token) {
    throw new Error(`Create/join failed: ${JSON.stringify({ createRes, joinRes })}`);
  }

  const wsUrl1 = `ws://127.0.0.1:8787/ws/${createRes.roomCode}?token=${createRes.token}`;
  const wsUrl2 = `ws://127.0.0.1:8787/ws/${joinRes.roomCode}?token=${joinRes.token}`;

  const msgs1 = [];
  const msgs2 = [];
  const ws1 = new WebSocket(wsUrl1);
  const ws2 = new WebSocket(wsUrl2);

  await Promise.all([
    new Promise((res, rej) => {
      ws1.addEventListener('open', res, { once: true });
      ws1.addEventListener('error', (e) => rej(new Error(`ws1 error: ${e.message || 'failed'}`)), { once: true });
      setTimeout(() => rej(new Error('ws1 open timeout')), 5000);
    }),
    new Promise((res, rej) => {
      ws2.addEventListener('open', res, { once: true });
      ws2.addEventListener('error', (e) => rej(new Error(`ws2 error: ${e.message || 'failed'}`)), { once: true });
      setTimeout(() => rej(new Error('ws2 open timeout')), 5000);
    }),
  ]);
  ws1.addEventListener('message', (e) => msgs1.push(JSON.parse(e.data)));
  ws2.addEventListener('message', (e) => msgs2.push(JSON.parse(e.data)));

  ws1.send(JSON.stringify({ type: 'start_match' }));
  await new Promise((r) => setTimeout(r, 400));

  const last1 = msgs1.filter((m) => m.type === 'state').pop();
  const last2 = msgs2.filter((m) => m.type === 'state').pop();
  const chorWs = last1.view.myRole === 'chor' ? ws1 : ws2;
  const chorView = last1.view.myRole === 'chor' ? last1.view : last2.view;
  const policeMsgs = last1.view.myRole === 'police' ? msgs1 : msgs2;

  // Find a valid neighbor for Chor
  const { BHUBANESWAR_GRAPH } = await import('../src/core/bhubaneswar-graph.js');
  const { getLegalChorMoves } = await import('../src/core/engine.js');
  const legal = getLegalChorMoves(chorView, BHUBANESWAR_GRAPH);

  // Send Chor move
  chorWs.send(
    JSON.stringify({
      type: 'chor_move',
      to: legal[0].to,
      transport: legal[0].transport,
      moveId: 'dup_ws_1',
    })
  );
  await new Promise((r) => setTimeout(r, 300));

  // Send duplicate moveId
  chorWs.send(
    JSON.stringify({
      type: 'chor_move',
      to: legal[0].to,
      transport: legal[0].transport,
      moveId: 'dup_ws_1',
    })
  );
  await new Promise((r) => setTimeout(r, 200));

  const chorMsgs = chorWs === ws1 ? msgs1 : msgs2;
  const dupAck = chorMsgs.find((m) => m.type === 'ack' && m.moveId === 'dup_ws_1' && m.ignored === true);
  if (!dupAck) throw new Error('Duplicate moveId was not ignored with ack');

  // Send late move (wrong turn) with new moveId
  chorWs.send(
    JSON.stringify({
      type: 'chor_move',
      to: legal[0].to,
      transport: legal[0].transport,
      moveId: 'late_ws_1',
    })
  );
  await new Promise((r) => setTimeout(r, 200));
  const lateErr = chorMsgs.find((m) => m.type === 'error' && /not chor turn/i.test(m.message));
  if (!lateErr) throw new Error('Late move was not rejected');

  // Leak check on police messages
  for (const pm of policeMsgs) {
    if (pm.type === 'state' && pm.view.status === 'active') {
      if (pm.view.chorSpotId !== undefined) throw new Error('LEAK: police received chorSpotId');
      if (pm.view.chorHistory !== undefined) throw new Error('LEAK: police received chorHistory');
      if (pm.view.fakePhotoUsed !== undefined) throw new Error('LEAK: police received fakePhotoUsed');
      if (JSON.stringify(pm).includes('isFake')) throw new Error('LEAK: police received isFake');
    }
  }

  ws1.close();
  ws2.close();
  console.log('Duplicate moveId, late-move, and leak tests PASSED');

  // 3. 4 browser contexts finish a complete match
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const contexts = [];
  const pages = [];
  const policeFrames = [];

  for (let i = 0; i < 4; i++) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    contexts.push(ctx);
    pages.push(page);
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.fill('#input-nickname', `Player${i + 1}`);
  }

  // Host creates room
  await pages[0].click('#btn-create-room');
  await pages[0].waitForSelector('#screen-lobby.active');
  const roomCode = (await pages[0].locator('#lobby-room-code').textContent()).trim();
  console.log(`4-context room created: ${roomCode}`);

  // Other 3 join
  for (let i = 1; i < 4; i++) {
    await pages[i].fill('#input-room-code', roomCode);
    await pages[i].click('#btn-join-room');
    await pages[i].waitForSelector('#screen-lobby.active');
  }

  // Host starts match
  await pages[0].waitForSelector('#btn-start-online:not(.hidden)');
  await pages[0].click('#btn-start-online');

  for (const p of pages) {
    await p.waitForSelector('#screen-game.active');
  }

  // Play until all 4 reach result screen
  let guard = 0;
  while (guard < 140) {
    guard++;
    const doneCounts = await Promise.all(
      pages.map((p) => p.locator('#screen-result.active').count())
    );
    if (doneCounts.every((c) => c > 0)) break;

    for (const p of pages) {
      const btn = p.locator('#move-controls .move-btn').first();
      if ((await btn.count()) > 0) {
        const txt = await btn.textContent();
        if (!txt.startsWith('Select ')) {
          await btn.click();
          await p.waitForTimeout(80);
        }
      }
    }
    await new Promise((r) => setTimeout(r, 80));
  }

  const finalResults = await Promise.all(
    pages.map((p) => p.locator('#result-title').textContent())
  );
  if (finalResults.some((t) => !t)) {
    throw new Error('Not all 4 contexts reached result screen');
  }
  console.log('4-context online match PASSED:', finalResults);

  for (const ctx of contexts) await ctx.close();
  await browser.close();

  // 4. Rate-limit test (run last so 127.0.0.1 isn't blocked during the match tests)
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${BASE}/api/rooms/BAD00${i}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: 'Tester' }),
    });
    if (r.status !== 404) throw new Error(`Expected 404 for bad room, got ${r.status}`);
  }
  const r429 = await fetch(`${BASE}/api/rooms/BAD009/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Tester' }),
  });
  if (r429.status !== 429) throw new Error(`Expected 429 after 5 bad room codes, got ${r429.status}`);
  console.log('Rate limit test PASSED (429 after 5 bad room codes)');
} catch (err) {
  console.error('WRANGLER LOGS:\n', logs);
  throw err;
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
