// The screenshot scenes behind ?shot=day|build|night|dawn (with &seed=N). Each grows the seeded vale,
// builds a camp with the game's own building rules, poses the keeper and the wraiths, then runs a
// moment of the real simulation (a held click, a swing, a dawn) so every effect in the frame is the
// game's own. Only staging reads these parameters; a normal run never comes here.
import { STEP } from './config.js';
import { createBuilding, groundClear, snapSpot } from './building.js';
import { snapCamera, worldToView } from './camera.js';
import { spawnWraith } from './creatures.js';
import { timeFor } from './daynight.js';
import { stepGame } from './game.js';
import { startSwing } from './player.js';

/** Runs the real simulation for `seconds`, a scripted mouse held on world point `target`. */
function play(game, seconds, { target = null, down = false } = {}) {
  // With no target the mouse stays idle, so no cursor is drawn over the scene.
  const mouse = { x: 640, y: 360, down, pressed: false, rightPressed: false, consumed: false, idle: target ? 0 : 99 };
  const input = { mouse, down: () => false, pressed: () => false, endFrame() {} };
  for (let t = 0; t < seconds - 1e-9; t += STEP) {
    if (target) Object.assign(mouse, worldToView(game, target.x, target.y), { idle: 0 });
    stepGame(game, input, STEP);
  }
}

/** Builds `type` at the clear spot nearest (x, y), searching outward a little. */
function build(game, type, x, y, extra = {}) {
  for (let r = 0; r <= 120; r += 12) {
    for (let a = 0; a < (r === 0 ? 1 : 12); a += 1) {
      const s = snapSpot(type, x + Math.cos(a * 0.5236) * r, y + Math.sin(a * 0.5236) * r - (type === 'hut' ? 34 : 0));
      if (groundClear(game, type, s.x, s.y)) return Object.assign(createBuilding(game, type, s.x, s.y), extra);
    }
  }
  return null;
}

/** The moment and the keeper: day and hour, where the keeper stands, the pack and the two bars. */
function pose(game, day, hour, x, y, pack, health, hunger) {
  game.time = timeFor(day, hour);
  Object.assign(game.keeper, { x, y, health, hunger });
  Object.assign(game.inventory, pack);
  snapCamera(game);
}

/** The camp's palisade (and its hut, later on) north of the clearing. */
function camp(game, S, walls, hut) {
  for (let i = 0; i < walls; i += 1) build(game, 'wall', S.x - 120 + i * 40, S.y - 110);
  if (hut) build(game, 'hut', S.x - 190, S.y + 20);
}

/** Cover, day 1: chopping a tree beside the pond (ring and "+1 Wood" up), the camp in view. */
function stageDay(game) {
  const S = game.world.spawn;
  const pondSide = Math.sign(game.world.pond.x - S.x);
  const score = (n) => Math.abs(n.y - S.y) * 2 + Math.abs(Math.hypot(n.x - S.x, n.y - S.y) - 300) + (n.variant ? 120 : 0) + (Math.sign(n.x - S.x) === pondSide ? 0 : 250);
  const tree = game.world.nodes.filter((n) => n.kind === 'tree' && Math.abs(Math.hypot(n.x - S.x, n.y - S.y) - 335) < 135).sort((a, b) => score(a) - score(b))[0];
  const side = tree.x > S.x ? -1 : 1;
  pose(game, 1, 10.3, tree.x + side * 36, tree.y + 8, { wood: 6, stone: 3, berries: 5, planks: 2, meals: 1 }, 92, 74);
  build(game, 'campfire', S.x - side * 20, S.y + 30, { fuel: 95 });
  for (let x = S.x - 100; x <= S.x + 20; x += 40) build(game, 'wall', x, S.y - 70);
  Object.assign(game.hares[0], { x: S.x - side * 120, y: S.y + 150 });
  Object.assign(game.hares[1], { x: tree.x - side * 260, y: tree.y - 190 });
  // Hold the mouse on the crown: the game's click-to-gather, aimed at this tree and not the bush beside it.
  play(game, 1.72, { target: { x: tree.x + side * 4, y: tree.y - 46 * tree.size }, down: true });
}

/** Dusk, day 1: the build menu open on the hut, its green ghost beside the fire; fireflies out. */
function stageBuild(game) {
  const S = game.world.spawn;
  pose(game, 1, 18.1, S.x - 40, S.y + 64, { wood: 11, stone: 7, berries: 6, planks: 2, meals: 1 }, 88, 61);
  build(game, 'campfire', S.x + 40, S.y + 10, { fuel: 80 });
  camp(game, S, 5, false);
  build(game, 'torch', S.x + 160, S.y + 70);
  play(game, 4.6);
  Object.assign(game.ui, { menu: 'build', placing: 'hut' });
  play(game, 0.4, { target: { x: S.x - 190, y: S.y - 16 } });
}

/** Night 3: the fire burns low, its light has shrunk, wraiths ring its edge; a swing lands. */
function stageNight(game) {
  const S = game.world.spawn;
  const fire = build(game, 'campfire', S.x, S.y, { fuel: 40 });
  camp(game, S, 5, false);
  build(game, 'torch', S.x - 160, S.y + 120, { fuel: 70 });
  Object.assign(game, { spawnTimer: 999 });
  Object.assign(game.stats, { driven: 6, days: 2 });
  for (const h of game.hares) h.shown = 0;
  pose(game, 3, 22.6, fire.x + 182, fire.y + 26, { wood: 3, stone: 2, berries: 0, planks: 1, meals: 0 }, 62, 16);
  const k = game.keeper;
  const stalk = (kind, x, y) => Object.assign(spawnWraith(game, kind, x, y), { state: 'stalk', t: 2 });
  const prey = stalk('shade', k.x + 64, k.y - 20);
  for (const [kind, dx, dy] of [['gloam', 450, 70], ['shade', 270, 190], ['shade', 170, -172], ['shade', -245, -40], ['shade', -720, 90], ['shade', 520, 520]]) stalk(kind, fire.x + dx, fire.y + dy);
  snapCamera(game);
  const target = { x: prey.x + 8, y: prey.y - 20 };
  play(game, 0.1, { target });
  startSwing(game, Math.atan2(prey.y - 24 - (k.y - 16), prey.x - k.x));
  play(game, 0.2, { target });
}

/** Dawn of day 2: the banner over a built-up camp (hut, palisade, embers), the pack stocked. */
function stageDawn(game) {
  const S = game.world.spawn;
  build(game, 'campfire', S.x + 50, S.y + 40, { fuel: 16 });
  camp(game, S, 7, true);
  build(game, 'wall', S.x + 160, S.y - 70);
  build(game, 'wall', S.x + 160, S.y - 30);
  build(game, 'torch', S.x + 150, S.y + 100, { fuel: 0 });
  game.stats.driven = 5;
  // A shower is passing as the night ends: the weather's own rain, already falling.
  Object.assign(game.weather, { rain: 0.6, target: 0.6, timer: 60 });
  pose(game, 1, 5.96, S.x - 30, S.y - 24, { wood: 9, stone: 4, berries: 7, planks: 3, meals: 2 }, 81, 57);
  play(game, 2.6);
}

const SCENES = { day: stageDay, build: stageBuild, night: stageNight, dawn: stageDawn };

/** Stages scene `name` on a fresh game; returns the screen to draw it under. */
export function stageShot(name, game) {
  (SCENES[name] ?? stageDay)(game);
  return { screen: 'play' };
}
