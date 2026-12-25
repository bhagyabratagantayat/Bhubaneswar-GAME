import { spawn, execSync } from 'node:child_process';
import { BHUBANESWAR_GRAPH } from '../src/core/bhubaneswar-graph.js';
import { getLegalChorMoves, getLegalPoliceMoves } from '../src/core/engine.js';

const BASE = 'http://127.0.0.1:8787';
const ROOM_COUNT = 50;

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

async function runRoom(idx) {
  const p1 = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: `Host_${idx}` }),
  }).then((r) => r.json());

  const p2 = await fetch(`${BASE}/api/rooms/${p1.roomCode}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: `Guest_${idx}` }),
  }).then((r) => r.json());

  const ws1 = new WebSocket(`ws://127.0.0.1:8787/ws/${p1.roomCode}?token=${p1.token}`);
  const ws2 = new WebSocket(`ws://127.0.0.1:8787/ws/${p2.roomCode}?token=${p2.token}`);

  await Promise.all([
    new Promise((res, rej) => {
      ws1.addEventListener('open', res, { once: true });
      ws1.addEventListener('error', () => rej(new Error(`ws1 error room ${idx}`)), { once: true });
    }),
    new Promise((res, rej) => {
      ws2.addEventListener('open', res, { once: true });
      ws2.addEventListener('error', () => rej(new Error(`ws2 error room ${idx}`)), { once: true });
    }),
  ]);

  let view1 = null;
  let view2 = null;
  ws1.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') view1 = m.view;
  });
  ws2.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') view2 = m.view;
  });

  ws1.send(JSON.stringify({ type: 'start_match' }));
  while (!view1 || !view2) await new Promise((r) => setTimeout(r, 40));

  // Play Round 1 Chor + Police moves
  const chorIs1 = view1.myRole === 'chor';
  const chorWs = chorIs1 ? ws1 : ws2;
  const policeWs = chorIs1 ? ws2 : ws1;
  const chorView = chorIs1 ? view1 : view2;

  const cMoves = getLegalChorMoves(chorView, BHUBANESWAR_GRAPH);
  chorWs.send(
    JSON.stringify({
      type: 'chor_move',
      to: cMoves[0].to,
      transport: cMoves[0].transport,
      moveId: `lt_c_${idx}`,
    })
  );

  while ((chorIs1 ? view2 : view1).turn !== 'police') {
    await new Promise((r) => setTimeout(r, 40));
  }

  for (const piece of (chorIs1 ? view2 : view1).policePieces) {
    const pView = chorIs1 ? view2 : view1;
    const pMoves = getLegalPoliceMoves(pView, BHUBANESWAR_GRAPH, piece.id);
    if (pMoves.length > 0) {
      policeWs.send(
        JSON.stringify({
          type: 'police_move',
          pieceId: piece.id,
          to: pMoves[0].to,
          transport: pMoves[0].transport,
          moveId: `lt_p_${idx}_${piece.id}`,
        })
      );
      await new Promise((r) => setTimeout(r, 40));
    }
  }

  // Wait until round 2 (or completed)
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (view1.round >= 2 || view1.status !== 'active') break;
    await new Promise((r) => setTimeout(r, 40));
  }

  if (view1.round < 2 && view1.status === 'active') {
    throw new Error(`Room ${idx} (${p1.roomCode}) did not advance to round 2`);
  }

  ws1.close();
  ws2.close();
  return p1.roomCode;
}

const wrangler = spawn('npx', ['wrangler', 'dev', '--port', '8787', '--local'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
});

try {
  await waitForServer();
  const t0 = Date.now();
  // Run 50 rooms in 5 concurrent waves of 10
  let completed = 0;
  for (let w = 0; w < 5; w++) {
    const batch = Array.from({ length: 10 }, (_, k) => runRoom(w * 10 + k));
    await Promise.all(batch);
    completed += 10;
  }
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`Load test PASSED: ${completed}/${ROOM_COUNT} local rooms completed Round 1 in ${elapsed}s with 0 errors.`);
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
