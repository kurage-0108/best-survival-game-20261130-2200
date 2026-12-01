// The night's threat and the day's company: shadow wraiths that rise at the dark edges, stalk the
// keeper, shun the light they fear, feed on a campfire they circle, and are driven off by the
// hatchet or burned away by a fire stoked high; and the hares that hop about the meadow by day.
import { WORLD_H, WORLD_W } from './config.js';
import { angleDiff, approach } from './math.js';
import { burst, floatText } from './particles.js';
import { SWING, hurtKeeper } from './player.js';
import { resolveSolids } from './world.js';

/** Shades come every night and shun every light; gloams, from day 2, fear only a campfire. */
export const WRAITHS = {
  shade: { hp: 2, speed: 78, radius: 14, damage: 8, fears: 1 },
  gloam: { hp: 5, speed: 60, radius: 20, damage: 15, fears: 2 },
};
const WISPS = { shade: ['rgba(46,34,92,0.55)', 'rgba(90,70,170,0.4)'], gloam: ['rgba(80,26,44,0.55)', 'rgba(150,50,60,0.4)'] };

/** How many wraiths a night holds at once, how often a new one rises, and how many are gloams. */
export function nightPlan(day) {
  return {
    max: Math.min(3 + (day - 1) * 2, 14),
    every: Math.max(2.6, 6.5 - (day - 1) * 0.9),
    gloams: day >= 2 ? Math.min(1 + Math.floor((day - 2) / 2), 5) : 0,
  };
}

export function spawnWraith(game, kind, x, y) {
  const spec = WRAITHS[kind];
  const w = {
    id: game.nextId++, kind, x, y, vx: 0, vy: 0, kx: 0, ky: 0, hp: spec.hp, r: spec.radius, state: 'rise', t: 0,
    flash: 0, stun: 0, cooldown: 0, orbit: game.rng.next() < 0.5 ? 1 : -1, phase: game.rng.range(0, 6.28), burning: false,
  };
  game.wraiths.push(w);
  return w;
}

/** Raises a wraith just beyond the edge of the view, somewhere no light it fears is shining. */
function riseAtTheEdge(game, lights, kind) {
  const k = game.keeper;
  const ring = Math.hypot(game.view.ww, game.view.wh) / 2 + 50;
  for (let tries = 0; tries < 14; tries += 1) {
    const a = game.rng.range(0, Math.PI * 2);
    const d = ring + game.rng.range(0, 170);
    const x = k.x + Math.cos(a) * d;
    const y = k.y + Math.sin(a) * d;
    if (x < 40 || y < 70 || x > WORLD_W - 40 || y > WORLD_H - 30 || lights.some((L) => Math.hypot(L.x - x, L.y - y) < L.r + 90)) continue;
    spawnWraith(game, kind, x, y);
    game.events.push({ type: 'whisper' });
    return true;
  }
  return false;
}

export function updateWraiths(game, night, lights, dt) {
  if (night && game.keeper.alive) {
    const plan = nightPlan(game.day);
    const active = game.wraiths.filter((w) => w.state !== 'fade');
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0 && active.length < plan.max) {
      const gloams = active.filter((w) => w.kind === 'gloam').length;
      const kind = gloams < plan.gloams && game.rng.next() < 0.45 ? 'gloam' : 'shade';
      game.spawnTimer = riseAtTheEdge(game, lights, kind) ? plan.every * game.rng.range(0.7, 1.3) : 0.6;
    }
  }
  for (const w of [...game.wraiths]) stepWraith(game, w, night, lights, dt);
  game.wraiths = game.wraiths.filter((w) => !(w.state === 'fade' && w.t > 1.4));
}

function stepWraith(game, w, night, lights, dt) {
  const spec = WRAITHS[w.kind];
  const k = game.keeper;
  const fx = game.fx;
  w.t += dt;
  w.phase += dt * 3;
  w.flash = Math.max(0, w.flash - dt * 4);
  w.cooldown = Math.max(0, w.cooldown - dt);
  w.stun = Math.max(0, w.stun - dt);
  if (w.state === 'fade') {
    w.y -= 14 * dt;
    return;
  }
  if (!night) {
    // Dawn burns them away: they leave no score, only smoke.
    Object.assign(w, { state: 'fade', t: 0 });
    burst(fx, w.x, w.y - 20, 'wisp', 8, { colors: WISPS[w.kind], speed: 60, up: 50, size: 7, life: 1.2 });
    return;
  }
  if (w.state === 'rise' && w.t > 0.9) w.state = 'stalk';
  const dx = k.x - w.x;
  const dy = k.y - 10 - w.y;
  const d = Math.hypot(dx, dy) || 1;
  let ax = k.alive ? (dx / d) * spec.speed : Math.cos(w.phase * 0.3) * spec.speed * 0.3;
  let ay = k.alive ? (dy / d) * spec.speed : Math.sin(w.phase * 0.2) * spec.speed * 0.3;
  // Shun the light: pushed out of every ward it fears, sliding around its rim; feed on a fire close by.
  w.burning = false;
  for (const L of lights) {
    if (L.power < spec.fears) continue;
    const lx = w.x - L.x;
    const ly = w.y - L.y;
    const ld = Math.hypot(lx, ly) || 1;
    const edge = L.r + w.r;
    const zone = edge + 50;
    if (ld < zone + 40 && L.fire) L.fire.sap += 1;
    if (ld >= zone) continue;
    const push = (zone - ld) / 50;
    const slide = Math.min(1, push) * spec.speed * 0.9 * w.orbit;
    ax += (lx / ld) * spec.speed * 2.6 * push * push - (ly / ld) * slide;
    ay += (ly / ld) * spec.speed * 2.6 * push * push + (lx / ld) * slide;
    if (ld < edge - 12) w.burning = true;
  }
  if (w.burning) {
    w.hp -= dt * 1.5;
    w.flash = Math.max(w.flash, 0.35);
    if (fx.rng.next() < dt * 14) burst(fx, w.x, w.y - 22, 'spark', 1, { colors: ['#ffd38a'], speed: 40, up: 80, size: 2, life: 0.5 });
    if (w.hp <= 0) {
      driveOff(game, w, 'Burned away!');
      return;
    }
  }
  const pace = w.state === 'rise' ? 0.2 : w.stun > 0 ? 0.15 : 1;
  w.vx = approach(w.vx, ax * pace, 3.2, dt);
  w.vy = approach(w.vy, ay * pace, 3.2, dt);
  const fade = Math.exp(-5 * dt);
  w.kx *= fade;
  w.ky *= fade;
  w.x += (w.vx + w.kx) * dt;
  w.y += (w.vy + w.ky) * dt;
  resolveSolids(game, w, w.r * 0.8, true);
  // A wraith that reaches the keeper strikes, then reels back.
  if (k.alive && w.state === 'stalk' && w.stun <= 0 && w.cooldown <= 0 && Math.hypot(k.x - w.x, k.y - 8 - w.y) < w.r + k.r + 5 && hurtKeeper(game, spec.damage, w.x, w.y)) {
    Object.assign(w, { cooldown: 1.6, kx: (-dx / d) * 170, ky: (-dy / d) * 170 });
    game.camera.shake = Math.max(game.camera.shake, 9);
  }
  if (fx.rng.next() < dt * 7) burst(fx, w.x + (fx.rng.next() - 0.5) * w.r, w.y + 4, 'wisp', 1, { colors: WISPS[w.kind], speed: 12, up: 10, size: 5, life: 0.9 });
}

