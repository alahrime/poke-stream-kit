# ELO rank title: design

Status: approved by the streamer 2026-12-24 ("Keep it like the game").

**Why:** viewers see the streamer's rank next to the rating, and it updates by itself when the new rating is entered between sets.

## Behaviour
- The title sits in the existing ELO card, in its own source and in `scene`. Nothing to add or resize in OBS.
- It follows the **season best** rating, so it never drops during a season, as in the game.
- Defaults: Ace 2000, Veteran 2500, Expert 2750, Legend 3000. Below the first one, no title: ranks 1-20 depend on battles and wins, not rating.
- Reaching a higher rank plays a short animation. Loading the page or moving down doesn't.
- Names and ratings live under `ranks` in `config/config.json`; an empty list turns titles off.

**Control panel (ELO):** shows the title and season best. **Edit best** corrects it after a mistyped rating; it can't be set below the current rating. **New season** asks first, then clears the rating and the season best. Undo covers all of it.

**If a season starts mid-stream:** "today" counts from the first rating entered afterwards.

## Approaches
1. **Remember the season best (chosen).** Matches the game; needs a reset each season.
2. Follow the current rating. Nothing to reset, but disagrees with the game after a drop.
3. Pick the title by hand. Always right, but one more thing to do between sets.

## Builder's calls
- State keeps `elo.best`; the title is worked out when sending to overlays, so changing the settings applies after a restart without touching saved data. Older state files take the current rating as the best.
- Not included: progress to the next rank, ranks 1-20, rank icons from the game.
