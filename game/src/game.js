// One run: the whole state of the vale and the keeper, and the order the systems advance each fixed
// step (commands, clock, weather, keeper, gathering, wraiths, the hatchet, fires, hares, effects,
// camera). Sounds leave as events for main.js to play.
import { ITEMS, START_HOUR, WORLD_ZOOM } from './config.js';
import { BUILDS, RECIPES, canAfford, costText, interact, interactTarget, tryCraft, tryPlace, updateStructures } from './building.js';
import { createCamera, updateCamera, viewToWorld } from './camera.js';
import { createHares, strikeWraiths, updateHares, updateWraiths } from './creatures.js';
import { isNight, tickClock } from './daynight.js';
import { gatherTarget, regrow, updateGathering } from './gathering.js';
import { hudHit } from './hud.js';
import { gatherLights } from './lighting.js';
import { createEffects, updateEffects } from './particles.js';
import { SWING, createKeeper, eat, startSwing, updateKeeper } from './player.js';
import { createRandom } from './random.js';
import { createWeather, updateWeather } from './weather.js';
import { generateWorld } from './world.js';

export function createGame(seed) {
  const world = generateWorld(seed);
  const rng = createRandom(seed ^ 0x2c1b3c6d);
  return {
    seed, world, rng, time: 0, day: 1, hour: START_HOUR,
    keeper: createKeeper(world.spawn.x, world.spawn.y),
    inventory: Object.fromEntries(ITEMS.map((item) => [item, 0])),
    buildings: [], wraiths: [], hares: createHares(world, rng), lights: [],
    weather: createWeather(), fx: createEffects(seed), camera: createCamera(world.spawn.x, world.spawn.y - 16),
    gather: { node: null, progress: 0, bites: 0, want: null },
    pointer: { x: 640, y: 360, wx: 0, wy: 0, active: false },
    ui: { menu: null, placing: null, note: null, banner: null, pulse: {} },
    stats: { days: 0, driven: 0, gathered: 0, built: 0 },
    view: { cw: 1280, ch: 720, scale: 1, w: 1280, h: 720, zoom: WORLD_ZOOM, ww: 1280 / WORLD_ZOOM, wh: 720 / WORLD_ZOOM, left: 0, top: 0 },
    events: [], nextId: 1, spawnTimer: 5, hitstop: 0,
  };
}

/** Ten points for every night survived, one for every wraith driven off. */
export const scoreOf = (game) => game.stats.days * 10 + game.stats.driven;

export function stepGame(game, input, dt) {
  const m = input.mouse;
  m.idle += dt;
  Object.assign(game.pointer, { x: m.x, y: m.y, active: m.idle < 3 });
  const at = viewToWorld(game, m.x, m.y);
  [game.pointer.wx, game.pointer.wy] = [at.x, at.y];
  if (game.hitstop > 0) {
    game.hitstop = Math.max(0, game.hitstop - dt);
    return;
  }
  commands(game, input);
  const turn = tickClock(game, dt);
  if (turn.dawn) {
    game.stats.days = game.day - 1;
    game.ui.banner = { title: `Day ${game.day}`, sub: 'you survived the night', t: 0, life: 5.5 };
    game.events.push({ type: 'dawn', say: `Day ${game.day}: you survived the night.` });
  }
  if (turn.dusk) {
    game.ui.note = { text: 'Dusk: wraiths rise at 20:00. Stock your fire!', t: 0 };
    game.events.push({ type: 'dusk' });
  }
  if (turn.nightfall) {
    game.ui.banner = { title: 'Night falls', sub: 'keep to the light', t: 0, life: 3.6 };
    game.spawnTimer = 4;
    game.events.push({ type: 'nightfall', say: 'Night falls. Keep to the light.' });
  }
  const night = isNight(game.hour);
  updateWeather(game, dt);
  updateKeeper(game, input, dt);
  updateGathering(game, game.gather.want, dt);
  regrow(game, game.weather.rain > 0.3, night, dt);
  game.lights = gatherLights(game);
  updateWraiths(game, night, game.lights, dt);
  const k = game.keeper;
  if (k.swing > 0 && !k.swingHit && SWING.seconds - k.swing >= SWING.hitAt) {
    k.swingHit = true;
    strikeWraiths(game, k.swingAim);
  }
  updateStructures(game, dt);
  updateHares(game, night, dt);
  updateEffects(game.fx, dt);
  const ui = game.ui;
  if (ui.banner && (ui.banner.t += dt) > ui.banner.life) ui.banner = null;
  if (ui.note && (ui.note.t += dt) > 2.8) ui.note = null;
  for (const item of Object.keys(ui.pulse)) ui.pulse[item] = Math.max(0, ui.pulse[item] - dt * 3);
  updateCamera(game, dt);
}

