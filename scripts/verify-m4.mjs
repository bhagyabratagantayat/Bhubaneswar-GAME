import { spawn, execSync } from 'node:child_process';
import { BHUBANESWAR_GRAPH } from '../src/core/bhubaneswar-graph.js';
import { getLegalChorMoves, getLegalFakePhotoSpots, getLegalPoliceMoves } from '../src/core/engine.js';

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

  const p1 = await fetch(`${BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Host' }),
  }).then((r) => r.json());

  const p2 = await fetch(`${BASE}/api/rooms/${p1.roomCode}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: 'Guest' }),
  }).then((r) => r.json());

  const ws1 = new WebSocket(`ws://127.0.0.1:8787/ws/${p1.roomCode}?token=${p1.token}`);
  const ws2 = new WebSocket(`ws://127.0.0.1:8787/ws/${p2.roomCode}?token=${p2.token}`);
  await Promise.all([
    new Promise((r) => ws1.addEventListener('open', r, { once: true })),
    new Promise((r) => ws2.addEventListener('open', r, { once: true })),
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
  await new Promise((r) => setTimeout(r, 400));

  // Before round 3: photo request must fail
  const preRes = await fetch(`${BASE}/api/rooms/${p1.roomCode}/photo/3?token=${p1.token}&photoId=guess`);
  if (preRes.status !== 403) throw new Error(`Expected 403 before round 3, got ${preRes.status}`);

  // Play to round 3 and use fake photo on round 3
  for (let r = 1; r <= 3; r++) {
    const chorIs1 = view1.myRole === 'chor';
    const chorWs = chorIs1 ? ws1 : ws2;
    const policeWs = chorIs1 ? ws2 : ws1;
    const chorView = chorIs1 ? view1 : view2;

    const cMoves = getLegalChorMoves(chorView, BHUBANESWAR_GRAPH);
    const chosen = cMoves[0];
    let fakePhoto = false;
    let fakeSpotId = null;
    if (r === 3) {
      const fakes = getLegalFakePhotoSpots(chorView, BHUBANESWAR_GRAPH, chosen.to);
      if (fakes.length > 0) {
        fakePhoto = true;
        fakeSpotId = fakes[0];
      }
    }
    chorWs.send(
      JSON.stringify({
        type: 'chor_move',
        to: chosen.to,
        transport: chosen.transport,
        fakePhoto,
        fakeSpotId,
        moveId: `m4_c_${r}`,
      })
    );
    await new Promise((res) => setTimeout(res, 250));

    if (r < 3) {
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
              moveId: `m4_p_${r}_${piece.id}`,
            })
          );
          await new Promise((res) => setTimeout(res, 200));
        }
      }
    }
  }

  const policeView = view1.myRole === 'police' ? view1 : view2;
  const photoEntry = policeView.photoRoundsAvailable.find((x) => x.round === 3);
  if (!photoEntry?.photoId) throw new Error('Round 3 photoId not available to police');

  // Unauthorized checks
  const noTok = await fetch(`${BASE}/api/rooms/${p1.roomCode}/photo/3?photoId=${photoEntry.photoId}`);
  if (noTok.status !== 401) throw new Error(`Expected 401 without token, got ${noTok.status}`);

  const badTok = await fetch(`${BASE}/api/rooms/${p1.roomCode}/photo/3?token=deadbeef&photoId=${photoEntry.photoId}`);
  if (badTok.status !== 401) throw new Error(`Expected 401 with bad token, got ${badTok.status}`);

  const badId = await fetch(`${BASE}/api/rooms/${p1.roomCode}/photo/3?token=${p2.token}&photoId=wrong-id`);
  if (badId.status !== 403) throw new Error(`Expected 403 with wrong photoId, got ${badId.status}`);

  // Authorized check
  const okRes = await fetch(`${BASE}/api/rooms/${p1.roomCode}/photo/3?token=${p2.token}&photoId=${photoEntry.photoId}`);
  if (okRes.status !== 200) throw new Error(`Expected 200 for authorized photo, got ${okRes.status}`);
  const cc = okRes.headers.get('cache-control');
  if (cc !== 'private, no-store') throw new Error(`Unexpected Cache-Control: ${cc}`);
  const svg = await okRes.text();
  if (!svg.includes('DEMO PHOTO')) throw new Error('Expected DEMO PHOTO label in SVG');

  ws1.close();
  ws2.close();
  console.log('M4 photo security & DEMO card verification PASSED.');
} finally {
  try {
    execSync(`taskkill /pid ${wrangler.pid} /T /F`, { stdio: 'ignore' });
  } catch {
    wrangler.kill();
  }
}
