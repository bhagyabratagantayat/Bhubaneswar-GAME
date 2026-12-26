# CHOR DHARA V3 — Bhubaneswar 3D City Chase

Real-time third-person 3D multiplayer chase game (1 Chor vs 1–3 Police, 2–4 human players) for mobile browsers, desktop browsers, and Android APK (Capacitor).

## Prerequisites
- Node.js `20+` (tested on `v26.4.0`)
- npm `10+` (tested on `11.17.0`)
- Android Studio / JDK 21+ & Android SDK (for building the Capacitor Android APK)
- Optional: MySQL 8 (for durable match summaries via `DATABASE_URL`)

## Installation & Local Run
1. Install frontend/Capacitor and Colyseus server dependencies:
   ```bash
   npm install
   cd server && npm install && cd ..
   ```
2. Start the Node.js + Colyseus authoritative server (port `2567`):
   ```bash
   npm run server
   ```
3. In a second terminal, start the Vite frontend dev server (port `5173`):
   ```bash
   npm run dev
   ```
4. Open `http://127.0.0.1:5173` on desktop or `http://<YOUR-PC-IPV4>:5173` on phones over the same Wi-Fi.

## Production Browser Build & Tests
- **Unit & Simulation Tests** (`vitest`):
  ```bash
  npm test
  ```
- **2P / 3P / 4P Online E2E + 3D FPS + Mobile/Desktop Screenshots** (`playwright`):
  ```bash
  node scripts/verify-v3.mjs
  ```
- **Vite Production Build** (`dist/`):
  ```bash
  npm run build
  ```

## Android APK (Capacitor)
1. Set `VITE_SERVER_URL=https://<your-node-server>` in `.env.local` for remote/production builds (or `http://<PC-IP>:2567` for local Wi-Fi testing).
2. Build web assets and sync Capacitor:
   ```bash
   npm run build
   npx cap sync android
   ```
3. Build the debug APK (`android/app/build/outputs/apk/debug/app-debug.apk`):
   ```powershell
   cd android
   $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   .\gradlew.bat assembleDebug
   ```

## Optional MySQL 8 Setup
Apply [migrations/0002_v3_mysql.sql](migrations/0002_v3_mysql.sql) to your personal MySQL 8 database and set `DATABASE_URL` in `.env` (see `.env.example`). Without `DATABASE_URL`, the Colyseus server runs cleanly with in-memory match state.

## Hosting Portability
Frontend (`dist/`) and multiplayer backend (`server/`) are completely decoupled and provider-neutral. Deploy `dist/` to any static host and `server/` to any managed Node.js host supporting persistent WebSockets.
