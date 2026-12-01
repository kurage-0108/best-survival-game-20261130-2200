// Gathering: hold E (or the mouse) on a tree, bush or rock. A ring fills, the hatchet bites three
// times with a shake and flying chips, and each full ring adds one to the pack with a "+1 Wood" label.
// Bushes grow their berries back; felled trees regrow from the stump.
import { ITEM_NAMES } from './config.js';
import { burst, floatText } from './particles.js';
import { NODE_KINDS } from './world.js';

/** How far a node may be, edge to edge, and still be worked. */
const REACH = 46;
/** Seconds for a bush to grow back one berry (quicker in rain, slower at night). */
const BERRY_REGROW = 17;
export const TREE_REGROW = 320;
export const ITEM_COLORS = { wood: '#ffdca4', berries: '#ffa2ae', stone: '#e6eaf0', planks: '#ffe3b0', meals: '#ffc988' };
const BITES = {
  tree: [['chip', 6, { colors: ['#f0cf98', '#b98450', '#f7e5bd'], speed: 120, up: 170, size: 3.6, life: 0.8 }, 12], ['leaf', 3, { colors: ['#6aa645', '#8cc45a', '#3f7a34'], speed: 60, up: 10, size: 4, life: 1.6 }, 52], 'chop'],
  rock: [['chip', 6, { colors: ['#c4c9d0', '#8d939b', '#e8ecf0'], speed: 130, up: 150, size: 3, life: 0.7 }, 10], ['spark', 3, { colors: ['#fff2c0', '#ffd27a'], speed: 140, up: 60, size: 1.8, life: 0.35 }, 12], 'stone'],
  bush: [['leaf', 4, { colors: ['#4f8a3d', '#6aa645', '#2f5d2b'], speed: 80, up: 60, size: 3.5, life: 1 }, 14], null, 'rustle'],
};

export const inReach = (k, n) => Math.hypot(n.x - k.x, n.y - k.y) - n.reach - k.r <= REACH;

/** Whether a world point lies on the node's drawn shape (for gathering with the mouse). */
export function pointOnNode(n, x, y) {
  const tree = n.kind === 'tree';
  return Math.hypot(x - n.x, y - (n.y - (tree ? 34 * n.size : 12))) < (tree ? 40 : 27) * n.size;
}

/** The node to work: under `pointer` when given; else the nearest in reach, favouring where the keeper faces. */
export function gatherTarget(game, pointer) {
  const k = game.keeper;
  let best = null;
  let bestScore = Infinity;
  for (const n of game.world.nodes) {
    if (n.left <= 0 || !inReach(k, n)) continue;
    if (pointer) {
      if (pointOnNode(n, pointer.wx, pointer.wy)) return n;
      continue;
    }
    const score = Math.hypot(n.x - k.x, n.y - k.y) - Math.cos(Math.atan2(n.y - k.y, n.x - k.x) - k.aim) * 20;
    if (score < bestScore) [best, bestScore] = [n, score];
  }
  return best;
}

/** Works `target` for one step (or lets the work go when there is none). */
export function updateGathering(game, target, dt) {
  const g = game.gather;
  const k = game.keeper;
  if (!target || !k.alive || g.node !== target) Object.assign(g, { node: k.alive ? target : null, progress: 0, bites: 0 });
  if (!g.node) return;
  g.progress += dt / NODE_KINDS[target.kind].seconds;
  Object.assign(k, { work: 0.5, resting: null, aim: Math.atan2(target.y - 14 - (k.y - 16), target.x - k.x), facing: target.x >= k.x ? 1 : -1 });
  for (const due = Math.min(3, Math.floor(g.progress * 3 + 0.4)); g.bites < due; g.bites += 1) {
    // One bite of the hatchet: a chop, a shake, flying chips or leaves.
    const [first, second, sound] = BITES[target.kind];
    const hx = target.x + (k.x - target.x) * 0.35;
    [k.chop, target.shake] = [0.2, 1];
    burst(game.fx, target.kind === 'bush' ? target.x : hx, target.y - first[3], first[0], first[1], first[2]);
    if (second) burst(game.fx, target.kind === 'tree' ? target.x : hx, target.y - second[3] * (target.kind === 'tree' ? target.size : 1), second[0], second[1], second[2]);
    game.events.push({ type: sound });
  }
  if (g.progress >= 1) {
    harvest(game, target);
    Object.assign(g, { progress: 0, bites: 0 });
  }
}

function harvest(game, n) {
  const item = NODE_KINDS[n.kind].item;
  game.inventory[item] += 1;
  game.stats.gathered += 1;
  game.ui.pulse[item] = 1;
  n.left -= 1;
  // The label rises from just above the progress ring, so the two never cover each other.
  floatText(game.fx, n.x, n.y - (n.kind === 'tree' ? 128 : 84) * n.size, `+1 ${ITEM_NAMES[item]}`, ITEM_COLORS[item], item);
  if (item === 'berries') burst(game.fx, n.x, n.y - 16, 'berry', 3, { colors: ['#e0344f', '#ff6b80'], speed: 70, up: 150, size: 2.6, life: 0.6 });
  game.events.push({ type: 'pickup', item });
  if (n.left > 0) return;
  n.regrow = 0;
  if (n.kind === 'tree') {
    n.solid = 8 * n.size;
    burst(game.fx, n.x, n.y - 50 * n.size, 'leaf', 16, { colors: ['#6aa645', '#8cc45a', '#3f7a34', '#2f5d2b'], speed: 140, up: 40, size: 4.5, life: 1.8 });
    game.events.push({ type: 'fell' });
  } else if (n.kind === 'rock') {
    n.solid = 0;
    burst(game.fx, n.x, n.y - 6, 'dust', 8, { colors: ['rgba(190,186,170,0.7)'], speed: 90, up: 20, size: 7, life: 0.9 });
  }
}

/** Berries come back on their bushes; stumps grow back into trees; shaken nodes settle. */
export function regrow(game, rainy, night, dt) {
  for (const n of game.world.nodes) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 4);
    if (n.left >= n.max || n.kind === 'rock') continue;
    if (n.kind === 'bush') {
      n.regrow += dt * (rainy ? 1.8 : 1) * (night ? 0.3 : 1);
      if (n.regrow >= BERRY_REGROW) [n.regrow, n.left] = [0, n.left + 1];
    } else if (n.left <= 0 && (n.regrow += dt) >= TREE_REGROW) {
      Object.assign(n, { left: n.max, solid: NODE_KINDS.tree.solid * n.size, regrow: 0 });
    }
  }
}
