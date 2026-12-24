# Battle spreadsheet: design

Status: draft, waiting for the streamer's approval.

## Why
A table of every GO Battle League battle that fills itself in, with sprites, for looking back at battles and optionally showing on stream. (The purpose is the builder's reading; the streamer hasn't corrected it.)

## What the streamer decided
- Built into the kit, not Google Sheets. No login, works offline.
- Fills in automatically from the battle tracker, with sprites.

## What it does
**Recording.** Pressing Win or Loss also saves the streamer's team, league and last entered rating with the battle. Battles logged before this update show blanks there. Score-only battles get a row with no opponent.

**Spreadsheet page (`/history`, linked from the control panel)**
- Columns: number, date and time, league, my team, opponent, result, ELO. Newest first; new rows appear without a refresh.
- Filters: league, win/loss, and a Pokémon on either side. The top line shows wins, losses and win rate for the rows that match.
- 50 rows at a time, with "Show more". Animated sprites for the first rows, still images after that.
- Read-only. Corrections are made in the control panel's Battle log and show up here; Undo works as usual.

**On stream (`/overlay/history`, optional source, suggested 960x540)**
- The newest battles as a table with both teams, as many whole rows as fit the source. Narrow sources drop date, then league, then ELO. Nothing overlaps or is cut off. Not part of `scene`.

**Download.** A CSV of the filtered rows for Google Sheets or Excel: Pokémon names, plus picture formulas (`=IMAGE(...)`) that show still sprites where the app supports them.

**Clearing**
- "Clear log" empties the tracker overlay and the Battle log panel but keeps the spreadsheet.
- Removing one battle removes it from both.
- The spreadsheet page has its own "Delete all", which asks first. Undo restores it.

**Limits.** Keeps the newest 10,000 battles; the tracker still shows up to 1,000. Lives in `data/` on one computer and doesn't travel with git; the download is the backup.

## Not included
Show 6 matches, custom columns or formulas, charts, notes, importing, syncing between computers, editing battles after Clear log.

## Approaches
1. **One list, with a marker for where the tracker starts (chosen).** Corrections and Undo apply to both views with no copying. Clear log just moves the marker.
2. A separate history file. Independent, but every correction and Undo has to be repeated in it, and the two can drift apart.
3. Only the download. Smallest, but doesn't fill itself in on screen.

## Builder's calls
- The tracker's update message carries only what the tracker shows, so a long history doesn't slow the overlays. The page asks for its rows separately and refreshes when battles change.
- Older saved data loads unchanged, with the new fields blank.
- CSV text is escaped so names can't act as formulas; only the picture columns are formulas.
- Tests: recording, upgrade, clearing, limits, filters and CSV; a browser run of the page, and the overlay from 300x200 to 1920x1080 with 0 to 10,000 battles.
