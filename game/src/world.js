// The vale itself: a seeded layout of meadow, forest, a pond, berry bushes, rocks and tall grass,
// and the solid-ground rules every walker obeys (wraiths drift over water and plants, not walls).
import { WORLD_H, WORLD_W } from './config.js';
import { clamp } from './math.js';
import { createNoise, createRandom } from './random.js';

/** What each kind of resource node yields, how long one unit takes and how much one holds. */
export const NODE_KINDS = {
  tree: { item: 'wood', seconds: 1.1, verb: 'Chop tree', min: 3, max: 5, solid: 11, reach: 14 },
  bush: { item: 'berries', seconds: 0.7, verb: 'Pick berries', min: 3, max: 5, solid: 14, reach: 20 },
  rock: { item: 'stone', seconds: 1.45, verb: 'Break rock', min: 2, max: 4, solid: 17, reach: 20 },
};
/** The open ground kept around the keeper's first step. */
const CLEARING = 190;

export function generateWorld(seed) {
  const rng = createRandom(seed);
  const noise = createNoise(seed ^ 0x5bd1e995);
  const spawn = { x: WORLD_W * 0.5 + rng.range(-120, 120), y: WORLD_H * 0.52 + rng.range(-80, 80) };
  const world = { seed, spawn, noise, pond: makePond(rng, spawn), nodes: [], tufts: [] };
  // Thresholds by rank, so every seed grows the same share of deep forest, forest edge and stone.
  const forest = [];
  const stone = [];
  for (let y = 40; y < WORLD_H; y += 80) {
    for (let x = 40; x < WORLD_W; x += 80) {
      forest.push(rawForest(noise, x, y));
      stone.push(rawStone(noise, x, y));
    }
  }
  const rank = (list, q) => list.sort((a, b) => a - b)[Math.floor(list.length * q)];
  world.forest = { edge: rank(forest, 0.58), deep: rank(forest, 0.72) };
  world.stony = rank(stone, 0.82);
  scatterResources(world, rng);
  return world;
}

const rawForest = (noise, x, y) => noise.fbm(x / 560, y / 560, 3);
const rawStone = (noise, x, y) => noise.fbm(x / 430 + 31.7, y / 430 - 12.1, 2);

/** How wooded a point is: 0 open meadow, 1 the forest's edge, 2 deep forest and beyond. */
export function forestAt(world, x, y) {
  const f = rawForest(world.noise, x, y);
  const { edge, deep } = world.forest;
  return f < edge ? Math.max(0, 1 - (edge - f) / (edge - 0.3)) : 1 + (f - edge) / (deep - edge);
}

function makePond(rng, spawn) {
  const angle = rng.range(0, Math.PI * 2);
  const reach = rng.range(540, 640);
  const x = clamp(spawn.x + Math.cos(angle) * reach, 520, WORLD_W - 520);
  const y = clamp(spawn.y + Math.sin(angle) * reach * 0.75, 440, WORLD_H - 440);
  const waves = [0, 1, 2].map(() => ({ k: rng.int(2, 5), a: rng.range(0.05, 0.12), p: rng.range(0, Math.PI * 2) }));
  const pond = { x, y, rx: rng.range(240, 290), ry: rng.range(150, 185), waves, outline: [] };
  for (let i = 0; i < 80; i += 1) {
    const t = (i / 80) * Math.PI * 2;
    const f = pondScale(pond, t);
    pond.outline.push([x + Math.cos(t) * pond.rx * f, y + Math.sin(t) * pond.ry * f]);
  }
  return pond;
}

function pondScale(pond, theta) {
  return pond.waves.reduce((f, w) => f + Math.sin(theta * w.k + w.p) * w.a, 1);
}

/** How deep into the pond a point is: below 1 is water, 0 the middle, above 1 dry land. */
export function pondDepth(pond, x, y) {
  const dx = (x - pond.x) / pond.rx;
  const dy = (y - pond.y) / pond.ry;
  return Math.hypot(dx, dy) / pondScale(pond, Math.atan2(dy, dx));
}

