# CHOR DHARA — Progress Log

## Done
- **[V3 M0 — Audit]** Audited V2 vs V3 split in `docs/V3_M0_AUDIT.md`.
- **[V3 Real OSM Bhubaneswar Geography]** Fetched `105` real OpenStreetMap buildings, `73` roads, and `30` landmarks around Raj Mahal / Unit 2 (`scripts/fetch-osm-city.mjs` -> `src/game/level/bhubaneswar-osm.js`, `src/game/level/bhubaneswar-level.js`) with chunked `120m` streaming (`src/game/engine/world-builder.js`) and `© OpenStreetMap contributors` attribution.
- **[V3 Sculpted Characters & Camera Collision]** Built multi-jointed human Police & Chor models with smooth joint-lerp animations (`src/game/characters/character-factory.js`), golden-dusk lighting, and analytical raycast camera collision (`src/game/engine/game-client.js`).
- **[V3 1.4s Hold-to-Capture & Multiplayer]** Implemented server-validated 1.4s Hold-to-Capture (`server/src/rooms/ChaseRoom.js`, `server/src/simulation/capture.js`), Chor coordinate masking, left-handed control option, and verified `17/17` unit tests + `2P/3P/4P` + Hold-to-Capture E2E (`60 FPS` hardware GPU, 0 errors).
- **[V3 Capacitor Android APK]** Rebuilt `dist/`, synced Capacitor, and compiled `android/app/build/outputs/apk/debug/app-debug.apk`.
- **[V3 Docs]** Added `ARCHITECTURE.md` and finalized `FINAL_PROJECT_REPORT.md`, `README.md`, `OWNER_TODO.md`, `ASSETS.md`.

## Known Bugs / Limitations
- Physical Android device APK-to-browser playtest is NOT RUN (requires physical Android hardware; see `OWNER_TODO.md`).
- MySQL 8 `DATABASE_URL` is optional and unset locally (server runs in-memory).
