# Boards: design

Status: reviewed by the streamer 2026-12-24; their one change (no greyed-out bans, only a header) is included.

## Why
Viewers get a visible say in the stream: a Pokémon they ban or pick appears on screen and stays there until the streamer removes it.

## What the streamer decided
- A board is an optional display, separate from the battle tracker.
- An entry stays until the streamer removes it. No timers.
- Nothing connects to Twitch. The streamer sees the request in chat, a redemption or on voice, and adds it in the control panel. OBS shows the result.

## What it does
**Control panel, "Boards" section**
- New board: a header, with "BANS" suggested. Starts switched on and empty. Up to 12 boards.
- Sprites always show in normal colours; the header says what the board means.
- Each board: on/off switch, rename, clear, delete. Clear and delete ask first.
- Add a Pokémon with the same search used for teams, with an optional "requested by" name. Shadow toggle and remove on each entry.
- The same Pokémon can't be added to one board twice (the Shadow version counts as different). Up to 100 entries per board.
- The existing Undo covers every board change.

**OBS**
- `/overlay/boards` shows every board that is switched on, so a board made mid-stream appears without touching OBS.
- `/overlay/boards?id=2` shows only that board, for placing boards separately. The id survives renaming. The panel has a Copy button for each.
- Each board is a titled card: sprite, Pokémon name, and "by <name>" if given. Animated up to 30 sprites, still images beyond that.
- Fits any source size: sprites shrink, then the board slides through pages of whole rows. No overlap or cut-off sprites. Labels drop out when space is tight.
- A board that is off or empty shows nothing.
- `?demo=1` shows sample boards for positioning.

**Behaviour**
- Boards survive a restart. They don't change when switching GO Battle League / Show 6, ending a set, or starting a stream.
- Boards never affect the team, score, theme or battle log, and nothing stops the streamer using a banned Pokémon.
- Not part of the all-in-one `scene` overlay; it is its own source.

## Not included
Chat commands, channel points, voting, timers, enforcing bans. Entries are ordinary commands to the server, so a Twitch link could be added later without rebuilding boards.

## Approaches considered
1. **Streamer adds entries by hand (chosen).** No setup, works on any computer, and nothing unwanted reaches the screen. Cost: a few seconds of typing per request.
2. Kit reads Twitch chat. Hands-free, but needs a connection and spam limits.
3. Streamer.bot or a Twitch login. Adds channel points, at the cost of the most setup.

## How it's built (builder's calls)
- `boards` and `nextBoardId` in the saved state, with older state files upgraded on load. Board ids are never reused, including after Undo.
- Boards get their own update message, sent only when they change, like the battle log. Overlays receive it over the existing shared connection.
- Reuses the Pokémon search and the sprite-fitting code from the team viewer and battle tracker.
- Tests: store rules and upgrade, fitting at every size, and a browser run of the panel and overlay from 300x200 to 1920x1080 with 0 to 100 entries.
