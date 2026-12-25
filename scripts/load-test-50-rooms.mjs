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
  while (!view1 || !view2) await new Promise((r) => setTimeout(r, 30));

  // Play full match (up to all 15 rounds) until completed
  let stepGuard = 0;
  while (view1.status === 'active' && view2.status === 'active' && stepGuard < 80) {
    stepGuard++;
    const chorIs1 = view1.myRole === 'chor';
    const chorWs = chorIs1 ? ws1 : ws2;
    const policeWs = chorIs1 ? ws2 : ws1;
    const chorView = chorIs1 ? view1 : view2;

    if (chorView.turn === 'chor') {
      const prevRound = chorView.round;
      const cMoves = getLegalChorMoves(chorView, BHUBANESWAR_GRAPH);
      const pick = cMoves[stepGuard % cMoves.length];
      chorWs.send(
        JSON.stringify({
          type: 'chor_move',
          to: pick.to,
          transport: pick.transport,
          moveId: `lt_c_${idx}_${prevRound}`,
        })
      );
      const waitTurn = Date.now() + 5000;
      while (Date.now() < waitTurn) {
        const pv = chorIs1 ? view2 : view1;
        if (pv.status !== 'active' || pv.turn === 'police' || pv.round > prevRound) break;
        await new Promise((r) => setTimeout(r, 20));
      }
    }

    const pViewNow = chorIs1 ? view2 : view1;
    if (pViewNow.status === 'active' && pViewNow.turn === 'police') {
      const roundNow = pViewNow.round;
      for (const piece of pViewNow.policePieces) {
        const latestP = chorIs1 ? view2 : view1;
        if (latestP.status !== 'active' || latestP.turn !== 'police' || latestP.round !== roundNow) break;
        const pMoves = getLegalPoliceMoves(latestP, BHUBANESWAR_GRAPH, piece.id);
        if (pMoves.length > 0) {
          const pPick = pMoves[stepGuard % pMoves.length];
          policeWs.send(
            JSON.stringify({
              type: 'police_move',
              pieceId: piece.id,
              to: pPick.to,
              transport: pPick.transport,
              moveId: `lt_p_${idx}_${roundNow}_${piece.id}`,
            })
          );
          await new Promise((r) => setTimeout(r, 25));
        }
      }
      const waitNext = Date.now() + 5000;
      while (Date.now() < waitNext) {
        const cv = chorIs1 ? view1 : view2;
        if (cv.status !== 'active' || cv.round > roundNow) break;
        await new Promise((r) => setTimeout(r, 20));
      }
    }
  }

  if (view1.status !== 'completed') {
    throw new Error(`Room ${idx} (${p1.roomCode}) did not complete full match (status=${view1.status}, round=${view1.round})`);
  }

  ws1.close();
  ws2.close();
  return { roomCode: p1.roomCode, winner: view1.winner, rounds: view1.round };
}

const wrangler = spawn('npx', ['wrangler', 'dev', '--port', '8787', '--local'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
});

try {
  await waitForServer();
  const t0 = Date.now();
  // Run 50 full-match rooms in 5 concurrent waves of 10
  const results = [];
  for (let w = 0; w < 5; w++) {
    const batch = Array.from({ length: 10 }, (_, k) => runRoom(w * 10 + k));
    results.push(...(await Promise.all(batch)));
  }
  const chorWins = results.filter((r) => r.winner === 'chor').length;
  const policeWins = results.filter((r) => r.winner === 'police').length;
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `Load test PASSED: ${results.length}/${ROOM_COUNT} full matches completed in ${elapsed}s (chorWins=${chorWins}, policeWins=${policeWins}, 0 errors).`
  );
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
