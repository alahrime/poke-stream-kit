# Handoff — poke-stream-kit

_Last updated: 2026-12-24 (go-live docs)_

## Status
v1 is complete and merged into `main` (fast-forward from `feat/v1`).
- 48/48 tests pass (`npm test`). Playwright end-to-end check passed: the control panel pushes live updates to the overlays, there are 0 console errors, and the phone layout has no horizontal scroll.
- Process: Superpowers. The plan had 2 senior reviews, then the finished code had 2 final senior reviews. Every Critical/Important finding was fixed test-first.
- Plan and review outcomes: `docs/plans/2026-11-04-overlay-kit-plan.md`
- The paragon2 kit side (`feat/paragon2`) is also merged into `main` (`git diff main origin/feat/paragon2` is empty).
- First-stream checklist for the streamer: `docs/GO-LIVE.md`.

## paragon2 integration (kit side) — merged into `main`
- New `league.set` op (`great`/`ultra`/`master`, default `great`, undoable). Available from the control panel's Active team panel and as a hotkey (`&league=`). `state.league` is migrated with no version bump.
- The webhook payload now carries `league` and each member's PokeAPI `slug`. The kit accepts optional `winRate`, `threats` and `matrix` (from paragon2's team builder and battle sims), validates them, merges them per team+league, and resolves slugs to sprites.
- The analysis overlay renders the league, weaknesses, win rate, top threats and a 1-shield matchup matrix. The OBS source size is now 440×420.
- 58/58 tests pass. Playwright: the demo overlay and the control panel league picker show 0 console errors and no horizontal scroll at phone width.
- Contract: `docs/INTEGRATIONS.md` § paragon2.

## Team viewer and battle tracker (merged into `main`)
- Design: `docs/superpowers/specs/2026-12-24-team-and-battle-tracker-design.md`; plan beside it in `plans/`.
- State: `mode`, `foes`, `bench` (the other format's team and opponent, swapped by `mode.set`), `battles`. The log has its own SSE topic. Layout maths is in `public/shared/fit.js`.
- Checked in Chromium: 50 layouts (300×200 to 1920×1080, up to 250 teams), and a full walkthrough of both formats. Those scripts used Playwright and are not in the repo.
- All overlays share one live connection through a SharedWorker (`public/shared/live.js`), because browsers allow 6 connections per host. A new SSE topic must be added to its `TOPICS`.
- Next: see Next work.

## paragon2 analysis (merged from `feat/paragon2-builtin`)
- Design: `docs/superpowers/specs/2026-12-24-paragon2-analysis-design.md`. The engine is bundled (`src/integrations/paragon2-engine.mjs`, generated) and runs in a worker thread.
- When paragon2's data changes: `npm run build:paragon2 -- <paragon2>/app`, `npm test`, commit. New forms may need a line in `paragon2-map.js`.

## Battle spreadsheet (merged into `main`)
- Design: `docs/superpowers/specs/2026-12-24-battle-spreadsheet-design.md`. One list, `battles` (up to 10,000); the tracker shows those from `logStart` on, so Clear log only moves that marker.
- The CSV's `=IMAGE()` cells haven't been tried in real Google Sheets or Excel.

## ELO rank title (merged into `main`)
- Design: `docs/superpowers/specs/2026-12-24-elo-rank-design.md`. Follows `elo.best` (season best), so it never drops in a season. Ranks are in `config/config.json`.

## Boards (merged into `main`)
- Design: `docs/superpowers/specs/2026-12-24-boards-design.md`. The streamer fills boards by hand; no Twitch connection, by their choice.
- Sprite style: the streamer chose the animated pixel GIFs (2026-12-24) over HOME art with idle motion and GO art. Don't re-litigate.

## Not yet verified
- A real Spotify OAuth login, which needs the user's Spotify developer app (see docs/SETUP.md §3).
- OBS itself. Overlays were checked in Chromium only.

## Rulings made during v1 (keep unless there's a reason)
- The scene overlay renders all widgets over one SSE connection, not iframes, because of Chrome's 6-connections-per-host limit.
- Undo is global: it also reverts team and ELO ops.
- `/overlay/background` was added for the "theme changes with team" goal.
- The paragon2 webhook uses a hard `Promise.race` timeout as well as an AbortSignal.

## Deferred minors (from final review)
- An overlay keeps a placeholder sprite (failed download) until that Pokémon is re-added or the source is refreshed.
- `decodeURIComponent` on a malformed `%` path returns 500. It should return 404.
- `POST /api/teams/save` with a JSON `null` body returns 500. It should return 400.
- An oversized body destroys the socket. It should return 413.
- `send()` lacks `X-Content-Type-Options: nosniff`.
- Persist has no fsync. `saveJsonAtomic` busy-waits up to 250ms on an EPERM retry.
- Spotify `retry-after: 0` becomes a 30s wait. A failed `saveSecrets` is never retried.
- `migrate` doesn't validate `history[].endedAt` and doesn't handle a newer `version`.
- The SSE bus ignores backpressure.

## Next work (separate sessions)
1. **Minimize / maximize (design with the streamer).** Their vision: many features that can each be minimized, maximized, dragged, dropped and omitted anywhere on the OBS canvas. Moving, resizing and hiding already work because each feature is its own OBS source. Missing: shrinking a feature to a small bar and expanding it again from the control panel.
2. **Twitch Phase 2.** `src/integrations/twitch.js` should use EventSub over WebSocket, publish `alert` on the bus, and map redemptions to ops. See `docs/TWITCH-GROWTH.md`.
3. Pick off the deferred minors above.

## Resume checklist
`git clone`, then `npm test` (expect 111 passing), then `npm start`, then open http://127.0.0.1:7878/control/. Before a first stream, walk through `docs/GO-LIVE.md`.
