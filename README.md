# Labyrinth of the Ember Key

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/2380802067-glitch/ember-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/2380802067-glitch/ember-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Five shifting mazes. One lantern. Wraiths in the dark.

You are the lantern-keeper, dropped into a procedurally generated labyrinth
where the only light is the one you carry. Somewhere in the stone halls lies
the **Ember Key**; somewhere beyond it, a locked gate; and beyond the gate,
the green **exit portal**. Gems glitter in the dead ends for those who dare
the detour — and wraiths hunt by lantern-light, so every wrong turn costs
time, and a touch costs a heart.

## How to play

- **Move:** WASD / arrow keys, touch-drag, or **click a corridor** and walk
  there automatically (clicking beyond a locked gate walks you to the gate).
- **Goal:** find the Ember Key, unlock its gate, reach the exit portal.
  Later levels have two keys and two gates — each gate wants its own key.
- **Map:** the side map inks in as you walk, charting walls, gems, keys,
  gates and the exit. Press **TAB** for the full-screen map.
- **Wraiths** patrol the far halls and hunt when you come close. They drift
  through locked gates. You have 3 hearts; clearing a level restores one.
- **Score:** gems 100, key 150, gate 250, level 500, plus a speed bonus
  against par time and +300 for sweeping every gem. Finish fast and
  untouched for an **S** grade.
- **P** pause · **R** restart run · **M** sound on/off · **Enter** confirm.
- Five levels of growing mazes (13×9 up to 23×15), more wraiths, tighter
  pars. Every maze is seeded — add `?seed=N` to replay a labyrinth, or
  `?shot=1..4` to stage the screenshot scenes.

## Run it

Static files, no build step, no network requests, no dependencies:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html`.

Hand the entry in (copies `game/` + `screenshots/` to the output directory
and writes `dossier.json` with the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Structure

- `game/index.html` — page shell; `game/src/` holds one module per job:
  `config.js` (levels & palette), `random.js` (seeded RNG), `maze.js`
  (generation, key/gate placement, BFS), `world.js` (run logic: player,
  wraiths, timer, steps, score, map), `render.js` (stone, lantern light,
  HUD, screens), `input.js` (keyboard/mouse/touch), `audio.js`
  (synthesised WebAudio sound, no audio files), `shots.js` (screenshot
  scenes), `main.js` (boot & loop).
- `screenshots/` — four 1280×720 renders of the game's own code.
- `main.ts`, `vendor/makefun-game.ts` — the make.fun hand-in program and
  its dossier library, unchanged from the kit.
- `serve.ts` — tiny local static server for trying the game.

MIT licensed — see [LICENSE](LICENSE).
