# CHOR DHARA — Progress Log

## Done
- [M0] Initialized Git repo, `package.json` (pinned `vitest@3.2.4`, `wrangler@4.177.0`), `.gitignore`, `src/core/config.js`, smoke test, `OWNER_TODO.md`, `ASSETS.md`, and printable paper-test kit (`docs/PAPER_TEST_KIT.html`).

## Next
- [M0] Install dependencies, run `npm test`, verify gate, commit M0.
- [M1] Implement pure rules engine in `src/core/` with unit tests for every rule in Section 2 and 1,000 random simulated matches.

## Decisions
- Use `vitest` (3.2.4) for unit and simulation tests because Node ESM works out of the box and supports fast 1,000-match runs.
- Keep `src/core/` as pure ESM with zero DOM/network dependencies; sync to `public/core/` via `scripts/sync-core.mjs` for browser consumption without a heavy bundler.
- Store all numeric constants in `src/core/config.js` (also re-exported at root `config.js` if needed).

## Known Bugs
- None yet.
