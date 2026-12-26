# CHOR DHARA V3 — Final Project Report

**Date:** 2026-12-26  
**Scope:** Complete CHOR DHARA V3 real-time 3D multiplayer chase game (browser + Capacitor Android debug APK), built for personal-project local/portable hosting with zero company infrastructure.

---

## 1. Features Implemented
- **Real-Time 3D Third-Person Gameplay**: Three.js (`0.170.0`) WebGL renderer + Rapier 3D (`0.14.0`) WASM capsule physics & collision in a compact 96m × 96m Bhubaneswar-inspired neighbourhood (`src/game/level/bhubaneswar-level.js`).
- **Articulated 3D Characters & Animations**: Custom low-poly Police (blue uniform, cap, generic shield patch) and Chor (red hoodie, mask, sack) with procedural `idle`, `walk`, `run`, `sprint`, `jump`, `fall`, `crouch`, `crouch_walk`, and `slide` animations (`src/game/characters/character-factory.js`).
- **Mobile & Desktop Controls**: Multi-touch virtual joystick (left thumb), camera drag zone (right side), simultaneous Jump/Sprint/Crouch/Slide/Capture buttons, plus desktop WASD/mouse/Space/Shift/C/X/E fallback (`src/game/input/controls.js`).
- **Authoritative Multiplayer (2–4 Players)**: Node.js + Colyseus (`0.16.5`) server (`server/src/rooms/ChaseRoom.js`) running a 20 Hz simulation tick, unique 6-character room codes, IP rate limiting (5 bad attempts/min), host transfer, 60-second reconnect grace, and server-validated capture (`<= 2.35m` + raycast line-of-sight).
- **Chor Coordinate Privacy**: Chor coordinates are masked (`y = -999`, `publicRole = 'hidden'`) in the shared Colyseus schema and sent to Police clients (`chor:sight`) only when `hasLineOfSight(police, chor)` is true.
- **Complete V3 Screens**: Home, Create Room (2/3/4 capacity + private toggle), Join Room, Game Lobby (prominent Room Code, Copy Code, Share Invite, live player slots, Host Start), Private Role Reveal, 3D Gameplay HUD (timer, stamina bar, FPS badge, pause), Settings (sound + Low/Medium/High quality), How to Play, and Match Results + Rematch (Chor rotation).
- **Android APK Packaging**: Capacitor 7 (`@capacitor/android@7.1.0`) configured with `dist/` and compiled into a debug APK.

---

## 2. Architecture & Technology
- **Frontend**: Vanilla HTML, CSS (`src/ui/styles/v3.css`, `public/styles/tokens.css`), Vanilla JS ES modules, Vite `6.2.0`, Three.js `0.170.0`, Rapier 3D `0.14.0`, Colyseus JS `0.16.4`.
- **Backend (`server/`)**: Node.js `v26.4.0`, Express `4.21.2`, Colyseus `0.16.5`, `@colyseus/ws-transport@0.16.2`, `@colyseus/schema@3.0.22`, `mysql2@3.14.0`.
- **Platform Layer**: `src/app/platform.js` adapts browser vs Capacitor Android lifecycle/back-button.

---

## 3. Database Structure
- **MySQL 8 Migration (`migrations/0002_v3_mysql.sql`)**: `players`, `matches`, `match_players`, `match_summary`, and `match_events`.
- **Persistence (`server/src/persistence/mysql.js`)**: Writes match start/end summaries when `DATABASE_URL` is configured; runs cleanly in-memory when `DATABASE_URL` is unset.

---

## 4. Multiplayer Implementation
- `POST /api/rooms/create` generates a unique 6-character code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) and returns a Colyseus seat reservation.
- `POST /api/rooms/join` validates room code, capacity, and `waiting` status with IP rate limiting (`429` after 5 bad attempts/min).
- `ChaseRoom` runs at `20 Hz`, deduplicates `seq`, validates AABB collision & capture line-of-sight, and supports `allowReconnection(client, 60)` without duplicating players.

---

## 5. Unit, Browser & 2/3/4-Player Test Results
- **Unit & Simulation Tests (`npm test`)**: **4 test files, 16/16 tests passed**:
  - `tests/v3-simulation.test.js` (`3/3`): sprint stamina drain, jump/slide, solid building collision, line-of-sight raycast & capture range/LOS validation.
  - `tests/engine.test.js` (`10/10`), `tests/graph-data.test.js` (`2/2`), `tests/smoke.test.js` (`1/1`) — legacy V2 baseline tests also passing.
- **V3 2P / 3P / 4P Online Playwright E2E (`node scripts/verify-v3.mjs`)**:
  - **2P (`RJNDNW`)**: Passed (create, copy code, join, lobby sync, role reveal, 3D + Rapier movement).
  - **3P (`Z4RKE3`)**: Passed.
  - **4P (`QJPCQU`)**: Passed across 375 px mobile and 1280 px desktop contexts with **0 console/page errors** and **0 horizontal scroll** at 375 px.
  - **Practice (BOT) Mode**: Verified at 375 px.
- **Production Vite Build (`npm run build`)**: Built `dist/` cleanly in `2.15s`.

---

## 6. Actual FPS Measurement
- **Desktop Hardware-GPU FPS (4P 1280×800 in headless Edge)**: **56 FPS** (measured via `window.__CHOR_DHARA_V3_FPS__` during `scripts/verify-v3.mjs`).

---

## 7. Android Packaging Results
- **Capacitor Android Platform**: Added (`android/`), synced `dist/`, and built debug APK via Gradle `assembleDebug` (`BUILD SUCCESSFUL in 1m 42s`).
- **Output APK**: `android/app/build/outputs/apk/debug/app-debug.apk` (**4.95 MB**).

---

## 8. Screenshots & Evidence
Captured during `scripts/verify-v3.mjs` and visually inspected:
- `screenshots/v3/home-375px.png`
- `screenshots/v3/lobby-375px.png`
- `screenshots/v3/role-375px.png`
- `screenshots/v3/game-375px.png`
- `screenshots/v3/game-1280px.png`
- `screenshots/v3/bot-practice-375px.png`

---

## 9. Known Bugs & Limitations
1. **Physical Android Device Playtest**: Automated browser tests cannot prove real-device Android WebView GPU FPS, touch ergonomics, or fun-factor; physical device testing is listed in `OWNER_TODO.md`.
2. **MySQL 8 Local Instance**: `DATABASE_URL` is not configured in this environment, so `server/` ran in-memory during verification.
3. **Sleeping Free Hosting**: Do not deploy the Colyseus server to a sleeping free tier for live multiplayer; choose a managed Node.js host with persistent WebSockets when ready.

---

## 10. Exact Instructions to Run the Finished Game
1. Terminal 1 (Authoritative Colyseus Server):
   ```bash
   npm run server
   ```
2. Terminal 2 (Vite Client):
   ```bash
   npm run dev
   ```
3. Open `http://127.0.0.1:5173` on desktop or `http://<YOUR-PC-IPV4>:5173` on phones on the same Wi-Fi.
