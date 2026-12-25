# OWNER_TODO.md

Items requiring owner action (keys, real photos, deployment, or external accounts):

1. **Real Spot Photos (M4)**: Currently using clearly labeled `DEMO` spot cards. Once you capture real photos of the 30 Bhubaneswar spots, run `node scripts/import-photos.mjs <input_dir> <output_dir>` to strip EXIF/GPS and compress them under 200 KB, and wire them into the private photo store.
2. **Cloudflare Deployment (Post-M7)**: `wrangler.jsonc` is configured for local `wrangler dev` with local D1 and Durable Objects. To deploy to production, create a Cloudflare D1 database, update `database_id` in `wrangler.jsonc`, and run `wrangler deploy`.
3. **Real-Device Phone Playtest**: Automated browser tests verify layout at 375 px, functionality, and desktop WebGL FPS, but cannot verify whether the game feels fun or runs smoothly on an actual mid-range Android phone.
