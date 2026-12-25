# OWNER_TODO.md

Items requiring owner action or approval (personal project — no company VPS, domain, database, or billing):

1. **Managed Node.js Hosting Selection (Post-M5)**: Once the local 3D game and Colyseus multiplayer pass M5, review managed Node.js hosting options that support persistent WebSockets (checking sleep limits, connection limits, and pricing). Do not purchase any plan without owner approval.
2. **MySQL 8 Database (Optional for Durable Match History)**: Provide a personal MySQL 8 connection string via `.env` (`DATABASE_URL`) when durable match summaries are ready to be enabled.
3. **Physical Android Device Testing (M1, M6, M7)**: Automated tests cannot verify real-device touch feel, Android WebView WebGL FPS, or fun-factor. Physical Android testing will be needed for M1/M6/M7 gates.
4. **Real Spot Photos / Custom 3D GLB Models (Optional)**: Current UI uses original SVG art; V3 3D will use original/CC0 low-poly primitives or GLB models recorded in `ASSETS.md`.
5. **Release APK Signing & Play Store Publishing (Post-M7)**: Debug APK only during development; release signing and publishing require separate owner approval.
