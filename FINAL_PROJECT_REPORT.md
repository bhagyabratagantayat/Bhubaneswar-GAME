# CHOR DHARA — Final Project Report

**Date:** 2026-12-26  
**Scope:** Complete CHOR DHARA real-time 3D multiplayer chase game (browser + Capacitor Android debug APK), built on real OpenStreetMap Bhubaneswar geography under personal-project portable hosting rules.

---

## 1. Features Implemented
- **Real Bhubaneswar Geography (OSM)**: `105` real OpenStreetMap building footprints extruded to 3D (using `osm_height`, `osm_levels * 3.2m`, or deterministic fallback), `73` real road ribbons, and `30` verified landmarks around Raj Mahal / Unit 2 (`20.2622, 85.8371`), chunk-streamed in `120m` sectors with `© OpenStreetMap contributors` attribution (`src/game/level/bhubaneswar-osm.js`, `src/game/level/bhubaneswar-level.js`).
- **Sculpted Articulated Human Characters**: Multi-jointed Police & Chor 3D human models with tapered limbs, cap/shield/belt vs hoodie/beanie/mask/sack, ground contact shadows, floating role nameplates, and smooth `THREE.MathUtils.lerp` animation blending (`src/game/characters/character-factory.js`).
- **Third-Person Physics & Camera Collision**: Rapier 3D (`0.14.0`) WASM capsule physics matching server AABB collision, readable golden-dusk lighting, and analytical raycast camera collision so buildings never block the player's view (`src/game/engine/game-client.js`).
- **Server-Authoritative 1.4s Hold-to-Capture**: Out-of-range `"Move closer to capture"` cue, in-range `"IN RANGE — HOLD TO CAPTURE!"`, `1.4s` hold progress bar (`CAPTURING... XX%`), and server-validated distance (`<= 2.6m`) + raycast line-of-sight (`server/src/rooms/ChaseRoom.js`, `server/src/simulation/capture.js`).
- **Mobile & Desktop Controls**: Multi-touch virtual joystick + camera drag + Jump/Sprint/Crouch/Slide/Capture, Left-Handed layout toggle, and desktop WASD/mouse/Space/Shift/C/X/E (`src/game/input/controls.js`).
- **Multiplayer & Privacy**: 2–4 players via Node.js + Colyseus (`0.16.5`) at 20 Hz, unique 6-character room codes, Copy/Share invite, IP rate limiting, host transfer, 60s reconnect, and Chor coordinate masking in Colyseus Schema (`chor:sight` only when Police has clear line-of-sight).
- **Android APK Packaging**: Capacitor 7 (`@capacitor/android@7.1.0`) synced from `dist/` and compiled into a debug APK.

---

## 2. Architecture & Technology
- **Client**: Vanilla HTML, CSS, ES modules, Vite `6.2.0`, Three.js `0.170.0`, Rapier 3D `0.14.0`, Colyseus JS `0.16.4`, Capacitor `7.1.0`.
- **Server**: Node.js `v26.4.0`, Express `4.21.2`, Colyseus `0.16.5`, `@colyseus/ws-transport@0.16.2`, `@colyseus/schema@3.0.22`, `mysql2@3.14.0`.
- See `ARCHITECTURE.md` for module-by-module breakdown.

---

## 3. Database Structure
- MySQL 8 migration `migrations/0002_v3_mysql.sql` (`players`, `matches`, `match_players`, `match_summary`, `match_events`).
- `server/src/persistence/mysql.js` persists match summaries when `DATABASE_URL` is configured and runs cleanly in-memory when unset.

---

## 4. Test Results (Observed)
- **Unit & Simulation Tests (`npm test`)**: **4/4 test files, 17/17 tests passed**:
  - `tests/v3-simulation.test.js` (`4/4`): real OSM building/road/landmark & spawn clearance, sprint/jump/slide, real OSM building collision, and line-of-sight + capture validation.
  - `tests/engine.test.js` (`10/10`), `tests/graph-data.test.js` (`2/2`), `tests/smoke.test.js` (`1/1`).
- **2P / 3P / 4P Online & Hold-to-Capture E2E (`node scripts/verify-v3.mjs`)**:
  - **2P (`5FTFXB`)**, **3P (`CP2FE8`)**, **4P (`XCCAF9`)** online matches passed across `375 px` mobile & `1280 px` desktop contexts with **0 console/page errors** and **0 horizontal scroll**.
  - **Hold-to-Capture E2E**: Verified `"IN RANGE — HOLD TO CAPTURE!"` -> `"CAPTURING... 14%"` -> `... 92%` -> `"Police Win!"` on Result screen.
- **Hardware-GPU FPS (4P 1280×800 in headless Edge)**: **60 FPS** (`56 FPS` on mobile Practice BOT capture).
- **Production Build (`npm run build`)**: Built `dist/` in `1.75s`.

---

## 5. Android APK Build
- **Status**: Compiled via Gradle `assembleDebug` (`BUILD SUCCESSFUL in 22s`).
- **Output**: `android/app/build/outputs/apk/debug/app-debug.apk` (**4.95 MB**).
- **Physical Device Playtest**: **NOT RUN** (no physical Android phone connected via ADB; APK-to-browser physical-device playtest requires owner hardware).

---

## 6. Screenshots & Evidence
- `screenshots/v3/home-375px.png`
- `screenshots/v3/lobby-375px.png`
- `screenshots/v3/role-375px.png`
- `screenshots/v3/game-375px.png`
- `screenshots/v3/game-1280px.png`
- `screenshots/v3/bot-practice-375px.png`
- `screenshots/v3/result-375px.png`

---

## 7. Known Bugs & Limitations
1. Physical Android device APK-to-browser playtest and real-device mobile GPU FPS are **NOT RUN** (listed in `OWNER_TODO.md`).
2. `DATABASE_URL` (MySQL 8) is not configured locally, so `server/` runs in-memory until configured.
3. Only the Raj Mahal / Unit 2 central Bhubaneswar sector (~440m × 440m) is included in `bhubaneswar-osm.js`.

---

## 8. Exact Instructions to Run
```bash
npm run server   # Terminal 1: Colyseus server on :2567
npm run dev      # Terminal 2: Vite client on :5173
```
Open `http://localhost:5173` on desktop or `http://<YOUR-PC-IPV4>:5173` on phones on the same Wi-Fi.
