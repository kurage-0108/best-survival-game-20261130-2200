# Lastlight Vale

[![make.fun: best survival game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![make.fun rank: best survival game](https://make.fun/badge/best-survival-game-20261130-2200/kurage-0108/best-survival-game-20261130-2200/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![make.fun reward: best survival game](https://make.fun/badge/best-survival-game-20261130-2200/kurage-0108/best-survival-game-20261130-2200/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

*Gather by day. Build by dusk. Keep the fire alive through the night, for the shadow wraiths fear only the light.*

One keeper, alone in a vale. A 2D top-down survival game for desktop browsers, played with keyboard
and mouse: chop wood, pick berries and break stone by day, craft planks and cook meals, build a
campfire, torches, palisade walls and a hut, then hold the dark back until dawn. Everything you see
and hear is made in code: the art is drawn on a canvas, the sounds are synthesized with WebAudio, and
there are no image, sound or font files, no libraries and no network requests.

| Day: chopping at the pond | Dusk: building the hut |
| --- | --- |
| ![Chopping a tree by the pond, the camp in view](screenshots/1-day.jpg) | ![The build menu open, a hut ghost by the fire](screenshots/2-build.jpg) |
| **Night 3: wraiths at the edge of a dying fire** | **Dawn: Day 2, you survived the night** |
| ![Shades and a horned gloam ring the campfire light](screenshots/3-night.jpg) | ![The dawn banner over the camp in a passing shower](screenshots/4-dawn.jpg) |

## Play

The game is the static folder `game/`. Browsers do not load ES modules from `file://`, so serve it:

```sh
node serve.ts          # then open http://localhost:8080 (Node 22.18 or later)
```

Any static server works as well (for example `python3 -m http.server` inside `game/`).

| Keys | What they do |
| --- | --- |
| WASD or arrows | Move |
| E (hold) | Gather from the tree, bush or rock in reach; feed the fire or a torch; rest at the hut |
| Mouse | Aim; click to swing the hatchet, or hold on a tree, bush or rock to gather it |
| Space | Swing the hatchet |
| B | Build menu: campfire, torch, wooden wall, hut (click a card or 1-4, then click the ground) |
| C | Craft panel: planks, cooked meals (click or 1-2) |
| F | Eat (a meal when you are hungry enough, else a berry); or click the berry or meal slot |
| P or Esc | Pause (Esc first closes an open menu) |
| M | Sound on or off |

## How it plays

- **A day lasts four minutes.** The light, the colour of the land, the sky dial and the stars change
  through dawn, day, dusk and night; the clock shows the hour and the day count. A run starts on day 1
  at 08:00; night falls at 20:00 and lasts until 05:00.
- **Hunger** drains all the time, faster while you work; at zero it drains your **health**. Berries
  give 7, a cooked meal gives 34. Health comes back slowly while you are well fed, and quickly when
  you rest at the hut's door.
- **Gathering:** hold E or the mouse on a tree, bush or rock. A ring fills, the hatchet bites with a
  shake and flying chips, and each full ring adds one to your pack with a "+1 Wood" label. Bushes grow
  berries back (faster in rain); felled trees regrow from their stumps.
- **Crafting and building:** 2 wood make a plank; walls take 2 planks. A campfire takes 4 wood, a torch
  2, a hut 8 wood and 6 stone. A ghost follows the mouse, green where it may stand and red where not.
- **The campfire** burns its wood over time, and its light shrinks as the fuel runs down. Press E
  beside it to add wood. Rain makes it burn faster. Meals can only be cooked beside a lit fire.
- **Wraiths** rise at the dark edges at night and stalk you. **Shades** shun every light; **gloams**,
  from the second night, are bigger and horned and fear only a campfire. A wraith that touches you
  strikes, with a red flash and knockback. Swing the hatchet to knock wraiths back and drive them
  off; a fire stoked high burns away any wraith caught in its light. Wraiths lurking at the rim feed
  on the fire and make it burn faster ("feeding!"), so you must choose between spending wood and
  spending health. Red arrows at the screen's edge warn of wraiths you cannot see yet, and the camera
  leans toward the nearest one.
- **Weather and mood:** passing showers dim the light and ring the pond; fireflies drift out at dusk;
  stars and the moon show in the pond at night; hares hop about the meadow by day.
- **Score:** 10 for every night survived (each dawn shows "Day N — you survived the night"), plus 1
  for every wraith driven off. When your health runs out the run ends with your score and best score.

## How the code is laid out

Plain ES modules under `game/src/`, one job each:

| File | Job |
| --- | --- |
| `main.js` | Boot, canvas sizing and the fixed-step loop; title, play, pause and game-over screens |
| `game.js` | The state of a run and the order the systems advance each step; reads commands |
| `world.js` | Seeded vale: pond, forests, bushes, rocks and tall grass; collision against what is solid |
| `daynight.js` | Clock, day count, light, sky colour, stars; dawn, dusk and nightfall |
| `weather.js` | Rain showers, wind and fireflies |
| `player.js` | The keeper: movement, aim, hatchet swing, health, hunger and eating |
| `gathering.js` | Gathering with progress, bites and yields; berries and trees growing back |
| `building.js` | Build menu and craft recipes, placement rules, fires and torches burning fuel |
| `creatures.js` | Shades and gloams (spawning, light avoidance, attacks, being driven off) and hares |
| `lighting.js` | Light sources and the darkness layer with the lights cut out |
| `camera.js` | Follow, lead, leaning toward danger, shake |
| `render.js` | Composes each frame: ground, depth-sorted objects, dark, glows, rain, HUD |
| `art.js` | Everything drawn: trees, bushes, rocks, grass, keeper, wraiths, hares, buildings, icons |
| `terrain.js` | Ground chunks painted once (grass, flowers, shore, pond) and the pond's live surface |
| `hud.js` | Bars, sky dial and clock, pack, build/craft toolbox, prompts, banners, edge arrows |
| `particles.js` | Chips, leaves, sparks, smoke, wisps and floating labels |
| `screens.js` | Title, pause and game-over screens |
| `audio.js` | Synthesized sound effects and ambience |
| `input.js` | Keyboard and mouse |
| `shots.js` | Staged screenshot scenes (see below) |
| `config.js`, `math.js`, `random.js` | Shared numbers, small helpers, seeded random and noise |

## Screenshots

The four screenshots are real renders of the game's own code in headless Chrome at 1280x720, never
edited. Each scene is staged with the game's own rules by URL parameters that a normal run never
reads: `?shot=day`, `?shot=build`, `?shot=night` and `?shot=dawn`, each with `&seed=1`. The staging
builds the camp with the game's building rules, poses the keeper and the wraiths, then runs a moment
of the real simulation (a held click, a swing, a dawn) before the frame is taken. `?seed=N` alone
fixes the vale's layout; `?debug=1` exposes the run to a test harness.

## Handing in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory
and writes `dossier.json` with the kit's library in `vendor/makefun-game.ts` (unchanged):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT, see [LICENSE](LICENSE). Lastlight Vale's names, art, sounds and code are original to this project.
