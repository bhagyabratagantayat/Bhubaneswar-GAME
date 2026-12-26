# CHOR DHARA — System Architecture

## Overview
CHOR DHARA is a real-time third-person 3D multiplayer chase game built on a single shared Vanilla JavaScript ES-module client (for mobile/desktop browsers and Capacitor Android) paired with an authoritative Node.js + Colyseus multiplayer server.

## Client (`src/`)
- **Entry & Navigation (`src/app/main.js`, `index.html`, `src/ui/styles/v3.css`)**: Manages Home, Create Room, Join Room, Lobby, Private Role Reveal, 3D Gameplay HUD, Pause/Settings (including Left-Handed layout & Low/Medium/High quality), Match Results, and How to Play.
- **Platform Adapter (`src/app/platform.js`)**: Adapts browser vs Capacitor Android lifecycle, hardware back button, and haptics.
- **3D Engine (`src/game/engine/game-client.js`, `world-builder.js`)**: Three.js (`0.170.0`) WebGL renderer with chunk-streamed (`120m` sectors) OpenStreetMap Bhubaneswar buildings (`ExtrudeGeometry`), road ribbons, instanced trees/lamps, golden-dusk lighting, and analytical camera-collision raycasting.
- **Characters (`src/game/characters/character-factory.js`)**: Sculpted, multi-jointed Police & Chor human models with smooth `lerp` joint blending (`idle`, `walk`, `run`, `sprint`, `jump`, `fall`, `crouch`, `crouch_walk`, `slide`), ground contact shadows, and nameplates.
- **Physics (`src/game/physics/rapier-world.js`)**: Rapier 3D (`0.14.0`) WASM `KinematicCharacterController` with capsule collision against all OSM building AABBs.
- **Controls (`src/game/input/controls.js`)**: Pointer-ID-tracked multi-touch virtual joystick + camera drag zone + Jump/Sprint/Crouch/Slide/Hold-to-Capture + desktop WASD/mouse fallback.

## Shared Geographic & Game Data (`src/game/level/`, `src/game/config/`)
- **Projection (`bhubaneswar-osm.js`)**: Equirectangular conversion centered on Raj Mahal / Unit 2 (`20.2622, 85.8371`), `1 unit = 1 meter`, retaining OSM source IDs (`105` buildings, `73` roads, `30` landmarks) with `© OpenStreetMap contributors` attribution.
- **Config (`game-config.js`)**: Single source of truth for speeds, stamina, `CAPTURE_RANGE_METERS: 2.6`, `CAPTURE_HOLD_MS: 1400`, `TICK_RATE_HZ: 20`.

## Server (`server/src/`)
- **HTTP & Matchmaker (`server/src/index.js`)**: Express API (`/api/health`, `/api/rooms/create`, `/api/rooms/join`) with IP rate limiting (5 bad attempts/min) and Colyseus WebSocket transport.
- **Authoritative Room (`server/src/rooms/ChaseRoom.js`)**: 20 Hz simulation tick, AABB collision (`collision.js`), kinematic movement (`movement.js`), Hold-to-Capture range + line-of-sight validation (`capture.js`), Chor coordinate masking in Colyseus Schema (`chor:sight` only when `hasLineOfSight` is true), host transfer, and 60s reconnect grace.
- **Persistence (`server/src/persistence/mysql.js`, `migrations/0002_v3_mysql.sql`)**: Optional MySQL 8 match summary persistence via `DATABASE_URL`.
