# CHOR DHARA — Progress Log

## Done
- **[V3 M0–M7 Baseline]** Completed initial V3 3D Bhubaneswar game, Colyseus server, Capacitor Android APK, and docs.
- **[Baramunda Real-Life Upgrade — Phase 1]** Fetched real OpenStreetMap roads (`93`), buildings (`5`), Bus Stand/parks (`4`), and landmarks (`4`) around Baramunda Bus Stand & Maa Kali Temple Road (`20.2748122, 85.7924945`) into `src/game/level/baramunda-osm.js`.
- **[Baramunda Daylight World — Phase 2]** Upgraded `src/game/engine/world-builder.js` to bright Odisha daylight sky, sunlit asphalt roads with white lane markings, concrete sidewalks, black iron fences, white/red-striped Maa Kali Temple Shikhara, roadside shops with awnings, Baramunda Bus Stand bays with parked Odisha buses, leafy avenue trees, coconut palms, and twin-arm Y-shaped street lamps.
- **[Driveable Vehicles — Phase 3 & 4]** Built White Sedan Car & Green/Yellow Auto-Rickshaw (`src/game/vehicles/vehicle-factory.js`), shared driving physics (`server/src/simulation/vehicle-physics.js`), Colyseus `ChaseRoom` vehicle sync (`vehicle:toggle`), and mobile `DRIVE` / `EXIT` + desktop `F` controls.
- **[Verification & APK — Phase 5 & 6]** Passed `18/18` Vitest unit tests, `2P/3P/4P` online driving + Hold-to-Capture E2E (`57 FPS` hardware GPU, 0 errors), rebuilt `dist/` and `android/app/build/outputs/apk/debug/app-debug.apk`, and pushed all phase-by-phase commits to GitHub `main`.

## Known Bugs / Limitations
- Physical Android device playtest is NOT RUN (requires physical Android hardware; see `OWNER_TODO.md`).
- MySQL 8 `DATABASE_URL` is optional and unset locally (server runs in-memory).