function scatterResources(world, rng) {
  const { spawn, pond } = world;
  const taken = [];
  const add = (kind, x, y, room) => {
    if (x < 70 || y < 100 || x > WORLD_W - 70 || y > WORLD_H - 50) return false;
    if (pondDepth(pond, x, y) < 1.22 || Math.hypot(x - spawn.x, y - spawn.y) < CLEARING) return false;
    for (const [tx, ty, tr] of taken) if ((tx - x) ** 2 + (ty - y) ** 2 < (tr + room) ** 2) return false;
    taken.push([x, y, room]);
    world.nodes.push(makeNode(world, rng, kind, x, y));
    return true;
  };
  // A few of each within the keeper's first steps, so day one starts with everything in reach.
  for (const [kind, d] of [['tree', 235], ['tree', 280], ['bush', 250], ['rock', 300], ['tree', 330], ['bush', 340], ['rock', 380], ['tree', 400]]) {
    for (let tries = 0; tries < 40; tries += 1) {
      const a = rng.range(0, Math.PI * 2);
      if (add(kind, spawn.x + Math.cos(a) * d, spawn.y + Math.sin(a) * d * 0.8, kind === 'tree' ? 34 : 28)) break;
    }
  }
  // Jittered grids: dense forest and lone meadow trees, berry bushes along forest edges, rocks in stony ground.
  const sprinkle = (x0, y0, step, kind, room, chance) => {
    for (let gy = y0; gy < WORLD_H; gy += step) {
      for (let gx = x0; gx < WORLD_W; gx += step) {
        const x = gx + rng.range(0, step);
        const y = gy + rng.range(0, step);
        if (rng.next() < chance(x, y)) add(kind, x, y, room);
      }
    }
  };
  sprinkle(30, 40, 62, 'tree', 30, (x, y) => {
    const f = forestAt(world, x, y);
    return f >= 2 ? 0.86 : f >= 1 ? 0.34 : 0.035;
  });
  sprinkle(60, 60, 115, 'bush', 28, (x, y) => {
    const f = forestAt(world, x, y);
    return f > 0.6 && f < 1.9 ? 0.62 : 0.06;
  });
  sprinkle(60, 60, 120, 'rock', 32, (x, y) => (rawStone(world.noise, x, y) > world.stony ? 0.6 : 0.07));
  // Tall grass in the open meadow: it sways and parts, and never blocks.
  for (let i = 0; i < 1000; i += 1) {
    const x = rng.range(40, WORLD_W - 40);
    const y = rng.range(60, WORLD_H - 30);
    if (forestAt(world, x, y) > 1.3 || pondDepth(pond, x, y) < 1.16) continue;
    world.tufts.push({ x, y, size: rng.range(0.75, 1.3), phase: rng.range(0, Math.PI * 2), hue: rng.next() });
  }
}

function makeNode(world, rng, kind, x, y) {
  const spec = NODE_KINDS[kind];
  const amount = rng.int(spec.min, spec.max);
  const size = rng.range(0.88, 1.18);
  const node = { id: world.nodes.length, kind, x, y, size, left: amount, max: amount, variant: 0, hue: rng.next(), shake: 0, regrow: 0, solid: spec.solid * size, reach: spec.reach * size };
  if (kind === 'tree') node.variant = forestAt(world, x, y) > 2 && rng.next() < 0.55 ? 1 : 0;
  else if (kind === 'rock') node.variant = rng.int(0, 2);
  return node;
}

/**
 * Moves a walker of radius r out of everything solid. Ghosts (wraiths) float over water and
 * through plants and stone, but walls, huts and fires still stop them.
 */
export function resolveSolids(game, body, r, ghost) {
  if (!ghost) {
    const pond = game.world.pond;
    const edge = 1 + r / pond.ry;
    const d = pondDepth(pond, body.x, body.y);
    if (d < edge) {
      const s = edge / Math.max(d, 0.05);
      body.x = pond.x + (body.x - pond.x) * s;
      body.y = pond.y + (body.y - pond.y) * s;
    }
    for (const n of game.world.nodes) if (n.solid > 0) pushFrom(body, n.x, n.y, n.x, n.y, n.solid + r);
  }
  for (const b of game.buildings) {
    if (b.box) pushFrom(body, b.x - b.box.w / 2, b.y - b.box.h, b.x + b.box.w / 2, b.y, r);
    else if (b.solid > 0) pushFrom(body, b.x, b.y, b.x, b.y, b.solid + r);
  }
  body.x = clamp(body.x, 24, WORLD_W - 24);
  body.y = clamp(body.y, 44, WORLD_H - 16);
}

/** Pushes a body to at least `r` from the box (x0, y0)-(x1, y1); a point box is a circle. */
function pushFrom(body, x0, y0, x1, y1, r) {
  const nx = clamp(body.x, x0, x1);
  const ny = clamp(body.y, y0, y1);
  const dx = body.x - nx;
  const dy = body.y - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    body.x = nx + (dx / d) * r;
    body.y = ny + (dy / d) * r;
    return;
  }
  // The centre is inside the box: leave by the nearest side.
  const exits = [body.x - x0, x1 - body.x, body.y - y0, y1 - body.y];
  const side = exits.indexOf(Math.min(...exits));
  if (side === 0) body.x = x0 - r;
  else if (side === 1) body.x = x1 + r;
  else if (side === 2) body.y = y0 - r;
  else body.y = y1 + r;
}
