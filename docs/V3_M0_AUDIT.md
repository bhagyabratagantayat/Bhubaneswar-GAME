# CHOR DHARA V3 — M0 Repository Audit & Migration Plan

**Date:** 2026-12-25  
**Scope:** Transition from V2 (turn-based MapLibre + Cloudflare Durable Objects/D1) to **V3 (real-time third-person 3D chase with Three.js + Rapier 3D + Node.js + Colyseus + Capacitor Android)**, under personal-project hosting rules (no company VPS, database, domain, credentials, or billing).

---

## 1. Environment & Tooling Baseline
- **OS:** Windows
- **Node.js:** `v26.4.0`
- **npm:** `11.17.0`
- **Existing Dependencies (`package.json`):** `vitest@3.2.4`, `wrangler@4.177.0`, `playwright@1.51.1`
- **Existing Scripts:** `sync:core`, `test`, `test:watch`, `dev` (`wrangler dev`), `db:migrate:local`
- **Baseline Verification:** `npm test` passes (`3` test files, `13/13` tests). Local `wrangler dev` server is running and serving HTTP `200`/`304` on port `8787`.

---

## 2. Codebase Classification (V2 Conflicts vs. Reusable Modules)

### A. V2 Turn-Based & Cloudflare-Specific Code (Conflicts with V3 Real-Time Architecture)
These modules implement the V2 turn-based 30-spot graph game and Cloudflare Worker/DO/D1 backend, which V3 replaces:
- `src/core/engine.js`, `src/core/graph.js`, `src/core/bhubaneswar-graph.js` — Turn/round/ticket/photo-round rules and 30-spot graph. (Do not mix into V3 real-time chase.)
- `src/core/config.js` — V2 turn/ticket/DO constants (will be replaced/superseded by V3 `src/game/config/game-config.js` & `server/src/config/`).
- `src/worker.js`, `src/server/room-do.js`, `src/server/demo-photo.js`, `wrangler.jsonc`, `migrations/0001_init.sql` — Cloudflare Worker + Durable Object + D1 persistence (replaced in V3 by standalone Node.js + Colyseus server and optional MySQL 8 persistence).
- `public/js/map2d.js`, `public/js/city3d.js` — MapLibre GL JS + custom Three.js layer tied to OSM vector tiles and graph edges (replaced in V3 by a compact, explorable 3D Bhubaneswar-inspired neighbourhood with Three.js + Rapier 3D physics).
- `public/js/app.js`, `public/js/net.js` — V2 turn-based client controller and custom WS protocol (replaced by V3 `src/app/`, `src/game/`, `src/network/` with Colyseus client).

### B. Reusable Modules & Design Assets (Keep / Adapt for V3)
- `public/styles/tokens.css` — India-inspired midnight navy (`#071326`), saffron (`#FF9933`), green (`#138808`), Police blue (`#2589F4`), Chor red (`#E34B55`) tokens.
- `public/styles.css` — Responsive 375 px mobile-first layout, `100dvh` safe-area rules, tricolour ribbon, room code box, player slot cards, modals.
- `public/js/assets.js` — Reusable SVG Police, Chor, Auto, Bus, and Bhubaneswar dusk temple skyline illustrations for UI screens (Home, Lobby, Role Reveal, Results).
- `public/index.html` — Screen structure (Home, Create Room, Join Room, Lobby with Room Code/Copy/Share, Role Reveal, Pause/Settings, Results, How to Play).
- Security & room utilities to port to `server/`:
  - Cryptographically random room code generation excluding ambiguous characters (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).
  - Nickname sanitization (`sanitizeNickname`) and IP rate-limiting on room creation/join attempts.

---

## 3. Migration Plan (M0 → M7)
1. **M0 (Current — Complete):** Audit repo, document V2 vs V3 split, confirm local Node.js & test baseline, keep existing V2 app intact while scaffolding V3 cleanly.
2. **M1 (Single-Player 3D Controller):** Introduce Vite (`vite`) + Three.js (`three`) + Rapier 3D (`@dimforge/rapier3d-compat`) in a dedicated V3 client structure. Build greybox arena, third-person camera, mobile virtual joystick + multi-touch Jump/Sprint/Crouch/Slide buttons, desktop WASD/mouse fallback, and collision.
3. **M2 (Local Chase Loop):** Local Police/Chor selection, match timer, stamina, capture validation, and result screen (optional clearly labeled `BOT` for local QA only).
4. **M3 (Browser Multiplayer — 2P):** Stand up local `server/` with Node.js + Colyseus (`ChaseRoom.js`), 20 Hz authoritative simulation tick, real room codes, lobby sync, reconnect tokens, and server-validated capture.
5. **M4 (3–4 Player Multiplayer):** Test 3 and 4 independent browser contexts, latency, disconnects/reconnects, duplicate inputs, and speed-hack rejection.
6. **M5 (Compact Bhubaneswar Level & Art):** Build compact 3D Bhubaneswar neighbourhood (main road, alleys, courtyards, park, temple silhouettes, instanced trees/lamps, low-poly characters, Low/Medium/High quality presets).
7. **M6 (Capacitor Android Packaging):** Add `@capacitor/core` + `@capacitor/android` using `dist/` as `webDir`, configure `CapacitorPlatformAdapter`, build debug APK, test APK-to-browser multiplayer.
8. **M7 (Release Candidate):** Full 2P/3P/4P cross-platform QA, real-device FPS/latency measurement, security review, screenshots, and provider-neutral hosting config (`.env.example`).

---

## 4. Hosting, Database & Risk List

### Hosting & Database Plan (Personal Project Only)
- **Local Dev (M0–M5):** Run Vite frontend + Node.js/Colyseus server locally on this PC (`127.0.0.1` / LAN Wi-Fi). Zero hosting cost.
- **Online Testing (Post-M4/M5):** Only after local 3D multiplayer works, evaluate a managed Node.js host with persistent WebSocket support and document free-tier sleep/connection limits before recommending one.
- **Database:** MySQL 8 is optional for M0–M4 (in-memory Colyseus room state + reconnect tokens suffice). Add MySQL 8 schema & persistence for match summaries only when durable history is needed, configured via `DATABASE_URL` / env vars.
- **Strict Boundary:** Zero dependency on any company-owned KVM4 VPS, company database, company domain, company credentials, or company billing account.

### Risks & Mitigations
1. **Rapier WASM + Vite bundling & Android WebView performance:** Test Rapier `@dimforge/rapier3d-compat` early in M1 on both desktop and mobile Chrome; provide Low/Medium/High quality presets and instanced geometry.
2. **Client-server physics divergence:** Keep server authoritative at 20 Hz with simple deterministic kinematic/capsule collision matching the level geometry so client prediction reconciles cleanly without rubber-banding.
3. **Node v26 compatibility with Colyseus / Rapier:** Verify `colyseus` and `@dimforge/rapier3d-compat` install and run cleanly under Node `v26.4.0` at the start of M1/M3.
4. **Sleeping free-tier hosting:** Never rely on sleeping free tiers for uninterrupted live multiplayer; document sleep limits clearly in `OWNER_TODO.md` before any deployment decision.
