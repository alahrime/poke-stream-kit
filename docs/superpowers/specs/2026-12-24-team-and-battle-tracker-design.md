# Team viewer and battle tracker: design

_Status: draft, waiting for the streamer's approval_

## Why
Viewers should see at a glance what the streamer is running and what they have been facing. The streamer is new to Twitch and plays while operating this, so entry has to be quick. Items marked **(call)** are the author's choices, not the streamer's.

## Goals
- Two formats, one switch: **GO Battle League** (3 Pokémon) and **Show 6** (6 Pokémon).
- **Team viewer** (the main display, under the streamer's camera): only the streamer's own team.
- **Battle tracker**, its own OBS source:
  - GO Battle League: opponents only, one team of 3 per battle, 100 or more teams.
  - Show 6: both teams for the current match, 6 + 6.
- The streamer can keep using just the score (2-3, 5-0) and ignore the tracker.
- Animated sprites wherever appropriate.
- Responsive: no overflow, overlap or clipping at any source size.

## Not in this piece
Viewer boards (bans and picks), Twitch chat or channel points, ELO rank title, spreadsheet export, reading the game screen. Boards are designed next, separately.

## It fails if
Entering opponents slows the streamer down, a long log makes OBS stutter, or a Win press and the log disagree.

## Approaches considered (long lists)
1. **Shrink, then scroll. Chosen by the streamer.** Works at any size and every team is seen; a small panel cannot show all teams at once.
2. Newest teams only: calm, but hides history.
3. Pages: readable, but viewers wait for a page.

## What the streamer sees and does

### Control panel
- A **GO Battle League / Show 6** switch above the team. Each format remembers its own team, so switching loses nothing. Switching can be undone.
- **Your team**: 3 or 6 slots, using the existing search, Shadow toggle and saved teams. Saved teams belong to a format; the list shows only the current format's. Existing saved teams count as GO Battle League.
- **Opponent**: 3 or 6 slots with the same search and Shadow toggle.
  - GO Battle League: fill it during the battle, then press Win or Loss. That one press updates the score, saves the opponent to the log with the result, and empties the slots. Undo reverses all of it. Blank or partly filled is fine.
  - Show 6: it stays until **New match** clears it. Win and Loss change only the score.
- **Battle log** (GO Battle League), newest first. Each battle can be opened to add or fix its opponents or result, or be removed. **(call)** These corrections change the log only, never the score.
- **(call)** Both formats share one score, with today's limit of 5 battles. Switching format or pressing New match leaves the score alone. If the set is full, Win and Loss are refused, nothing is logged, and the opponent slots stay filled.
- **Clear log** asks first. End set and End stream do not clear it. **(call)**

### Team viewer (`/overlay/team`)
- Shows 3 or 6 animated sprites with name and types.
- Fits the source size: 6 may be one row, 3 × 2, 2 × 3 or one column, whichever gives the biggest sprites. In tight sizes types go first, then names.
- The same 3 or 6 also appear in the combined `scene`; 6 are laid out 3 × 2 there.

### Battle tracker (`/overlay/battles`, suggested size 640 × 1080)
- GO Battle League: opponent teams, newest first, reading left to right. Green edge for a win, red for a loss. The opponent being entered now appears first with a neutral edge.
- Battles with no Pokémon entered are not drawn, so score-only use leaves the tracker hidden. **(call)**
- Show 6: two labelled groups, YOU and OPPONENT, side by side in a wide source and stacked in a tall one. Hidden until either side has a Pokémon.
- `?demo=100` fills it with that many sample teams for sizing in OBS.

## Rules for the builder

### Fitting
- Measure the real source size and pick the column count that gives the largest sprites with every team visible.
- Smallest sprite: 32 px **(call)**. If the list does not fit at 32 px, hold there and scroll.
- Scroll: rest 5 s at the newest, move at about 30 px/s, rest 5 s at the end, fade back to the top. A new battle returns to the top at once. **(call)**
- Re-fit on resize. The list is not rebuilt by unrelated changes such as ELO or score.
- A source narrower than one team at 32 px (about 110 px) is unsupported.

### Sprites
- Animated source: PokeAPI's `other/showdown/<id>.gif`. On 2026-12-24, 1,233 of 1,302 entries had one. Without one, use today's still image, then the placeholder. Cache on disk like stills, and check a file is complete before keeping it.
- The team viewer and Show 6 always animate. The log animates only while it draws 30 sprites or fewer, then uses stills **(call; tune after trying it in OBS)**.

### Data
- Store: format; one team per format; the current opponent per format; the log as `{ id, result, foes, at }`.
- Keep the newest 1,000 battles. **(call)**
- State files from before this change load unchanged: the current team becomes the GO Battle League team, the log starts empty.
- The log is sent to overlays separately from the main state, so an ELO change does not resend it.
- Follow the existing rules: commands through `/api/op`, server-side validation, global Undo, no npm packages.
- Paragon2 is asked only in GO Battle League. In Show 6 the analysis overlay uses the built-in type chart. **(call)**
- Theme colours keep following the streamer's own active team.

## How we know it works
- Unit tests: format switching, Win/Loss with a log entry, undo as one step, corrections, old state files, sprite fallback, and the fitting maths.
- Browser tests at 300 × 200, 440 × 420, 640 × 1080, 1920 × 200 and 1920 × 1080, with 0, 1, 3, 25, 100 and 250 teams, in both formats: nothing overlaps, nothing is clipped, and every team is reached by scrolling.
- The streamer tries it in OBS using the rehearsal in `docs/GO-LIVE.md`.
