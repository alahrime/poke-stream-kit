# Go-live checklist

Follow this on your streaming PC before your first stream with the kit. Parts A and C take about 20 minutes once. Part D takes 2 minutes before every stream.

## A. One-time setup (~15 min)

1. **Install Node.js 20 or newer (the LTS version).** Download it from https://nodejs.org (Windows or macOS installer) and click through the installer. To check it worked, open a terminal (Windows: *PowerShell*; macOS: *Terminal*) and run:
   ```bash
   node --version
   ```
   It should print `v20` or higher.
2. **Get the kit.**
   ```bash
   git clone https://github.com/alahrime/poke-stream-kit
   ```
   ```bash
   cd poke-stream-kit
   ```
3. **Start the server.** No `npm install` is needed.
   ```bash
   npm start
   ```
   Or double-click `start.bat` (Windows), or run `./start.sh` (macOS/Linux). Keep this window open while you stream: closing it stops the overlays.
4. **Open the control panel** in your browser: http://127.0.0.1:7878/control/
5. **Add the overlays to OBS.** In OBS, click **+** under *Sources* → **Browser**. Set the URL and the width/height exactly as below. The control panel's "OBS browser sources" table lists the same URLs and has a **Copy** button for each.

   | Source | URL | Width × Height |
   |---|---|---|
   | scene (all widgets, top-right) | `http://127.0.0.1:7878/overlay/scene` | 1920 × 1080 |
   | background (type-themed backdrop) | `http://127.0.0.1:7878/overlay/background` | 1920 × 1080 |
   | elo | `http://127.0.0.1:7878/overlay/elo` | 360 × 140 |
   | record | `http://127.0.0.1:7878/overlay/record` | 300 × 160 |
   | team | `http://127.0.0.1:7878/overlay/team` | 440 × 200 (440 × 340 for Show 6) |
   | battles (opponents; both teams in Show 6) | `http://127.0.0.1:7878/overlay/battles` | 640 × 1080, or any size you like |
   | boards (bans, picks, anything you name) | `http://127.0.0.1:7878/overlay/boards` | 640 × 480, or any size you like |
   | history (spreadsheet of your latest battles) | `http://127.0.0.1:7878/overlay/history` | 960 × 540, or any size you like |
   | analysis | `http://127.0.0.1:7878/overlay/analysis` | 440 × 420 |
   | spotify | `http://127.0.0.1:7878/overlay/spotify` | 480 × 110 |

   - **Simplest setup (and best on a laptop):** add only `scene`, plus `background` if you want it. `scene` already contains all the widgets. Use the separate sources only if you want to place each widget yourself.
   - Put `background` at the bottom of the source list so it sits behind your game capture.
6. **Leave "Custom CSS" empty** in each Browser source's properties. The overlays are already transparent.
7. **Preview with demo data.** Add `?demo=1` to any overlay URL to see it filled in, for example http://127.0.0.1:7878/overlay/scene?demo=1 . The overlay names in the control panel table open their demo. Use the plain URL (no `?demo=1`) in OBS.

## B. Optional extras

- **Spotify "now playing":** see [SETUP.md §3](SETUP.md#3-spotify-once-per-machine).
- **Control from your phone:** see [SETUP.md §4](SETUP.md#4-control-from-your-phone-optional).

## C. Rehearsal (without going live)

1. In OBS, turn on **Studio Mode**, or click **Start Recording** to record locally. Nothing goes to Twitch.
2. In the control panel, press **Start stream** (at the top).
3. Type your rating in **New rating** and press **Set**. The `elo` overlay updates, with your rank title from 2000 up. The title stays for the season even if your rating drops. Mistyped a rating? Press **Undo**, or **Edit best**. Press **New season** when a season starts.
4. Pick a team: type a name in the search box (e.g. `galarian stun`) and pick from the list, three times. The `team` and `analysis` overlays update. With all three in, `analysis` adds paragon2's simulated win rate and your five biggest threats (above 500 = you win). It assumes standard moves and IVs. Choose your league first.
5. Press **Win** and **Loss** a few times. Watch the `record` overlay. Keyboard shortcuts work when you're not typing in a box: **W** = Win, **L** = Loss, **E** = End set, **Ctrl+Z** (Cmd+Z on Mac) = Undo.
6. Press **End set**, then **Undo**. The set should come back.
   - **Battle tracker:** add Pokémon under **Opponent**, then press **Win** or **Loss**. The team moves into the `battles` overlay with a green or red edge. Only want the score? Skip the opponent and that battle isn't drawn.
   - Click a battle in **Battle log** to fix it. That changes the log, not the score.
   - **Spreadsheet:** press **Spreadsheet** at the top of the control panel for every battle, with filters and a download. **Clear log** empties the tracker but keeps the spreadsheet.
   - Switch to **Show 6** and add 6 to each side. The `team` overlay shows yours and `battles` shows both.
   - **Boards:** under **Boards**, press **Create board** and add Pokémon viewers ask for. They stay in the `boards` overlay until you remove them. **Copy link** gives an OBS link for only that board.
   - To see a full tracker, open http://127.0.0.1:7878/overlay/battles?demo=100 (add `&format=show6` for the 6 + 6 view).
7. Change the team to Pokémon of different types. The `background` and theme colours should change to match.
8. Stop the recording and watch it back.

## D. Pre-stream checklist (2 min, every stream)

- [ ] Server window is open and running (`npm start`).
- [ ] Control panel's dot next to "Stream Control" is **green** (connected).
- [ ] **Start stream** pressed (the button now says **End stream**).
- [ ] Current ELO entered.
- [ ] Format (GO Battle League or Show 6) and team set.
- [ ] Record shows **0 - 0**.
- [ ] Overlay sources are visible in OBS.

## E. After the stream

1. Press **End stream** in the control panel and confirm.
2. Sync saved teams between PCs. Saved teams are in `config/teams.json`, which travels with git. On the PC where you saved teams:
   ```bash
   git add config/teams.json
   ```
   ```bash
   git commit -m "Update saved teams"
   ```
   ```bash
   git push
   ```
   On the other PC:
   ```bash
   git pull
   ```

## F. Troubleshooting

- **A source is blank:** the server isn't running, or the URL has the wrong port. Start it (`npm start`) and check the URL uses `127.0.0.1:7878`. Right-click the source → *Refresh* if needed.
- **Sprites show a Poké Ball outline:** the first sprite download failed because you were offline. It retries after a minute and, once downloaded, works offline.
- **Anything else:** see [SETUP.md → Troubleshooting](SETUP.md#troubleshooting).
