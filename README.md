[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/qiu1213888/lantern-hollow-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/qiu1213888/lantern-hollow-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Lantern Hollow

A dusk hedge-maze in three hollows. Pip the firefly is out past bedtime:
gather the sun shards hidden in each maze to light the EXIT gate, then slip
through — three mazes stand between Pip and home.

![Lantern Hollow title](screenshots/1-title.jpg)

## How to play

- **Move** one cell at a time with the arrow keys or WASD (a press mid-glide
  is buffered, so fast turns are never dropped), or **click any cell** and
  Pip walks the shortest open route there.
- Each maze hides **sun shards ◆** in its far corners and dead ends. Collect
  them all and the stone **EXIT gate** lights green; step through to finish
  the level. The chained gate turns you away until every shard is home.
- The **explored map** on the right inks in wherever Pip's lantern has been,
  with an explored percentage — use it to plan the way back.
- The whole run is **timed and step-counted** across all three mazes
  (15×11 Dusk Gate → 21×15 Firefly Thicket → 25×19 Ember Deep), and the
  victory screen keeps your best time of the session.
- **Enter** starts, **R** restarts the level, **M** mutes. All art is drawn
  in code and all sound is synthesised with WebAudio — no assets, no network.

Add `?seed=N` to the URL for a reproducible set of mazes.

## Run it

Any static server over `game/` works; the repo ships one:

```sh
node serve.ts --port 8901
# open http://127.0.0.1:8901/
```

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/styles.css` — page, HUD, explored-map panel
- `game/src/config.js` — levels, palette, tuning
- `game/src/random.js` — seeded RNG (same seed, same mazes)
- `game/src/maze.js` — recursive-backtracker generation, BFS routes, shard hiding
- `game/src/render.js` — canvas art: dusk sky, hedges, gate, Pip, minimap
- `game/src/audio.js` — WebAudio-synthesised effects and evening pad
- `game/src/input.js` — keyboard + click-to-walk
- `game/src/main.js` — game state, rules, screenshot staging, test hook
- `main.ts` — make.fun hand-in program; `vendor/makefun-game.ts` — kit library
