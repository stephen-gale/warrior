# Saving

Everything is saved in the browser (`localStorage`). With a GitHub token linked, the same data is also saved to the
repo, so progress survives a cleared browser and moves between devices, a run in progress included.

| What | Browser key | Code |
|---|---|---|
| The character: its name and class (Knight or Archer; a new one is stored as just `{ cls, name }` till first loaded), level, XP, talents, gear worn, bag, run level, rage ability, the upgrade dot | `warrior-character` | `src/ui/profile.ts` |
| The camera: behind him or top-down (Settings → Camera) | `warrior-camera` | `src/main.ts` |
| Camera zoom, 70–160%, more is closer (Settings → Zoom) | `warrior-zoom` | `src/main.ts` |
| Mini map: turns, or north up (Settings → Mini map) | `warrior-mapnorth` | `src/main.ts` |
| The waypoint arrow, on or off (Settings → Waypoint arrow; off by default) | `warrior-guide` | `src/main.ts` |
| Lifetime stats (the character's: Stats → Character) | `warrior-stats` | `src/ui/stats.ts` |
| Account-wide stats: every character's rolled up (counts summed, bests kept), kept after a character is deleted (Stats → Account; first made from every character there is); part of the GitHub save | `warrior-account` | `src/ui/stats.ts` |
| The run in progress (the engine's whole state, run time, greens left behind, and whose run it is: the roster id) | `warrior-run` | `src/ui/runSave.ts` |
| The other characters (each one's character, stats and run in progress): `{ active, chars }` | `warrior-roster` | `src/ui/roster.ts` |
| Save counter, time of the last save and of the last upload | `warrior-save-rev`, `warrior-saved-at`, `warrior-pushed-at` | `src/ui/cloud.ts` |
| GitHub token (this device only, never uploaded) | `warrior-github-token` | `src/ui/github.ts` |
| Sound on or off (this device only) | `warrior-muted` | `src/ui/audio.ts` |

## The run in progress

- Saved when you pause or leave the app, after each quest taken or handed in, each Hearthstone home and each item picked up, and every 10 s of play; cleared
  when the run ends (you fall or exit). Opening the game with a run saved puts you straight back in it, exactly
  where you were (same map, enemies, quests (the givers' and how far along) and health), with the character's talents and gear as they are now,
  playing at once (paused on the pause menu only if something was fighting you). Coming back to the app while it's still
  open in the background is the same: it paused itself on the way out and carries straight on if you're safe.
- **Updates never interrupt a run**: a newer version found while you're in one (on coming back to the app, or now and
  then on a menu) is loaded when you're next on the home screen (or the run ends). A fresh launch always gets the latest.
- The engine's state is plain data, so it's stored as JSON (a test checks a reloaded run plays on exactly the same).
  **Bump `RUN_VERSION` in `src/ui/runSave.ts` when the engine's `State` changes shape**: an older run save is then
  dropped rather than loaded wrong.
- **Whose it is:** a run save names its character (the roster's id) and is only carried on by that character.
- **Two copies of the game open** (an old tab, or the app installed before the move from /warrior/ to /farstead/: they
  share this browser's saves): if the other one switches character, this one is stale and reloads instead of saving its
  run or level over the new character's (an Archer once came back level 17 that way, with the Knight's run).

## GitHub

- **Link a token** in Settings → Cloud save: a fine-grained token with repository access to `stephen-gale/farstead`
  and **Contents: Read and write**. The game checks it can write to the repo before keeping it.
- Saves go to **`progress.json` on the `saves` branch** (created from `main` the first time), one bundle of the three
  saves above plus the save counter. The `saves` branch never deploys.
- **Uploads**: when you pause or leave the app, finish a quest or a run, and a few seconds after the character changes
  (talents, gear, run level); nothing is sent if nothing has changed. Settings → Cloud save also has **Save now**.
  Uploads go one at a time; each write remembers the file's new version (sha), and on a conflict it re-reads and
  retries up to 3 times.
- **Loading**: when the game opens it loads GitHub's copy if that has been saved more times than this device's (the
  save counter, not the clock, decides), then restarts once. **Load from GitHub** (tap twice) replaces this device's
  save. Linking a token when GitHub already has a newer save offers that save rather than overwriting it.
- The service worker never caches GitHub (it only handles the game's own files).

## Characters

The character being played lives in `warrior-character`, `warrior-stats` and `warrior-run`; the others wait in
`warrior-roster`. Home → **Change character** lists them all (level, average item level of what's worn, time played), the one
in play edged in gold. **New character** puts the current one away and starts a level-1; tapping a row swaps to that
character; **Delete character** puts a bin on each row, and a bin asks **Are you sure?** first. Deleting the character
in play brings in the oldest other, or a new level-1 if it was the only one. Each swap reloads the game. The roster is
part of the GitHub save bundle.