/** Reads this step's commands: menus, eating, E at a building or a node, the mouse, the swing. */
function commands(game, input) {
  const { ui, keeper: k, pointer: p } = game;
  const m = input.mouse;
  game.gather.want = null;
  if (!k.alive) {
    ui.menu = ui.placing = null;
    return;
  }
  if (input.pressed('KeyB')) toggleMenu(game, 'build');
  if (input.pressed('KeyC')) toggleMenu(game, 'craft');
  if (input.pressed('KeyF')) eat(game);
  if ((input.pressed('Escape') || m.rightPressed) && (ui.menu || ui.placing)) ui.menu = ui.placing = null;
  for (let i = 0; i < 4; i += 1) {
    if (!input.pressed(`Digit${i + 1}`)) continue;
    if (ui.menu === 'build' && BUILDS[i]) pickBuild(game, BUILDS[i]);
    else if (ui.menu === 'craft' && RECIPES[i]) tryCraft(game, RECIPES[i].id);
  }
  // E: whichever is nearer, a building to use (on the press) or a node to gather (while held).
  const use = interactTarget(game);
  const node = gatherTarget(game, null);
  const useFirst = use !== null && use.d <= (node ? Math.hypot(node.x - k.x, node.y - k.y) - node.reach - k.r : Infinity);
  if (input.pressed('KeyE') && useFirst) interact(game, use.b);
  if (input.down('KeyE') && !useFirst && !k.resting) game.gather.want = node;
  // The mouse: the HUD first, then placing a building, then gathering what is under it, else a swing.
  if (m.pressed) {
    const hit = hudHit(game, m.x, m.y);
    if (hit) {
      m.consumed = true;
      if (hit.kind === 'menu') toggleMenu(game, hit.menu);
      else if (hit.kind === 'build') pickBuild(game, BUILDS.find((b) => b.id === hit.id));
      else if (hit.kind === 'craft') tryCraft(game, hit.id);
      else if (hit.kind === 'eat') eat(game, hit.item);
    } else if (ui.placing) {
      m.consumed = true;
      const spec = BUILDS.find((b) => b.id === ui.placing);
      if (tryPlace(game, spec.id, p.wx, p.wy) && !canAfford(game.inventory, spec.cost)) ui.placing = null;
    }
  }
  if (m.down && !m.consumed && !ui.placing) {
    const under = gatherTarget(game, p);
    if (under) game.gather.want = under;
    else startSwing(game, k.aim);
  }
  if (input.pressed('Space')) startSwing(game, k.aim);
}

function toggleMenu(game, menu) {
  game.ui.placing = null;
  game.ui.menu = game.ui.menu === menu ? null : menu;
  game.events.push({ type: 'click' });
}

/** Picks a building to place, if the pack holds what it costs. */
function pickBuild(game, spec) {
  const ok = canAfford(game.inventory, spec.cost);
  if (ok) game.ui.placing = spec.id;
  else game.ui.note = { text: `${spec.name} needs ${costText(spec.cost)}`, t: 0 };
  game.events.push({ type: ok ? 'click' : 'deny' });
}
