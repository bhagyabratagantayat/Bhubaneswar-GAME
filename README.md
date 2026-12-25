# CHOR DHARA — Bhubaneswar

Mobile-first asymmetric hide-and-seek web game (1 Chor vs Police, 2–4 players, 15 rounds) on a 30-spot map of Bhubaneswar.

## Prerequisites
- Node.js 20+
- npm 10+
- Microsoft Edge or Chromium (for Playwright browser/image scripts)

## Local Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Sync `src/core/` to `public/core/` and apply local D1 database migrations:
   ```bash
   npm run sync:core
   npm run db:migrate:local
   ```
3. Start the local Cloudflare Worker + Durable Objects + D1 dev server:
   ```bash
   npm run dev
   ```
   Open `http://127.0.0.1:8787` in your browser (or multiple tabs/devices on localhost).

## Testing & Verification
- **Unit & 1,000-match simulation tests (`M0`/`M1`)**:
  ```bash
  npm test
  ```
- **2D Pass-and-Play browser verification (`M2`, 2/3/4 players at 375 px)**:
  ```bash
  node scripts/verify-m2.mjs
  ```
- **Multiplayer Durable Object, leak, duplicate/late-move & 4-context match (`M3`)**:
  ```bash
  node scripts/verify-m3.mjs
  ```
- **Private photo auth & DEMO card verification (`M4`)**:
  ```bash
  node scripts/verify-m4.mjs
  ```
- **3D city visual & FPS verification (`M5`, 375 px & 1280 px)**:
  ```bash
  node scripts/verify-m5.mjs
  ```
- **D1 history & Rematch Chor rotation E2E (`M6`)**:
  ```bash
  node scripts/verify-m6.mjs
  ```
- **50-room concurrent load test (`M7`)**:
  ```bash
  node scripts/load-test-50-rooms.mjs
  ```

## Importing Real Spot Photos
Until real photos are supplied, the server serves clearly labeled `DEMO PHOTO` SVG cards. To strip EXIF/GPS metadata and compress real photos under 200 KB:
```bash
node scripts/import-photos.mjs <input_dir> <output_dir>
```

## Deploying to Cloudflare
1. Create a production D1 database:
   ```bash
   npx wrangler d1 create chor_dhara_db
   ```
2. Update `database_id` in `wrangler.jsonc` with the returned ID.
3. Apply migrations to remote D1:
   ```bash
   npx wrangler d1 migrations apply chor_dhara_db --remote
   ```
4. Sync core modules and deploy:
   ```bash
   npm run sync:core
   npx wrangler deploy
   ```

## Attribution & Notes
- Map data &copy; OpenStreetMap contributors; vector tiles by OpenFreeMap.
- 30 Bhubaneswar spot coordinates and source IDs are taken from OpenStreetMap.
- Walk, Auto, and Bus edges are game design, not real transit routes.
