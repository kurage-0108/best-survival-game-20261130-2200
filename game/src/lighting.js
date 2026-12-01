// Light as safety: gathers every light in the vale (campfires by their fuel, torches, the hut's lantern,
// the keeper's own faint glow) and paints the night as a darkness layer with those lights cut out of it,
// then a warm additive glow around each flame.
import { lightRadius } from './building.js';

/**
 * Every light this moment. `power` is what a wraith must fear to keep out: shades fear 1 and up,
 * gloams only 2 (a campfire). `fire` names the campfire a lurking wraith feeds on.
 */
export function gatherLights(game) {
  return game.buildings.map((b) => {
    const r = lightRadius(b, game.time);
    if (r <= 0) return null;
    if (b.type === 'campfire') return { x: b.x, y: b.y - 8, r, power: 2, warm: 1, fire: b };
    return b.type === 'torch' ? { x: b.x, y: b.y - 20, r, power: 1, warm: 0.8 } : { x: b.x + 36, y: b.y + 4, r, power: 1, warm: 0.55 };
  }).filter(Boolean);
}

/** A radial gradient of `stops` ([offset, rgba]) filling a disc. */
function disc(g, x, y, r, stops) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

let layer = null;

/** The dark over the land: one third-resolution layer (light falls off softly), its lights cut out. */
export function drawDarkness(ctx, game, view, sky, lights) {
  if (sky.dark < 0.01) return;
  const [w, h] = [Math.max(1, Math.ceil(view.cw / 3)), Math.max(1, Math.ceil(view.ch / 3))];
  if (layer?.width !== w || layer.height !== h) layer = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = layer.getContext('2d');
  const s = (view.scale * view.zoom) / 3;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  g.fillStyle = `rgba(6,9,28,${sky.dark})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const k = game.keeper;
  for (const L of [...lights, { x: k.x, y: k.y - 16, r: 64, strength: 0.62 }]) {
    const [x, y, r, a] = [(L.x - view.left) * s, (L.y - view.top) * s, L.r * 1.22 * s, L.strength ?? 1];
    if (x > -r && y > -r && x < w + r && y < h + r) disc(g, x, y, r, [[0, `rgba(0,0,0,${a})`], [0.55, `rgba(0,0,0,${0.92 * a})`], [0.8, `rgba(0,0,0,${0.45 * a})`], [1, 'rgba(0,0,0,0)']]);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layer, 0, 0, view.cw, view.ch);
  ctx.restore();
}

/** Warm light spilling from flames, added on top of the dark (world space). */
export function drawGlows(ctx, sky, lights) {
  const night = 0.18 + 0.82 * sky.dark;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const L of lights) disc(ctx, L.x, L.y, L.r * 0.8, [[0, `rgba(255,168,80,${0.3 * L.warm * night})`], [0.45, `rgba(255,120,40,${0.11 * L.warm * night})`], [1, 'rgba(255,100,30,0)']]);
  ctx.restore();
}
