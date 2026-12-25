# CHOR DHARA — Progress Log

## Done
- [M0] Initialized Git repo, `package.json` (pinned `vitest@3.2.4`, `wrangler@4.177.0`), `.gitignore`, `src/core/config.js`, smoke test, `OWNER_TODO.md`, `ASSETS.md`, and printable paper-test kit (`docs/PAPER_TEST_KIT.html`).
- [M1] Implemented `src/core/graph.js` and `src/core/engine.js` with full Section 2 rules, role-safe `getViewForPlayer`, duplicate `moveId` handling, timeouts, disconnects, and 1,000-match simulation (10/10 tests passing).
- [M2] Fetched 30 real Bhubaneswar OSM spots with source IDs (`src/core/bhubaneswar-graph.js`, 69 edges), built 2D MapLibre GL JS board (`public/js/map2d.js`) + mobile-first pass-and-play UI (`public/js/app.js`). Verified full 2P, 3P, 4P matches in headless Edge at 375 px with 0 console/HTTP errors.
- [M3] Implemented Cloudflare Worker (`src/worker.js`), Durable Object `GameRoom` (`src/server/room-do.js`) with WebSocket hibernation, SQLite storage, alarms, one-socket-per-token, origin check, 8 KB limit, rate limiting, and `public/js/net.js`. Passed 4-context online match, leak, duplicate `moveId`, late-move, and rate-limit tests against `wrangler dev`.
- [M4] Added `scripts/import-photos.mjs` (EXIF/GPS strip + <200 KB JPEG compression) and verified private photo auth (`401`/`403` on unauthorized/early requests, `200` with `Cache-Control: private, no-store` and `DEMO PHOTO` card on authorized round 3+ requests).

## Next
- [M5] Build stylised 3D night/dusk city in MapLibre + Three.js (`public/js/city3d.js`, `public/js/map2d.js`) with extruded OSM buildings, instanced trees, street lamps, animated low-poly characters & vehicles, follow-piece, top-down toggle, and Low Quality toggle.

## Decisions
- Use `vitest` (3.2.4) for unit and simulation tests.
- Keep `src/core/` as pure ESM with zero DOM/network dependencies; sync to `public/core/` via `scripts/sync-core.mjs`.
- Store all numeric constants in `src/core/config.js`.
- Use OpenFreeMap `liberty` style with `Noto Sans Regular` / `Noto Sans Bold` fonts for MapLibre symbol layers.
- Use `channel: 'msedge'` in Playwright verification scripts on this Windows machine.

## Known Bugs
- None.
