# CHOR DHARA — Progress Log

## Done
- **[V3 M0 — Repository Audit]** Audited V2 vs V3 split in `docs/V3_M0_AUDIT.md`.
- **[V3 M1 — Single-Player 3D Controller]** Built compact 3D Bhubaneswar neighbourhood (`src/game/level/bhubaneswar-level.js`, `src/game/engine/world-builder.js`), Rapier 3D physics (`src/game/physics/rapier-world.js`), articulated Police/Chor 3D models & procedural animations (`src/game/characters/character-factory.js`), third-person camera (`src/game/engine/game-client.js`), and multi-touch virtual joystick + Jump/Sprint/Crouch/Slide/Capture + desktop WASD/mouse (`src/game/input/controls.js`).
- **[V3 M2 — Local Chase Loop]** Implemented offline `Practice (BOT)` chase mode with stamina, match timer, capture validation, and Result screen.
- **[V3 M3 & M4 — Node.js + Colyseus Multiplayer (2–4 Players)]** Built `server/src/index.js` and `server/src/rooms/ChaseRoom.js` with 20 Hz simulation tick, unique 6-char room codes, IP rate-limiting, host transfer, 60s reconnect grace, line-of-sight-filtered Chor visibility (masked in Colyseus schema), server-authoritative capture validation, and MySQL 8 persistence (`server/src/persistence/mysql.js`, `migrations/0002_v3_mysql.sql`). Verified 2P, 3P, and 4P online matches in independent Playwright contexts (`56 FPS` on hardware GPU, 0 console/page errors).
- **[V3 M5 — UI & Visual Identity]** Implemented all V3 screens (Home, Create Room, Join Room, Lobby with Copy/Share/Slots, Private Role Reveal, 3D HUD, Pause, Results, How to Play, Settings) in `index.html`, `src/ui/styles/v3.css`, and `src/app/main.js`.
- **[V3 M6 — Capacitor Android Packaging]** Added `@capacitor/android`, configured `capacitor.config.json` (`webDir: dist`), and built `android/app/build/outputs/apk/debug/app-debug.apk` (`4.95 MB`) via Gradle.
- **[V3 M7 — Documentation & Verification]** Updated `README.md`, `OWNER_TODO.md`, `ASSETS.md`, and `FINAL_PROJECT_REPORT.md`.

## Known Bugs / Limitations
- Physical Android device APK-to-browser cross-platform playtest and real-device Android GPU FPS measurement require a physical Android phone connected over USB/Wi-Fi.
- `server/` runs in-memory until `DATABASE_URL` (MySQL 8) is configured in `.env`.
