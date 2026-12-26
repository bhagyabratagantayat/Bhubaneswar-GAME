# OWNER_TODO.md

Only genuine external requirements (personal project — no company VPS, domain, database, or billing):

1. **Physical Android Device Testing**: Install `android/app/build/outputs/apk/debug/app-debug.apk` on a physical Android phone to verify real-device touch feel, Android WebView WebGL FPS, and APK-to-browser multiplayer over Wi-Fi.
2. **Managed Node.js Hosting Selection**: When ready for internet play, choose a managed Node.js host that supports persistent WebSockets (checking sleep/idle limits and pricing). Set `VITE_SERVER_URL` in `.env.local` before building `dist/` and syncing Capacitor.
3. **Optional MySQL 8 Database**: Create a personal MySQL 8 database, run `migrations/0002_v3_mysql.sql`, and set `DATABASE_URL` in `.env` to enable durable match summaries.
4. **Release APK Signing & Play Store Publishing**: Only debug APK is built locally; release keystore signing and store publishing require owner approval.
