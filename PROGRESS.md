# CHOR DHARA — Progress Log

## Done
- [M0] Initialized Git repo, `package.json` (pinned `vitest@3.2.4`, `wrangler@4.177.0`), `.gitignore`, `src/core/config.js`, smoke test, `OWNER_TODO.md`, `ASSETS.md`, and printable paper-test kit (`docs/PAPER_TEST_KIT.html`).
- [M1] Implemented `src/core/graph.js` and `src/core/engine.js` with full Section 2 rules, role-safe `getViewForPlayer`, duplicate `moveId` handling, timeouts, disconnects, and 1,000-match simulation (10/10 tests passing).
- [M2] Fetched 30 real Bhubaneswar OSM spots with source IDs (`src/core/bhubaneswar-graph.js`, 69 edges), built 2D MapLibre GL JS board (`public/js/map2d.js`) + mobile-first pass-and-play UI (`public/js/app.js`). Verified full 2P, 3P, 4P matches in headless Edge at 375 px with 0 console/HTTP errors.
- [M3] Implemented Cloudflare Worker (`src/worker.js`), Durable Object `GameRoom` (`src/server/room-do.js`) with WebSocket hibernation, SQLite storage, alarms, one-socket-per-token, origin check, 8 KB limit, rate limiting, and `public/js/net.js`. Passed 4-context online match, leak, duplicate `moveId`, late-move, and rate-limit tests against `wrangler dev`.
- [M4] Added `scripts/import-photos.mjs` (EXIF/GPS strip + <200 KB JPEG compression) and verified private photo auth (`401`/`403` on unauthorized/early requests, `200` with `Cache-Control: private, no-store` and `DEMO PHOTO` card on authorized round 3+ requests).
- [M5] Built stylised night/dusk 3D city (`public/js/city3d.js`, `public/js/map2d.js`) using MapLibre `fill-extrusion` OSM buildings + Three.js (`0.170.0`) custom layer with street lamps, instanced trees, animated low-poly Police/Chor characters & Auto/Bus vehicles, `Me` follow-piece, `2D`/`3D` top-down toggle, and `HQ`/`LQ` quality toggle. Verified at 375 px and 1280 px with 0 console errors.
- [M6] Added `GET /api/history` D1 endpoint, non-blocking home error banner, and passed M6 E2E suite (3P match persisted to D1 with 45 moves, rematch rotated Chor from P1 to P2).
- [M7] Passed 50-room concurrent local load test (`50/50` full 15-round matches completed in `19.16s`, `chorWins=26`, `policeWins=24`, 0 errors), added `README.md` with run & deploy steps.
- [V2 Redesign & Multiplayer] Implemented India-inspired dark-navy/saffron/green design system (`public/styles/tokens.css`), reusable Police/Chor/Auto/Bus/Skyline SVGs (`public/js/assets.js`), all V2 screens (Home, Create Room with 2/3/4 capacity, Join Room with uppercase validation & distinct errors, synchronized Lobby with prominent Room Code + Copy + Share + slot cards, Role Reveal, 375px mobile & 1280px desktop Game layouts with Walk/Auto/Bus ticket chips & zoom controls, How to Play, Settings, Match Results with stats & route). Verified 2P (`B8QR48`), 3P (`VW5RLY`), and 4P (`XQXFBF`) online matches + reload reconnect in independent Playwright browser contexts.

## Next
- Owner review of `OWNER_TODO.md` (supply real Bhubaneswar spot photos via `scripts/import-photos.mjs`, real-device Android playtest, and Cloudflare deploy when ready).

## Decisions
- Use `vitest` (3.2.4) for unit and simulation tests.
- Keep `src/core/` as pure ESM with zero DOM/network dependencies; sync to `public/core/` via `scripts/sync-core.mjs`.
- Store all numeric constants in `src/core/config.js`.
- Use OpenFreeMap `liberty` style with `Noto Sans Regular` / `Noto Sans Bold` fonts for MapLibre symbol layers.
- Use `channel: 'msedge'` in Playwright verification scripts on this Windows machine.

## Known Bugs
- Idle headless SwiftShader (CPU-emulated WebGL) measured 5 FPS because MapLibre repaints on demand; real-device Android GPU performance and fun-factor cannot be verified by automated tests (noted in `OWNER_TODO.md`).
