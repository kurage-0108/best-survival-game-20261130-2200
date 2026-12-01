// Paints one frame: ground and pond, everything standing in the vale sorted by depth, the build ghost
// and effects; then the hour's tint, the dark with its lights cut out, what shows through it (flame
// glow, wraiths and their eyes, fireflies, sparks, the swing), labels, rain, the HUD and the screens.
import { drawBuilding, drawBush, drawHare, drawKeeper, drawRock, drawSwingArc, drawTree, drawTufts, drawWraith, drawWraithEyes, setSpriteScale } from './art.js';
import { placement } from './building.js';
import { skyAt } from './daynight.js';
import { drawHud, drawWorldMarkers } from './hud.js';
import { drawDarkness, drawGlows, gatherLights } from './lighting.js';
import { rgba } from './math.js';
import { drawFloaters, drawParticles } from './particles.js';
import { drawScreen } from './screens.js';
import { createTerrain, drawGround, drawWater } from './terrain.js';
import { drawFireflies, drawRain } from './weather.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let terrain = null;
  return {
    /** `overlay` names the screen ('title', 'play', 'paused', 'over') and what it shows. */
    draw(game, overlay) {
      if (terrain?.world !== game.world) terrain = createTerrain(game.world);
      drawFrame(ctx, terrain, game, overlay);
    },
  };
}

/** The world transform (WORLD_ZOOM over the HUD's units), snapped to whole pixels so sprites copy 1:1. */
function worldSpace(ctx, v) {
  const k = v.scale * v.zoom;
  ctx.setTransform(k, 0, 0, k, Math.round(-v.left * k), Math.round(-v.top * k));
}