/** The hatchet lands: every wraith in its arc is wounded and thrown back; one at 0 is driven off. */
export function strikeWraiths(game, aim) {
  const k = game.keeper;
  let hits = 0;
  for (const w of game.wraiths) {
    const dx = w.x - k.x;
    const dy = w.y - (k.y - 14);
    const d = Math.hypot(dx, dy) || 1;
    if (w.state === 'fade' || d > SWING.reach + w.r || (d > w.r + 10 && Math.abs(angleDiff(aim, Math.atan2(dy, dx))) > SWING.halfArc)) continue;
    hits += 1;
    Object.assign(w, { hp: w.hp - 1, flash: 1, stun: 0.45, state: 'stalk', vx: 0, vy: 0, kx: (dx / d) * 360, ky: (dy / d) * 360 });
    burst(game.fx, w.x - (dx / d) * 10, w.y - 18, 'wisp', 8, { colors: WISPS[w.kind], speed: 150, up: 40, size: 6, life: 0.7, angle: Math.atan2(dy, dx), spread: 1.6 });
    burst(game.fx, w.x - (dx / d) * 10, w.y - 18, 'spark', 6, { colors: ['#e8f4ff', '#b9a8ff'], speed: 200, up: 50, size: 2, life: 0.35 });
    if (w.hp <= 0) driveOff(game, w, 'Driven off!');
  }
  if (hits > 0) {
    game.hitstop = 0.06;
    game.camera.shake = Math.max(game.camera.shake, 6);
    game.events.push({ type: 'hit' });
  }
  return hits;
}

function driveOff(game, w, words) {
  Object.assign(w, { state: 'fade', t: 0 });
  game.stats.driven += 1;
  burst(game.fx, w.x, w.y - 20, 'wisp', 18, { colors: WISPS[w.kind], speed: 170, up: 70, size: 9, life: 1.1 });
  burst(game.fx, w.x, w.y - 20, 'spark', 10, { colors: ['#dff6ff', '#a9e8ff', '#c9b8ff'], speed: 220, up: 120, size: 2.2, life: 0.6 });
  floatText(game.fx, w.x, w.y - 56, words, '#d4c6ff');
  game.events.push({ type: 'banish' });
}

/** Hares in the open meadow: they hop about, bolt from the keeper and hide at night. */
export function createHares(world, rng) {
  return Array.from({ length: 12 }, () => {
    const t = world.tufts[Math.floor(rng.next() * world.tufts.length)];
    return { x: t.x, y: t.y, z: 0, dir: rng.next() < 0.5 ? -1 : 1, hop: 0, vx: 0, vy: 0, rest: rng.range(0.5, 3), shown: 1 };
  });
}

export function updateHares(game, night, dt) {
  const k = game.keeper;
  for (const h of game.hares) {
    h.shown = approach(h.shown, night ? 0 : 1, 1.5, dt);
    const fleeing = k.alive && Math.hypot(k.x - h.x, k.y - h.y) < 140;
    if (h.hop > 0) {
      h.hop -= dt;
      h.z = Math.sin((1 - Math.max(0, h.hop) / 0.34) * Math.PI) * 9;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      resolveSolids(game, h, 6, false);
      if (h.hop <= 0) [h.z, h.rest] = [0, fleeing ? 0.05 : game.rng.range(0.6, 3.2)];
    } else if ((h.rest -= dt) <= 0) {
      const a = fleeing ? Math.atan2(h.y - k.y, h.x - k.x) + game.rng.range(-0.5, 0.5) : game.rng.range(0, Math.PI * 2);
      const speed = fleeing ? 190 : 90;
      Object.assign(h, { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.8, dir: Math.cos(a) >= 0 ? 1 : -1, hop: 0.34 });
    }
  }
}
