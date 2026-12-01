// Crafting and building: the craft panel (planks from wood, meals cooked at a lit fire), the build
// menu (campfire, torch, wooden wall, hut) with its placement rules, and the fires and torches that
// burn wood over time to hold back the dark.
import { WORLD_H, WORLD_W } from './config.js';
import { ITEM_COLORS } from './gathering.js';
import { burst, floatText } from './particles.js';
import { pondDepth } from './world.js';

export const BUILDS = [
  { id: 'campfire', name: 'Campfire', cost: { wood: 4 }, about: 'Wards off every wraith' },
  { id: 'torch', name: 'Torch', cost: { wood: 2 }, about: 'Keeps shades away' },
  { id: 'wall', name: 'Wooden Wall', cost: { planks: 2 }, about: 'Blocks a wraith\'s path' },
  { id: 'hut', name: 'Hut', cost: { wood: 8, stone: 6 }, about: 'Rest at its door to heal' },
];
export const RECIPES = [
  { id: 'planks', name: 'Planks', cost: { wood: 2 }, gives: 'planks', label: '+1 Plank', about: '2 wood make 1 plank' },
  { id: 'meal', name: 'Cooked Meal', cost: { berries: 3 }, gives: 'meals', label: '+1 Meal', fire: true, about: 'Cook at a lit campfire' },
];
/** Campfire fuel is seconds of burning; the light's radius follows the fuel left. */
export const FIRE = { start: 60, perWood: 28, max: 150, rainBurn: 1.6, sapPerWraith: 0.35, minR: 80, maxR: 270 };
export const TORCH = { start: 100, perWood: 60, max: 160, radius: 122 };
export const HUT_GLOW = 96;
const SHAPES = { campfire: { solid: 16 }, torch: { solid: 6 }, wall: { box: { w: 40, h: 20 } }, hut: { box: { w: 128, h: 66 } } };
const PLACE_REACH = 220;
const GRID = 40;

export const canAfford = (inv, cost) => Object.keys(cost).every((item) => inv[item] >= cost[item]);
export const costText = (cost) => Object.keys(cost).map((item) => `${cost[item]} ${item}`).join(' + ');

/** Says no: a note on screen and a dull click. */
function refuse(game, text) {
  game.ui.note = { text, t: 0 };
  game.events.push({ type: 'deny' });
  return false;
}

export function createBuilding(game, type, x, y) {
  const shape = SHAPES[type];
  const fuel = type === 'campfire' ? FIRE.start : type === 'torch' ? TORCH.start : 0;
  const b = { id: game.nextId++, type, x, y, solid: shape.solid ?? 0, box: shape.box ?? null, fuel, sap: 0, age: 0 };
  game.buildings.push(b);
  return b;
}

/** The base point a building of `type` snaps to for a pointer at (wx, wy): walls to a grid. */
export function snapSpot(type, wx, wy) {
  if (type === 'wall') return { x: Math.round(wx / GRID) * GRID, y: Math.round(wy / GRID) * GRID };
  return { x: Math.round(wx), y: Math.round(wy) + (type === 'hut' ? 34 : 0) };
}

/** Where a building of `type` would stand for a pointer at (wx, wy), and whether it may. */
export function placement(game, type, wx, wy) {
  const { x, y } = snapSpot(type, wx, wy);
  const k = game.keeper;
  let reason = '';
  if (Math.hypot(x - k.x, y - k.y) > PLACE_REACH) reason = 'Too far away: move closer';
  else if (!groundClear(game, type, x, y)) reason = 'Something is in the way';
  return { x, y, valid: reason === '', reason };
}

