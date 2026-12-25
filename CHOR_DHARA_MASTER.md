# CHOR DHARA: Master Build Spec (single source of truth)

## 0. How you work
You are the senior software engineer and you own the build. Work through milestones M0 to M7 **without waiting for approval**. Move to the next milestone only when its gate passes. Use sub-agents if your tool supports them.

- Inspect the workspace first; never overwrite existing work blindly.
- Keep `PROGRESS.md` (done, next, decisions, known bugs). If a session ends, resume from it.
- Commit locally after each passed gate. **Do not push or deploy** unless the owner says so.
- Never claim a test passed unless you ran it. Never fake a feature. Label demo data `DEMO`.
- If something needs the owner (account login, keys, real photos, money), use a local or DEMO substitute, list it in `OWNER_TODO.md`, and continue.
- If the same problem fails 3 times, record it, try a simpler design, and continue. If a gate still fails, say so; do not weaken the test.
- If a rule is missing, pick the simplest option, make it configurable, log it under "decisions".

## 1. Product
Mobile-first web game, 2-4 friends, one Thief (Chor) vs Police, on a map of Bhubaneswar. No login, free, about 15 minutes per match. Android (Capacitor) is later and out of scope. No React or Next.js.

## 2. Rules (all numbers live in `config.js`)
- Players: 1 Chor chosen at random by the server. 2 players: 1 police user controls 2 pieces. 3 players: 2 police. 4 players: 3 police.
- 15 rounds. Each round: Chor turn (30 s), then police turn (30 s for the whole team). Each police piece moves at most once per turn.
- A move follows one graph edge of type walk, auto or bus.
- Tickets: Chor 5 auto, 3 bus. Police team shares 5 auto, 3 bus. Walk is free. No refills.
- Start: all on different spots; each police piece at least 3 edges from the Chor.
- Police pieces never share a spot. Chor cannot move onto a police spot.
- Police win when a piece reaches the Chor's spot, or when the Chor has no legal move.
- Chor wins after surviving the police turn of round 15.
- Timeout: unmoved pieces stay. If no police piece can move, skip the police turn.
- Chor sees police positions. Police see the Chor's transport type every round.
- Photo rounds 3, 6, 9, 12, 15: after the Chor's move, before the police turn, police get a photo of the Chor's spot.
- Fake photo: once per match, only on a photo round, sent with the move (`fakePhoto`, `fakeSpotId`). The fake spot must be adjacent to the Chor's new spot and free of police. Police are never told. Timeout sends the real photo.
- Disconnect: police pieces of an absent player skip. Chor absent for 60 s cancels the match with no winner. If the host leaves, another player becomes host.
- Rematch resets everything and rotates the Chor.

## 3. Architecture
- Frontend: HTML, CSS, vanilla JS modules, MapLibre GL JS, Three.js (custom map layer). Pin versions.
- Backend: Cloudflare Workers, one Durable Object per room (WebSocket hibernation, SQLite storage, alarms), D1 for history. Run everything locally with `wrangler dev`.
- `src/core/`: pure rules engine, no DOM or network. The same code serves tests and server.
- Server is authoritative: player, turn, round, piece ownership, edge, tickets, occupancy, deadline. Unique move IDs; duplicates ignored.
- Separate payloads for Chor and police. Police never receive the Chor's position, fake flag, fake spot or photo mapping, including in logs and errors.
- Store the deadline; an alarm enforces it. A timeout must never run twice. Never rely on client timers.
- Photos: private; served only by the Worker after checking token, room, status and round (`run_worker_first`), `Cache-Control: private, no-store`, random IDs.
- D1 tables via migrations: matches (waiting/active/completed/cancelled, winner nullable, cancel reason), match_players, moves (round, side, player, piece, from, to, transport, move type, is_fake_photo, time), player_statistics (unused for now). Retry failed result writes.
- Security: random tokens, one socket per token, Origin check, 8 KB message limit, 5 bad room codes per IP per minute, nickname sanitised.

## 4. Map and content
- OpenStreetMap data, OpenFreeMap tiles, visible attribution.
- 30 spots within one connected area of Bhubaneswar. Take coordinates from OSM; never invent them. Keep the source ID of each.
- Edges are game design, not real bus routes. Say so in the app.
- Check the graph: connected, and valid start positions exist for every player count.
- Never use Google Street View or Google imagery.
- Photos: until the owner supplies real ones, use clearly marked DEMO cards. Provide an import script that strips EXIF/GPS and compresses to under 200 KB.

## 5. Graphics: stylised 3D, not photorealism
GTA-level realism is out of scope. Target a polished low-poly night/dusk city that stays readable.
- Tilted camera with rotate, zoom, follow-my-piece and a top-down toggle.
- Extruded OSM buildings; where height is missing use varied default heights.
- Road hierarchy, water and parks clearly styled.
- Instanced low-poly trees (decorative) and glowing street lamps near spots.
- Distinct animated low-poly characters: police (blue), Chor (red), moving smoothly along the edge. Vehicles shown for auto and bus moves.
- Assets: CC0 only, recorded in `ASSETS.md`; otherwise build from primitives.
- Police clients must never render the Chor.
- Performance: 30 fps on a mid-range Android, "Low quality" toggle, usable map before 3D assets finish loading.

## 6. Screens
Home, create/join, lobby, game, photo popup (zoomable), result with full Chor route (only after the match), reconnect and error states. Large touch targets, no horizontal scroll at 375 px.

## 7. Roadmap and gates
| Milestone | Build | Gate |
|---|---|---|
| M0 | Repo, tooling, PROGRESS.md, printable paper-test kit | Tests run |
| M1 | Rules engine | Unit tests for every rule in section 2; 1,000 random simulated matches with no illegal state |
| M2 | Playable 2D board, one device | Full matches for 2, 3, 4 players |
| M3 | Server, rooms, rejoin, timers | 4 browser contexts finish a match; leak, duplicate, late-move tests pass |
| M4 | Photo system | Unauthorised photo requests fail |
| M5 | 3D graphics | Visual checklist in section 8 passes |
| M6 | D1 history, rematch, errors, polish | End-to-end suite passes |
| M7 | Hardening | Load test of 50 local rooms; README with run and deploy steps |

## 8. Final testing (do it yourself)
Use your browser tool or Playwright. Play complete matches as every role. Take screenshots at 375 px and 1280 px, look at them, and fix what is wrong:
- [ ] Police and Chor characters are visible and distinguishable, not hidden behind buildings
- [ ] Buildings, roads, trees and lamps render with no flicker or floating objects
- [ ] Spots and legal moves are obvious; text is readable
- [ ] Animations follow the correct path
- [ ] No console errors; frame rate measured and reported

A simulated test cannot tell whether the game is fun or runs well on a real phone. Say so in the final report.

## 9. Final report
How to run, what works, test results with numbers, screenshots, known bugs, `OWNER_TODO.md`.
