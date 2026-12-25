# CHOR DHARA — Progress Log

## Done
- [M0] Initialized Git repo, `package.json` (pinned `vitest@3.2.4`, `wrangler@4.177.0`), `.gitignore`, `src/core/config.js`, smoke test, `OWNER_TODO.md`, `ASSETS.md`, and printable paper-test kit (`docs/PAPER_TEST_KIT.html`).
- [M1] Implemented `src/core/graph.js` and `src/core/engine.js` with full Section 2 rules, role-safe `getViewForPlayer`, duplicate `moveId` handling, timeouts, disconnects, and 1,000-match simulation (10/10 tests passing).
- [M2] Fetched 30 real Bhubaneswar OSM spots with source IDs (`src/core/bhubaneswar-graph.js`, 69 edges), built 2D MapLibre GL JS board (`public/js/map2d.js`) + mobile-first pass-and-play UI (`public/js/app.js`). Verified full 2P, 3P, 4P matches in headless Edge at 375 px with 0 console/HTTP errors.

## Next
- [M3] Wire online WebSocket client (`public/js/net.js`), apply local D1 migrations, and pass M3 gate (4 browser contexts finish a match; leak, duplicate, late-move tests against `wrangler dev`).

## Decisions
- Use `vitest` (3.2.4) for unit and simulation tests.
- Keep `src/core/` as pure ESM with zero DOM/network dependencies; sync to `public/core/` via `scripts/sync-core.mjs`.
- Store all numeric constants in `src/core/config.js`.
- Use OpenFreeMap `liberty` style with `Noto Sans Regular` / `Noto Sans Bold` fonts for MapLibre symbol layers.
- Use `channel: 'msedge'` in Playwright verification scripts on this Windows machine.

## Known Bugs
- None.