function drawFrame(ctx, terrain, game, overlay) {
  const v = game.view;
  const sky = skyAt(game.hour, game.weather.rain);
  const hud = overlay.screen !== 'title';
  v.left = game.camera.x - v.ww / 2 + game.camera.ox;
  v.top = game.camera.y - v.wh / 2 + game.camera.oy;
  setSpriteScale(v.scale * v.zoom);
  game.lights = gatherLights(game);
  ctx.setTransform(v.scale, 0, 0, v.scale, 0, 0);
  ctx.fillStyle = '#29431f';
  ctx.fillRect(0, 0, v.w, v.h);
  worldSpace(ctx, v);
  drawGround(ctx, terrain, v.left, v.top, v.ww, v.wh);
  drawWater(ctx, game.world, game.time, sky, game.weather.rain);
  drawStanding(ctx, game, v, sky);
  if (game.ui.placing && overlay.screen === 'play') drawGhost(ctx, game);
  drawParticles(ctx, game.fx, false);
  ctx.setTransform(v.scale, 0, 0, v.scale, 0, 0);
  if (sky.tint[0] + sky.tint[1] + sky.tint[2] < 760) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = rgba(sky.tint);
    ctx.fillRect(0, 0, v.w, v.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  drawDarkness(ctx, game, v, sky, game.lights);
  worldSpace(ctx, v);
  drawGlows(ctx, sky, game.lights);
  const wraiths = [...game.wraiths].sort((a, b) => a.y - b.y);
  for (const w of wraiths) drawWraith(ctx, w, game.time, game.keeper);
  for (const w of wraiths) drawWraithEyes(ctx, w, game.time, game.keeper);
  drawFireflies(ctx, game.weather, game.time);
  drawParticles(ctx, game.fx, true);
  drawSwingArc(ctx, game.keeper);
  if (hud) drawWorldMarkers(ctx, game);
  drawFloaters(ctx, game.fx);
  ctx.setTransform(v.scale, 0, 0, v.scale, 0, 0);
  drawRain(ctx, game.weather);
  drawVignette(ctx, game, v, sky);
  if (hud) drawHud(ctx, game, sky);
  drawScreen(ctx, game, overlay);
}

/** Grass first, then trees, bushes, rocks, buildings, the keeper and hares, back to front. */
function drawStanding(ctx, game, v, sky) {
  const { keeper: k, time } = game;
  const seen = (o) => o.x > v.left - 100 && o.x < v.left + v.ww + 100 && o.y > v.top - 30 && o.y < v.top + v.wh + 160;
  drawTufts(ctx, game.world.tufts.filter(seen), time, game.weather.wind, k);
  const draw = {
    tree: (o) => drawTree(ctx, o, time, game.weather.wind, o.left > 0 && k.y < o.y - 4 && k.y > o.y - 110 * o.size && Math.abs(k.x - o.x) < 46 * o.size),
    bush: (o) => drawBush(ctx, o, time),
    rock: (o) => drawRock(ctx, o, time),
    building: (o) => drawBuilding(ctx, o, time, sky.dark),
    hare: (o) => drawHare(ctx, o),
    keeper: (o) => drawKeeper(ctx, o, time),
  };
  const items = [...game.world.nodes.filter(seen), ...game.buildings.filter(seen).map((o) => ({ o, kind: 'building' })), ...game.hares.filter(seen).map((o) => ({ o, kind: 'hare' })), { o: k, kind: 'keeper' }];
  for (const it of items.map((it) => (it.o ? it : { o: it, kind: it.kind })).sort((a, b) => a.o.y - b.o.y)) draw[it.kind](it.o);
}

let ghost = null;

/** The building being placed, tinted green where it may stand and red where it may not. */
function drawGhost(ctx, game) {
  const type = game.ui.placing;
  const spot = placement(game, type, game.pointer.wx, game.pointer.wy);
  ghost ??= Object.assign(document.createElement('canvas'), { width: 220, height: 190 });
  const g = ghost.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, 220, 190);
  drawBuilding(g, { type, x: 110, y: 170, id: 1, fuel: 60, sapped: 0 }, game.time, 0.5);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = spot.valid ? 'rgba(70,255,110,0.5)' : 'rgba(255,50,40,0.55)';
  g.fillRect(0, 0, 220, 190);
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.drawImage(ghost, spot.x - 110, spot.y - 170);
  ctx.globalAlpha = 1;
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = spot.valid ? 'rgba(120,255,140,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.fillStyle = spot.valid ? 'rgba(80,230,110,0.18)' : 'rgba(240,60,50,0.2)';
  ctx.beginPath();
  if (type === 'wall') ctx.rect(spot.x - 20, spot.y - 20, 40, 20);
  else if (type === 'hut') ctx.rect(spot.x - 64, spot.y - 66, 128, 66);
  else ctx.ellipse(spot.x, spot.y, type === 'campfire' ? 28 : 13, type === 'campfire' ? 12 : 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

let rim = null;

/** A soft dark rim (deeper at night), and a red pulse at the edges when the keeper is hurt or failing. */
function drawVignette(ctx, game, v, sky) {
  const k = game.keeper;
  const hurt = Math.min(1, Math.max(k.flash * 2.4, k.alive && k.health < 35 ? (0.45 + 0.3 * Math.sin(game.time * 5)) * (1 - k.health / 35) : 0));
  const [w, h] = [Math.ceil(v.w / 4), Math.ceil(v.h / 4)];
  if (rim?.width !== w || rim.height !== h) {
    // One soft gradient painted at quarter size, then stretched over the view each frame.
    rim = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = rim.getContext('2d');
    g.fillStyle = vignetteGradient(g, w, h, 'rgba(0,0,0,0)', 'rgba(0,0,0,1)', 0.38);
    g.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = Math.min(1, 0.16 + sky.dark * 0.3);
  ctx.drawImage(rim, 0, 0, v.w, v.h);
  ctx.globalAlpha = 1;
  if (hurt <= 0.01) return;
  ctx.fillStyle = vignetteGradient(ctx, v.w, v.h, 'rgba(150,10,10,0)', `rgba(150,10,10,${hurt * 0.6})`, 0.4);
  ctx.fillRect(0, 0, v.w, v.h);
}

function vignetteGradient(ctx, w, h, inner, outer, from) {
  const g = ctx.createRadialGradient(w / 2, h / 2, h * from, w / 2, h / 2, h * 0.95);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}
