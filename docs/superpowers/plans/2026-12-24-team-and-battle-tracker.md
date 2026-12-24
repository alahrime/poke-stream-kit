# Team viewer and battle tracker: implementation plan

> **For agentic workers:** execute with superpowers:executing-plans (inline; the streamer said "Approve and build").

**Goal:** 3- and 6-Pokémon formats, an opponent battle tracker that fits any OBS source size, and animated sprites.

**Architecture:** the store gains a format, an opponent draft and a battle log; the log is published on its own SSE topic. Fitting maths is a pure module; overlays apply it to the measured source size.

**Tech stack:** Node 22 built-ins, plain ES modules, `node:test`, Playwright for browser checks (not a repo dependency).

**Spec:** `docs/superpowers/specs/2026-12-24-team-and-battle-tracker-design.md`

## Global constraints
- No npm dependencies. Commands via `/api/op`, server-validated, global Undo.
- Smallest log sprite 32 px. Scroll: rest 5 s, 30 px/s, rest 5 s, fade to top. Animate the log at 30 sprites or fewer. Keep 1,000 battles.
- Old state files and saved teams load unchanged (as GO Battle League).

## Review focus
1. Two devices editing at once, or Undo while a battle is open for editing: the editor closes or follows, never edits the wrong battle.
2. Switching to GO Battle League with 6 Pokémon in Show 6: neither team is lost or truncated.
3. Offline first run: animated sprites fall back and are not cached as permanently missing.
4. Win pressed on a full set: no log entry, opponent slots kept.
5. ELO or score changes while the log scrolls: the scroll does not jump.

## Interfaces
- `store.js`: `FORMATS = { gbl: 3, show6: 6 }`; `parseMembers(members, ctx, max = 3)`; state adds `mode`, `foes: Member[]`, `bench: { team, foes }` (the other format's, swapped by `mode.set`), `battles: { id, result: 'W'|'L', foes, at }[]` (oldest first, treated as immutable), `nextBattleId`.
- Ops: `mode.set {mode}`, `foes.set {members}`, `battle.update {id, foes?, result?}`, `battle.remove {id}`, `battles.clear`.
- `view.js`: `buildView` omits `battles` and `bench`, adds `foesView`; `buildBattles(state, dex) -> { battles: [{ id, result, foes: [{ id, name, shadow }] }] }`, published as topic `battles` only when `state.battles` changes identity.
- `sprites.js`: `getAnimated(id)`; route `/sprite/:id?anim=1`.
- `public/shared/fit.js`: `fitTeams({ n, w, h }) -> { cols, rows, size, scroll }`, `fitMons({ n, w, h, cols?, max? }) -> { cols, rows, size, level: 'full'|'name'|'bare' }`.
- Saved teams: `{ name, mode?, members }`, unique per name + mode; save and delete take `mode` (default `gbl`).

## Tasks
Each: failing test, run it, implement, `npm test`, commit.
- [x] **1. Store** (`src/server/store.js`, `test/formats.test.js`): formats, draft, log, corrections, undo, migration, 1,000 cap, full-set refusal.
- [x] **2. Server wiring** (`view.js`, `app.js`, `sprites.js`): `battles` topic, saved-team formats, paragon2 only in `gbl`, animated sprite route with fallback.
- [x] **3. Fitting** (`public/shared/fit.js`, `test/fit.test.js`): for every size in the spec and n up to 1,000, the computed grid stays inside the box or reports `scroll`.
- [x] **4. Overlays** (`public/shared/mons.js`, `battles.js`, `overlay.js`, `overlay.css`, `public/overlays/battles.html`): responsive team viewer, tracker, demo mode.
- [x] **5. Control panel** (`public/control/*`, new `picker.js`): format switch, opponent picker, battle log and editing, New match, per-format saved teams.
- [x] **6. Browser checks and docs**: Playwright matrix from the spec; `GO-LIVE.md`, `INTEGRATIONS.md`, `HANDOFF.md`, `README.md`, `CLAUDE.md`.