/** Whether a building of `type` based at (x, y) fits: on dry land, clear of nodes, buildings and the keeper. */
export function groundClear(game, type, x, y) {
  const s = SHAPES[type];
  const r = (s.solid ?? 0) + 6;
  const [x0, y0, x1, y1] = s.box ? [x - s.box.w / 2, y - s.box.h, x + s.box.w / 2, y] : [x - r, y - r, x + r, y + r];
  if (x0 < 30 || y0 < 60 || x1 > WORLD_W - 30 || y1 > WORLD_H - 20) return false;
  for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [x, (y0 + y1) / 2]]) if (pondDepth(game.world.pond, px, py) < 1.06) return false;
  const overlaps = (cx, cy, reach) => (cx - Math.max(x0, Math.min(cx, x1))) ** 2 + (cy - Math.max(y0, Math.min(cy, y1))) ** 2 < reach * reach;
  for (const n of game.world.nodes) if (n.solid > 0 && overlaps(n.x, n.y, n.solid + 4)) return false;
  for (const b of game.buildings) {
    if (b.box ? x0 < b.x + b.box.w / 2 - 1 && x1 > b.x - b.box.w / 2 + 1 && y0 < b.y - 1 && y1 > b.y - b.box.h + 1 : overlaps(b.x, b.y, b.solid + 6)) return false;
  }
  return !overlaps(game.keeper.x, game.keeper.y, game.keeper.r + 2);
}

/** Builds `type` at the pointer if the pack holds its cost and the ground is clear. */
export function tryPlace(game, type, wx, wy) {
  const spec = BUILDS.find((b) => b.id === type);
  if (!canAfford(game.inventory, spec.cost)) return refuse(game, `${spec.name} needs ${costText(spec.cost)}`);
  const spot = placement(game, type, wx, wy);
  if (!spot.valid) return refuse(game, spot.reason);
  for (const item of Object.keys(spec.cost)) game.inventory[item] -= spec.cost[item];
  const b = createBuilding(game, type, spot.x, spot.y);
  burst(game.fx, b.x, b.y - 4, 'dust', 12, { colors: ['rgba(214,196,150,0.8)', 'rgba(190,168,120,0.8)'], speed: 110, up: 30, size: 6, life: 0.8 });
  floatText(game.fx, b.x, b.y - (type === 'hut' ? 120 : 52), `Built ${spec.name}`, '#fff1c9');
  game.stats.built += 1;
  game.events.push({ type: 'build' });
  return true;
}

/** Crafts one of recipe `id`: planks anywhere, a meal only beside a lit campfire. */
export function tryCraft(game, id) {
  const r = RECIPES.find((recipe) => recipe.id === id);
  const inv = game.inventory;
  const k = game.keeper;
  if (!r || !k.alive) return false;
  if (!canAfford(inv, r.cost)) return refuse(game, `${r.name} needs ${costText(r.cost)}`);
  const fire = litFireNear(game, k.x, k.y, 130);
  if (r.fire && !fire) return refuse(game, 'Stand at a lit campfire to cook');
  for (const item of Object.keys(r.cost)) inv[item] -= r.cost[item];
  inv[r.gives] += 1;
  game.ui.pulse[r.gives] = 1;
  floatText(game.fx, k.x, k.y - 52, r.label, ITEM_COLORS[r.gives], r.gives);
  if (r.fire) burst(game.fx, fire.x, fire.y - 20, 'smoke', 5, { colors: ['rgba(236,236,236,0.5)'], speed: 20, up: 40, size: 6, life: 1.2 });
  game.events.push({ type: r.fire ? 'cook' : 'craft' });
  return true;
}

export function litFireNear(game, x, y, within) {
  return game.buildings.find((b) => b.type === 'campfire' && b.fuel > 0 && Math.hypot(b.x - x, b.y - y) < within) ?? null;
}

/** The radius of a building's light this moment (0 when it gives none), with a flicker. */
export function lightRadius(b, time) {
  const flicker = 1 + Math.sin(time * 11 + b.id * 1.7) * 0.022 + Math.sin(time * 6.1 + b.id) * 0.018;
  if (b.type === 'hut') return HUT_GLOW * flicker;
  if (b.fuel <= 0 || b.type === 'wall') return 0;
  if (b.type === 'torch') return TORCH.radius * (0.72 + 0.28 * Math.min(1, b.fuel / 30)) * flicker;
  const f = Math.min(1, b.fuel / 90);
  return (FIRE.minR + (FIRE.maxR - FIRE.minR) * f * (2 - f)) * flicker;
}

