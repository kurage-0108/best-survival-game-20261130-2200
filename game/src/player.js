// The keeper: walking the vale (WASD or arrows), aiming with the mouse, swinging the hatchet, eating,
// and the body's two numbers, health and hunger, with the rules that tie them together.
import { approach } from './math.js';
import { burst, floatText } from './particles.js';
import { resolveSolids } from './world.js';

export const KEEPER = { speed: 172, radius: 11, maxHealth: 100, maxHunger: 100 };
/** Hunger drains all the time, faster while working; an empty belly drains health instead. */
export const METABOLISM = { drain: 0.3, workFactor: 2.4, restFactor: 0.5, starve: 2.4, regenAbove: 55, regen: 0.55, restHeal: 3.2 };
export const FOOD_VALUE = { berries: 7, meals: 34 };
/** The hatchet: how long a swing lasts, when it lands, how far and how wide it reaches. */
export const SWING = { seconds: 0.3, cooldown: 0.42, hitAt: 0.08, reach: 86, halfArc: 1.15 };
const TIMERS = ['swing', 'cooldown', 'chop', 'work', 'invuln', 'flash'];

export function createKeeper(x, y) {
  return {
    x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: KEEPER.radius, aim: Math.PI / 2, facing: 1, moving: false, step: 0,
    health: KEEPER.maxHealth, hunger: KEEPER.maxHunger, swing: 0, swingAim: 0, swingHit: true, cooldown: 0,
    chop: 0, work: 0, invuln: 0, flash: 0, resting: null, alive: true, downTime: 0, starving: 0,
  };
}

export function updateKeeper(game, input, dt) {
  const k = game.keeper;
  if (!k.alive) {
    k.downTime += dt;
    return;
  }
  const held = (a, b) => (input.down(a) || input.down(b) ? 1 : 0);
  let ax = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
  let ay = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
  const len = Math.hypot(ax, ay);
  if (len > 0) [ax, ay, k.resting] = [ax / len, ay / len, null];
  k.moving = len > 0;
  const speed = KEEPER.speed * (k.swing > 0 ? 0.6 : 1);
  k.vx = approach(k.vx, ax * speed, 16, dt);
  k.vy = approach(k.vy, ay * speed, 16, dt);
  const fade = Math.exp(-7 * dt);
  k.kx *= fade;
  k.ky *= fade;
  k.x += (k.vx + k.kx) * dt;
  k.y += (k.vy + k.ky) * dt;
  resolveSolids(game, k, k.r, false);
  if (k.moving) k.step += dt * 10;
  // Aim with the mouse while it is in use, else the way the keeper walks.
  const p = game.pointer;
  if (p.active) k.aim = Math.atan2(p.wy - (k.y - 16), p.wx - k.x);
  else if (k.moving) k.aim = Math.atan2(ay, ax);
  if (Math.abs(Math.cos(k.aim)) > 0.15) k.facing = Math.sign(Math.cos(k.aim));
  for (const t of TIMERS) k[t] = Math.max(0, k[t] - dt);
  metabolize(game, dt);
}

function metabolize(game, dt) {
  const k = game.keeper;
  const M = METABOLISM;
  k.hunger = Math.max(0, k.hunger - M.drain * (k.resting ? M.restFactor : k.work > 0 ? M.workFactor : 1) * dt);
  if (k.hunger <= 0) {
    k.health -= M.starve * dt;
    if ((k.starving += dt) > 1.6) {
      [k.starving, k.flash] = [0, 0.18];
      game.events.push({ type: 'starve' });
    }
  } else if (k.resting && k.hunger > 8) k.health += M.restHeal * dt;
  else if (k.hunger > M.regenAbove) k.health += M.regen * dt;
  k.health = Math.min(KEEPER.maxHealth, k.health);
  if (k.health <= 0) down(game);
}

function down(game) {
  if (!game.keeper.alive) return;
  Object.assign(game.keeper, { health: 0, alive: false, downTime: 0, resting: null });
  game.events.push({ type: 'down' });
}

/** Starts a hatchet swing toward `angle`; false while the last one is still recovering. */
export function startSwing(game, angle) {
  const k = game.keeper;
  if (!k.alive || k.cooldown > 0) return false;
  Object.assign(k, { swing: SWING.seconds, swingAim: angle, swingHit: false, cooldown: SWING.cooldown, work: 0.6, resting: null });
  game.events.push({ type: 'swing' });
  return true;
}

/** A blow from (fromX, fromY): damage, a red flash, knockback and a moment of grace. */
export function hurtKeeper(game, amount, fromX, fromY, push = 320) {
  const k = game.keeper;
  if (!k.alive || k.invuln > 0) return false;
  const d = Math.hypot(k.x - fromX, k.y - fromY) || 1;
  Object.assign(k, { health: Math.max(0, k.health - amount), invuln: 0.9, flash: 0.32, resting: null, kx: ((k.x - fromX) / d) * push, ky: ((k.y - fromY) / d) * push });
  game.events.push({ type: 'hurt', amount });
  if (k.health <= 0) down(game);
  return true;
}

/** Eats one berry or meal; with no item named, the better choice for how hungry the keeper is. */
export function eat(game, item) {
  const k = game.keeper;
  const inv = game.inventory;
  if (!k.alive) return false;
  const choice = item ?? (inv.meals > 0 && (k.hunger <= 100 - FOOD_VALUE.meals * 0.6 || inv.berries === 0) ? 'meals' : 'berries');
  if (inv[choice] <= 0) {
    game.ui.note = { text: choice === 'meals' ? 'No meals yet: cook berries at a lit fire (C)' : 'No berries: pick some from a bush', t: 0 };
    game.events.push({ type: 'deny' });
    return false;
  }
  if (k.hunger >= 99.5) {
    game.ui.note = { text: 'You are full', t: 0 };
    return false;
  }
  inv[choice] -= 1;
  const before = k.hunger;
  k.hunger = Math.min(KEEPER.maxHunger, k.hunger + FOOD_VALUE[choice]);
  floatText(game.fx, k.x, k.y - 58, `+${Math.round(k.hunger - before)} Hunger`, '#ffd27a', choice);
  burst(game.fx, k.x + k.facing * 8, k.y - 30, 'berry', 4, { colors: choice === 'meals' ? ['#e0a050', '#c8662a'] : ['#e0344f', '#ff6b80'], speed: 60, up: 90, size: 2.2, life: 0.5 });
  game.ui.pulse[choice] = 1;
  game.events.push({ type: 'eat', item: choice });
  return true;
}
