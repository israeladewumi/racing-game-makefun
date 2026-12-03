# SUNFALL GP

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/israeladewumi/racing-game-makefun/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/israeladewumi/racing-game-makefun/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Entered in the make.fun [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

A top-down circuit racer at golden hour. Six cars, three laps, two circuits:
Sunset Coast — fast and flowing, with a long start straight under the
gantry, a fast kink, a top-right hairpin that punishes late braking, and
infield S-curves past the pond — and Harbour Loop, tight and technical,
all chicanes and short bursts. Pick your circuit on the title screen.
You start fourth. The field stays close all race: the standings panel
shows live gaps, and the minimap shows exactly where your rivals are.

## How to play

- **Drive** — WASD / arrow keys, or hold the mouse and steer toward the pointer
- **Drift** — hold Shift through corners: the slide charges your nitro
- **Nitro** — Space: spend it on the straights, watch for the blue flame
- **Start** — press the throttle in the last breath before green for a
  PERFECT START (+nitro); jump the lights and you sit out a one-second hold
- **Slipstream** — sit close behind a rival and the air pulls you along
- **Pause** — P or Esc · **Help** — H · **Mute** — M · **Restart** — R ·
  **Circuit** — T on the title screen

Grass is slow, kerbs are grippy, sand is slower still, and the barrier
throws you back with sparks. Brake early for the hairpin — the 150/100/50
boards mark the zone — drift the S-curves to build nitro, slipstream down
the straights, and defend the inside on the final lap. Lap times, best lap,
live positions and gaps are all on the HUD; the finish brings a full
results table with every car's best lap.

Rivals Marlin, Vesper, Solace, Orion and Bracken each run their own pace and
racing line, dodge slower cars, drift the fast corners, recover from spins,
and rubber-band gently so the race is never settled early. Engine note, tyre
skid and countdown beeps are synthesized live with WebAudio — no audio files.

## Run it

Static files, no build step, no network: serve `game/` with any static
server and open `index.html`, or open the file directly in a desktop browser.

Hand in the entry with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Layout

- `game/index.html` — page shell
- `game/src/config.js` — tuning, palette, liveries
- `game/src/track.js` — the circuit spline, racing line, grid
- `game/src/cars.js` — car physics and AI drivers
- `game/src/world.js` — race state: countdown, laps, positions, particles
- `game/src/render.js` — painted circuit layer, camera, cars, effects
- `game/src/hud.js` — HUD, minimap, title and results screens
- `game/src/input.js` / `game/src/audio.js` — controls and synthesized sound
- `game/src/shots.js` — screenshot scenes (`?shot=action|title|finish|drift`)
- `main.ts` — hands the entry in with the vendored make.fun library
