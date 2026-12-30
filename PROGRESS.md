# CHOR DHARA — Progress Log

## Done
- **[V3 M0–M7 Baseline]** Completed initial V3 3D Bhubaneswar game, Colyseus server, Capacitor Android APK, and docs.
- **[Baramunda Real-Life Upgrade — Phase 1]** Fetched real OpenStreetMap roads (`93`), buildings (`5`), Bus Stand/parks (`4`), and landmarks (`4`) around Baramunda Bus Stand & Maa Kali Temple Road (`20.2748122, 85.7924945`) into `src/game/level/baramunda-osm.js`.
- **[Baramunda Daylight World — Phase 2]** Upgraded `src/game/engine/world-builder.js` to bright Odisha daylight sky, sunlit asphalt roads with white lane markings, concrete sidewalks, black iron fences, white/red-striped Maa Kali Temple Shikhara, roadside shops with awnings, Baramunda Bus Stand bays with parked Odisha buses, leafy avenue trees, coconut palms, and twin-arm Y-shaped street lamps.
- **[Driveable Vehicles — Phase 3 & 4]** Built White Sedan Car & Green/Yellow Auto-Rickshaw (`src/game/vehicles/vehicle-factory.js`), shared driving physics (`server/src/simulation/vehicle-physics.js`), Colyseus `ChaseRoom` vehicle sync (`vehicle:toggle`), and mobile `DRIVE` / `EXIT` + desktop `F` controls.
- **[Verification & APK — Phase 5 & 6]** Passed `18/18` Vitest unit tests, `2P/3P/4P` online driving + Hold-to-Capture E2E (`57 FPS` hardware GPU, 0 errors), rebuilt `dist/` and `android/app/build/outputs/apk/debug/app-debug.apk`, and pushed all phase-by-phase commits to GitHub `main`.
- **[Baramunda 3-Zone Corridor — Phase 7]** Upgraded the full 188m Baramunda Corridor matching `MAP.mp4` and Street View references: Zone 1 Travel Shops (`TRIPATHY'S TRAVELS`, `asianbus.in` with stacked `asian PRO/GRAND/MAXX/SMILE/NEO/BIG DADDY` banners, `MAHADEV BUS DAILY SERVICE`, green hedge), Zone 2 Maa Kali Temple (`White & Red-Striped Shikhara`, coconut palms), Zone 3 Baramunda ISBT Terminal (glass curtain wall, canopy, Odia + English fascia, orange barricades, Mo Bus bays), black-and-white checkered curbs, 520-picket black iron fences, driveable Black/Yellow Auto-Rickshaw (`auto_black`), and procedural `CanvasTexture` surfaces (`src/game/engine/textures.js`). Verified `18/18` Vitest tests, `2P/3P/4P` online driving + Hold-to-Capture (`60 FPS` 1280px, `49 FPS` 375px, 0 errors).

## Known Bugs / Limitations
- Physical Android device playtest is NOT RUN (requires physical Android hardware; see `OWNER_TODO.md`).
- MySQL 8 `DATABASE_URL` is optional and unset locally (server runs in-memory).
