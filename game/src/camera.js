// The camera: follows the keeper with a lead in the direction of travel, leans toward the nearest
// wraith so the danger is on screen before it arrives, shakes on hits and stays inside the vale.
import { WORLD_H, WORLD_W } from './config.js';
import { approach, clamp } from './math.js';

const LEAD = 0.3;
const THREAT_RANGE = 820;
const THREAT_LEAN = 0.34;
const MAX_LEAN = 200;

export function createCamera(x, y) {
  return { x, y, shake: 0, ox: 0, oy: 0 };
}

/** Where the camera wants to be: ahead of the keeper, leaning toward the nearest wraith. */
function target(game) {
  const k = game.keeper;
  const near = game.wraiths.filter((w) => w.state !== 'fade').map((w) => [Math.hypot(w.x - k.x, w.y - k.y), w]).sort((a, b) => a[0] - b[0])[0];
  let [lx, ly] = [0, 0];
  if (near && near[0] < THREAT_RANGE) {
    [lx, ly] = [(near[1].x - k.x) * THREAT_LEAN, (near[1].y - k.y) * THREAT_LEAN];
    const cut = Math.min(1, MAX_LEAN / (Math.hypot(lx, ly) || 1));
    [lx, ly] = [lx * cut, ly * cut];
  }
  return { x: k.x + k.vx * LEAD + lx, y: k.y - 16 + k.vy * LEAD + ly };
}

function keepInside(cam, view) {
  cam.x = WORLD_W > view.ww ? clamp(cam.x, view.ww / 2, WORLD_W - view.ww / 2) : WORLD_W / 2;
  cam.y = WORLD_H > view.wh ? clamp(cam.y, view.wh / 2, WORLD_H - view.wh / 2) : WORLD_H / 2;
}

/** A world point in view (HUD) units, where the camera shows it. */
export function worldToView(game, x, y) {
  const v = game.view;
  return { x: (x - game.camera.x) * v.zoom + v.w / 2, y: (y - game.camera.y) * v.zoom + v.h / 2 };
}

/** The world point under a point in view (HUD) units. */
export function viewToWorld(game, x, y) {
  const v = game.view;
  return { x: game.camera.x + (x - v.w / 2) / v.zoom, y: game.camera.y + (y - v.h / 2) / v.zoom };
}

export function updateCamera(game, dt) {
  const cam = game.camera;
  const t = target(game);
  cam.x = approach(cam.x, t.x, 4.5, dt);
  cam.y = approach(cam.y, t.y, 4.5, dt);
  keepInside(cam, game.view);
  cam.shake = Math.max(0, cam.shake - dt * 24);
  cam.ox = (game.fx.rng.next() - 0.5) * cam.shake;
  cam.oy = (game.fx.rng.next() - 0.5) * cam.shake;
}

/** Jumps straight to where the camera wants to be (a new run, a staged scene). */
export function snapCamera(game) {
  Object.assign(game.camera, target(game));
  keepInside(game.camera, game.view);
}