/** Burns fuel: rain makes fires hungrier, and each wraith lurking at the rim feeds on the flame. */
export function updateStructures(game, dt) {
  const rain = game.weather.rain;
  const fx = game.fx;
  for (const b of game.buildings) {
    b.age += dt;
    if (b.type === 'torch' && b.fuel > 0) b.fuel = Math.max(0, b.fuel - dt * (1 + rain * 0.6));
    if (b.type !== 'campfire') continue;
    if (b.fuel > 0) {
      b.fuel = Math.max(0, b.fuel - (1 + rain * (FIRE.rainBurn - 1)) * (1 + b.sap * FIRE.sapPerWraith) * dt);
      if (b.fuel === 0) {
        game.ui.note = { text: 'The campfire went out! Press E beside it to relight', t: 0 };
        game.events.push({ type: 'fireout' });
        burst(fx, b.x, b.y - 10, 'smoke', 6, { colors: ['rgba(120,120,120,0.6)'], speed: 20, up: 40, size: 6, life: 1.6 });
      }
      if (fx.rng.next() < dt * 10) burst(fx, b.x + (fx.rng.next() - 0.5) * 14, b.y - 16, 'spark', 1, { colors: ['#ffcf6a', '#ff9a3c'], speed: 30, up: 90, size: 1.7, life: 1.1 });
      if (fx.rng.next() < dt * 2.2) burst(fx, b.x, b.y - 30, 'smoke', 1, { colors: ['rgba(170,165,160,0.35)'], speed: 12, up: 40, size: 5, life: 2.2 });
    }
    b.sapped = b.sap;
    b.sap = 0;
  }
}

/** The fire, torch or hut door E would act on, within reach of the keeper. */
export function interactTarget(game) {
  const k = game.keeper;
  let best = null;
  let bestD = 60;
  for (const b of game.buildings) {
    if (b.type === 'wall') continue;
    const d = b.type === 'hut' ? Math.hypot(b.x - k.x, b.y + 16 - k.y) - 14 : Math.hypot(b.x - k.x, b.y - k.y) - b.solid - k.r;
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best ? { b: best, d: bestD } : null;
}

export function interactLabel(game, b) {
  if (b.type === 'hut') return game.keeper.resting ? 'Stand up' : 'Rest by the hut to heal';
  const what = b.type === 'torch' ? 'torch' : 'fire';
  return b.fuel > 0 ? `Add wood to the ${what} (${Math.ceil(b.fuel)}s left)` : `Relight the ${what} (1 wood)`;
}

/** E at a building: feed a fire or torch one wood, or sit down to rest by the hut. */
export function interact(game, b) {
  const k = game.keeper;
  if (b.type === 'hut') {
    if (k.resting) k.resting = null;
    else {
      Object.assign(k, { resting: b, x: b.x, y: b.y + 18, vx: 0, vy: 0 });
      game.events.push({ type: 'rest' });
    }
    return;
  }
  const spec = b.type === 'campfire' ? FIRE : TORCH;
  if (game.inventory.wood <= 0) return refuse(game, 'You need wood to feed the flame');
  if (b.fuel >= spec.max - 5) {
    game.ui.note = { text: 'It is burning as high as it can', t: 0 };
    return false;
  }
  const relit = b.fuel <= 0;
  game.inventory.wood -= 1;
  b.fuel = Math.min(spec.max, b.fuel + spec.perWood);
  const lift = b.type === 'torch' ? 40 : 14;
  burst(game.fx, b.x, b.y - lift, 'spark', 10, { colors: ['#ffe08a', '#ffab4a'], speed: 90, up: 160, size: 2, life: 0.9 });
  floatText(game.fx, b.x, b.y - lift - 30, relit ? 'Relit!' : `+${spec.perWood}s of fire`, '#ffd48a');
  game.events.push({ type: relit ? 'ignite' : 'stoke' });
  return true;
}
