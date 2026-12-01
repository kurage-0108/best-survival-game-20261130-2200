// The HUD, carved from the same wood and parchment as the camp: health and hunger bars, the sky
// dial and clock with the day count, the pack's five slots, the Build and Craft buttons and their
// toolbox, the prompt for what E will do, banners and notes, red arrows for wraiths off screen and
// the marks over the world (the gather ring, fire fuel). Clicks on the HUD are hit-tested here too.
import { drawBuilding, drawItemIcon, roundRect } from './art.js';
import { BUILDS, FIRE, RECIPES, TORCH, canAfford, interactLabel, interactTarget, litFireNear } from './building.js';
import { ITEMS, ITEM_NAMES } from './config.js';
import { formatClock, isNight, phaseName } from './daynight.js';
import { ITEM_COLORS, gatherTarget } from './gathering.js';
import { rgba } from './math.js';
import { hash2 } from './random.js';
import { NODE_KINDS } from './world.js';

export const INK = '#3a2716';
const BROWN = '#5a3d22';
const WOOD = '#6e4524';
const WOOD_DARK = '#3d2614';
export const SANS = '"Trebuchet MS", "Noto Sans", "DejaVu Sans", sans-serif';
export const SERIF = 'Georgia, "Noto Serif", "DejaVu Serif", serif';
const PHASE_COLORS = { Day: '#3f6b2a', Dusk: '#b4531c', Night: '#3c3f86', Dawn: '#b0466a' };
const TAU = Math.PI * 2;

function fillRound(ctx, x, y, w, h, r, color) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A plank frame around a sheet of parchment, nailed at the corners. */
export function woodPanel(ctx, x, y, w, h, frame = 6) {
  fillRound(ctx, x + 2, y + 4, w, h, 10, 'rgba(0,0,0,0.3)');
  fillRound(ctx, x, y, w, h, 10, WOOD_DARK);
  fillRound(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 9, WOOD);
  ctx.fillStyle = 'rgba(160,112,66,0.6)';
  ctx.fillRect(x + 12, y + 3, w - 24, 1);
  ctx.fillRect(x + 12, y + h - 4, w - 24, 1);
  const [px, py, pw, ph] = [x + frame, y + frame, w - frame * 2, h - frame * 2];
  const grad = ctx.createRadialGradient(px + pw / 2, py + ph / 2, Math.min(pw, ph) * 0.2, px + pw / 2, py + ph / 2, Math.max(pw, ph) * 0.72);
  grad.addColorStop(0, '#f1e3be');
  grad.addColorStop(1, '#d6bf8c');
  fillRound(ctx, px, py, pw, ph, 6, grad);
  ctx.strokeStyle = 'rgba(90,60,30,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#e3cb92';
  for (const [nx, ny] of [[x + 4.5, y + 4.5], [x + w - 4.5, y + 4.5], [x + 4.5, y + h - 4.5], [x + w - 4.5, y + h - 4.5]]) ctx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
}

export function text(ctx, str, x, y, { size = 16, color = INK, font = SANS, weight = 'bold', align = 'left', outline = null } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 4.5);
    ctx.strokeStyle = outline;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** A parchment key cap with a label; returns its width. */
export function keycap(ctx, label, x, y, h = 22) {
  ctx.font = `bold 13px ${SANS}`;
  const w = Math.max(h, ctx.measureText(label).width + 12);
  fillRound(ctx, x, y - h / 2 + 2, w, h, 5, WOOD_DARK);
  fillRound(ctx, x, y - h / 2, w, h - 2, 5, '#f9efd6');
  text(ctx, label, x + w / 2, y - 1, { size: 13, align: 'center' });
  return w;
}

function layout(game) {
  const W = game.view.w;
  const H = game.view.h;
  const inv = { x: Math.round((W - 384) / 2), y: H - 94, w: 384, h: 82 };
  const slots = ITEMS.map((item, i) => ({ item, x: inv.x + 12 + i * 72, y: inv.y + 9, w: 64, h: 64 }));
  const buttons = [{ id: 'build', x: W - 252, y: H - 80, w: 116, h: 62 }, { id: 'craft', x: W - 130, y: H - 80, w: 116, h: 62 }];
  // The build and craft menus open as a toolbox down the right side, leaving the ground around
  // the keeper free to click on while a building is being placed.
  let panel = null;
  let cards = [];
  if (game.ui.menu) {
    const list = game.ui.menu === 'build' ? BUILDS : RECIPES;
    panel = { x: W - 290, y: 124, w: 276, h: 68 + list.length * 106 };
    cards = list.map((entry, i) => ({ entry, i, x: panel.x + 10, y: panel.y + 40 + i * 106, w: 256, h: 98 }));
  }
  return { inv, slots, buttons, panel, cards, vitals: { x: 14, y: 12, w: 336, h: 100 }, clock: { x: W - 266, y: 12, w: 252, h: 100 } };
}

/** What a click at (x, y) in view units hits on the HUD, or null when it falls on the world. */
export function hudHit(game, x, y) {
  const L = layout(game);
  const inside = (r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;
  for (const b of L.buttons) if (inside(b)) return { kind: 'menu', menu: b.id };
  for (const c of L.cards) if (inside(c)) return { kind: game.ui.menu === 'build' ? 'build' : 'craft', id: c.entry.id };
  for (const s of L.slots) if (inside(s)) return s.item === 'berries' || s.item === 'meals' ? { kind: 'eat', item: s.item } : { kind: 'none' };
  if ((L.panel && inside(L.panel)) || inside(L.inv) || inside(L.vitals) || inside(L.clock)) return { kind: 'none' };
  return null;
}

export function drawHud(ctx, game, sky) {
  const L = layout(game);
  drawEdgeWarnings(ctx, game);
  drawVitals(ctx, game, L.vitals);
  drawClock(ctx, game, sky, L.clock);
  drawPack(ctx, game, L);
  for (const b of L.buttons) {
    woodPanel(ctx, b.x, b.y, b.w, b.h, 5);
    if (game.ui.menu === b.id) {
      ctx.strokeStyle = '#ffc94a';
      ctx.lineWidth = 3;
      roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 11);
      ctx.stroke();
    }
    drawItemIcon(ctx, b.id === 'build' ? 'hammer' : 'pot', b.x + 30, b.y + b.h / 2, 32);
    text(ctx, b.id === 'build' ? 'Build' : 'Craft', b.x + 54, b.y + 23, { size: 18 });
    keycap(ctx, b.id === 'build' ? 'B' : 'C', b.x + 56, b.y + 45, 19);
  }
  if (L.panel) drawMenu(ctx, game, L);
  drawPrompt(ctx, game, L);
  drawBanner(ctx, game);
  drawNote(ctx, game);
  drawCursor(ctx, game);
}

function bar(ctx, x, y, frac, colors, label, alarm) {
  const [w, h] = [222, 26];
  fillRound(ctx, x - 2, y - 2, w + 4, h + 4, 7, WOOD_DARK);
  fillRound(ctx, x, y, w, h, 5, '#4a3322');
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    fillRound(ctx, x, y, fw, h, 5, g);
    fillRound(ctx, x + 2, y + 2, Math.max(0, fw - 4), h * 0.32, 3, 'rgba(255,255,255,0.28)');
  }
  ctx.fillStyle = 'rgba(40,24,12,0.35)';
  for (let i = 1; i < 10; i += 1) ctx.fillRect(x + (w * i) / 10, y + h - 6, 1.2, 5);
  if (alarm > 0) {
    ctx.strokeStyle = `rgba(255,70,40,${alarm})`;
    ctx.lineWidth = 3;
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 8);
    ctx.stroke();
  }
  text(ctx, label, x + 10, y + h / 2 + 1, { size: 14, color: '#fff8ea', outline: 'rgba(40,20,10,0.85)' });
}

/** Health and hunger: an icon, a bar that pulses red when low, and the number. */
function drawVitals(ctx, game, r) {
  const k = game.keeper;
  const pulse = 0.55 + 0.45 * Math.sin(game.time * 7);
  woodPanel(ctx, r.x, r.y, r.w, r.h);
  [['heart', k.health, ['#ee6d5a', '#b02f28'], 'HEALTH', 30], ['meals', k.hunger, ['#f5bf55', '#c8761a'], k.hunger <= 0 ? 'STARVING' : 'HUNGER', 25]].forEach(([icon, value, colors, label, low], i) => {
    drawItemIcon(ctx, icon, r.x + 32, r.y + 32 + i * 38, 32);
    bar(ctx, r.x + 56, r.y + 19 + i * 38, value / 100, colors, label, value < low ? pulse : 0);
    text(ctx, `${Math.ceil(value)}`, r.x + 307, r.y + 33 + i * 38, { size: 22, align: 'center' });
  });
}

/** The clock: a round window on the sky (sun or moon on its arc, stars at night), the day and hour. */
function drawClock(ctx, game, sky, r) {
  woodPanel(ctx, r.x, r.y, r.w, r.h);
  const [cx, cy, rad] = [r.x + 52, r.y + 50, 35];
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.clip();
  const g = ctx.createLinearGradient(0, cy - rad, 0, cy + rad);
  g.addColorStop(0, rgba(sky.zenith));
  g.addColorStop(0.75, rgba(sky.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  for (let i = 0; sky.stars > 0.02 && i < 16; i += 1) {
    ctx.fillStyle = `rgba(255,255,235,${sky.stars * (0.45 + 0.55 * Math.sin(game.time * (2 + hash2(i, 9, 1) * 3) + i))})`;
    ctx.fillRect(cx - rad + hash2(i, 1, 1) * rad * 2, cy - rad + hash2(i, 2, 1) * rad * 1.2, 1.8, 1.8);
  }
  const h = game.hour;
  const sunUp = h >= 5.5 && h < 18.5;
  const a = Math.PI + (sunUp ? (h - 5.5) / 13 : ((h - 18.5 + 24) % 24) / 11) * Math.PI;
  const [bx, by] = [cx + Math.cos(a) * rad * 0.74, cy + 12 + Math.sin(a) * rad * 0.82];
  if (sunUp) {
    const sun = ctx.createRadialGradient(bx, by, 0, bx, by, 16);
    sun.addColorStop(0, 'rgba(255,244,190,1)');
    sun.addColorStop(0.45, 'rgba(255,214,110,0.9)');
    sun.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(bx - 16, by - 16, 32, 32);
  } else {
    for (const [ox, oy, rr, color] of [[0, 0, 7.5, '#f3f0dc'], [3.5, -2, 6.5, rgba(sky.zenith)]]) {
      ctx.beginPath();
      ctx.arc(bx + ox, by + oy, rr, 0, TAU);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(cx - rad, cy + 16);
  ctx.quadraticCurveTo(cx - 12, cy + 6, cx + 6, cy + 15);
  ctx.quadraticCurveTo(cx + 22, cy + 8, cx + rad, cy + 14);
  ctx.lineTo(cx + rad, cy + rad);
  ctx.lineTo(cx - rad, cy + rad);
  ctx.fillStyle = sky.stars > 0.5 ? '#1c2a22' : '#3d6b34';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.stroke();
  const phase = phaseName(h);
  text(ctx, `Day ${game.day}`, r.x + 100, r.y + 33, { size: 30, font: SERIF });
  text(ctx, formatClock(h), r.x + 100, r.y + 63, { size: 20 });
  text(ctx, phase, r.x + 166, r.y + 63, { size: 20, color: PHASE_COLORS[phase] });
  text(ctx, `Wraiths driven off: ${game.stats.driven}`, r.x + 100, r.y + 85, { size: 13, color: '#6b4a2a' });
}

function drawPack(ctx, game, L) {
  woodPanel(ctx, L.inv.x, L.inv.y, L.inv.w, L.inv.h, 5);
  for (const s of L.slots) {
    const count = game.inventory[s.item];
    const pulse = game.ui.pulse[s.item] ?? 0;
    fillRound(ctx, s.x, s.y, s.w, s.h, 7, count > 0 ? '#f8edd4' : '#e4d5b0');
    ctx.strokeStyle = pulse > 0 ? `rgba(255,190,40,${0.4 + pulse * 0.6})` : '#8a6a42';
    ctx.lineWidth = pulse > 0 ? 4 : 1.5;
    ctx.stroke();
    ctx.globalAlpha = count > 0 ? 1 : 0.38;
    drawItemIcon(ctx, s.item, s.x + s.w / 2, s.y + 26, 36 * (1 + pulse * 0.3));
    ctx.globalAlpha = 1;
    text(ctx, ITEM_NAMES[s.item], s.x + s.w / 2, s.y + s.h - 9, { size: 11, align: 'center', color: BROWN });
    ctx.font = `bold 17px ${SANS}`;
    const bw = Math.max(22, ctx.measureText(String(count)).width + 10);
    fillRound(ctx, s.x + s.w - bw + 4, s.y - 6, bw, 22, 10, count > 0 ? WOOD_DARK : 'rgba(61,38,20,0.5)');
    text(ctx, String(count), s.x + s.w - bw / 2 + 4, s.y + 5, { size: 17, align: 'center', color: '#fff3d6' });
  }
}

/** A card's cost: item icons with counts, green when the pack holds enough, red when not. */
function costLine(ctx, inv, cost, x, y) {
  for (const item of Object.keys(cost)) {
    drawItemIcon(ctx, item, x + 12, y, 24);
    text(ctx, `${cost[item]}`, x + 27, y + 1, { size: 18, color: inv[item] >= cost[item] ? '#2f6a2a' : '#b3302a' });
    x += 56;
  }
}

const PREVIEW = { campfire: [1.3, 74], torch: [1.15, 88], wall: [1.3, 84], hut: [0.56, 88] };

function drawMenu(ctx, game, L) {
  const p = L.panel;
  const building = game.ui.menu === 'build';
  woodPanel(ctx, p.x, p.y, p.w, p.h);
  text(ctx, building ? 'Build' : 'Craft', p.x + 18, p.y + 22, { size: 21, font: SERIF });
  text(ctx, building ? 'click a card or 1-4' : 'click a recipe or 1-2', p.x + p.w - 16, p.y + 23, { size: 13, weight: 'normal', color: BROWN, align: 'right' });
  for (const c of L.cards) {
    const e = c.entry;
    const ok = canAfford(game.inventory, e.cost) && !(e.fire && !litFireNear(game, game.keeper.x, game.keeper.y, 130));
    const chosen = building && game.ui.placing === e.id;
    fillRound(ctx, c.x, c.y, c.w, c.h, 8, chosen ? '#fff4c8' : '#f8edd4');
    ctx.strokeStyle = chosen ? '#e0a020' : '#8a6a42';
    ctx.lineWidth = chosen ? 4 : 1.5;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x + 4, c.y + 4, 90, c.h - 8);
    ctx.clip();
    if (building) {
      const [scale, base] = PREVIEW[e.id];
      ctx.translate(c.x + 49, c.y + base);
      ctx.scale(scale, scale);
      drawBuilding(ctx, { type: e.id, x: 0, y: 0, id: 3, fuel: 80, sapped: 0 }, game.time, 0.6);
    } else drawItemIcon(ctx, e.gives, c.x + 49, c.y + c.h / 2, 58);
    ctx.restore();
    if (!ok) fillRound(ctx, c.x, c.y, c.w, c.h, 8, 'rgba(241,227,190,0.5)');
    keycap(ctx, String(c.i + 1), c.x + 6, c.y + 16, 21);
    text(ctx, e.name, c.x + 102, c.y + 22, { size: 18 });
    costLine(ctx, game.inventory, e.cost, c.x + 100, c.y + 52);
    text(ctx, e.about, c.x + 102, c.y + 80, { size: 12.5, weight: 'normal', color: BROWN });
  }
  text(ctx, building ? 'Then click the ground; Esc to stop' : 'Meals cook only beside a lit campfire', p.x + p.w / 2, p.y + p.h - 17, { size: 12.5, align: 'center', color: BROWN });
}

/** What E or the mouse will do right now, else the most useful tip for the moment. */
function promptFor(game) {
  const k = game.keeper;
  const inv = game.inventory;
  if (!k.alive) return null;
  if (game.ui.placing) return { keys: ['Click'], text: `Place ${BUILDS.find((b) => b.id === game.ui.placing).name}`, sub: 'Right-click or Esc to stop placing' };
  if (k.resting) return { keys: ['E'], text: 'Stand up', sub: 'Resting heals you; hunger still drains' };
  const use = interactTarget(game);
  const node = gatherTarget(game, null);
  if (use && (!node || use.d <= Math.hypot(node.x - k.x, node.y - k.y) - node.reach - k.r)) {
    return { keys: ['E'], text: interactLabel(game, use.b), sub: use.b.type === 'campfire' && use.b.fuel > 0 ? 'Cook berries into meals here: Craft (C)' : '' };
  }
  if (game.wraiths.some((w) => w.state !== 'fade' && Math.hypot(w.x - k.x, w.y - k.y) < 240)) {
    return { keys: ['Space', 'Click'], text: 'Swing at the wraiths!', sub: 'Or get into the fire\'s light: they will not enter it' };
  }
  if (node) return { keys: ['Hold E'], text: NODE_KINDS[node.kind].verb, sub: 'or hold the mouse button on it' };
  const fires = game.buildings.filter((b) => b.type === 'campfire');
  const tip = (keys, words) => ({ keys, text: words, sub: '' });
  if (k.hunger < 30) return inv.meals + inv.berries > 0 ? tip(['F'], 'Eat: you are getting hungry') : tip([], 'Hungry! Pick berries from a bush');
  if (isNight(game.hour) && !game.lights.some((L) => Math.hypot(L.x - k.x, L.y - k.y) < L.r)) return tip([], 'Get back into the light!');
  if (fires.length === 0) return inv.wood >= 4 ? tip(['B'], 'Build a campfire before night') : tip(['Hold E'], 'Chop wood: a campfire takes 4');
  if (fires.every((f) => f.fuel <= 0)) return tip(['E'], 'Relight your campfire with wood');
  if (game.hour > 16.5 && game.hour < 20) return tip([], 'Night is near: stock wood for the fire');
  if (inv.wood >= 2 && inv.planks < 2 && !game.buildings.some((b) => b.type === 'wall')) return tip(['C'], 'Craft planks to build walls');
  return tip([], 'Gather by day, build by dusk, keep the fire alive');
}

function drawPrompt(ctx, game, L) {
  const p = promptFor(game);
  const w = Math.min(430, L.inv.x - 30);
  if (!p || w < 180) return;
  const h = p.sub ? 62 : 46;
  const y = game.view.h - h - 18;
  woodPanel(ctx, 14, y, w, h, 5);
  let x = 28;
  const ty = y + (p.sub ? 22 : h / 2);
  for (const key of p.keys) x += keycap(ctx, key, x, ty, 22) + 8;
  text(ctx, p.text, x, ty, { size: 16 });
  if (p.sub) text(ctx, p.sub, 28, y + 46, { size: 12, weight: 'normal', color: BROWN });
}

/** The big ribbon for dawn ("Day 2 - you survived the night") and nightfall. */
function drawBanner(ctx, game) {
  const b = game.ui.banner;
  if (!b) return;
  const label = `${b.title} — ${b.sub}`;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, b.t / 0.45, (b.life - b.t) / 0.9));
  ctx.font = `bold 38px ${SERIF}`;
  const w = ctx.measureText(label).width + 90;
  const h = 76;
  const x = (game.view.w - w) / 2;
  const y = 132 - (1 - Math.min(1, b.t / 0.45)) * 24;
  ctx.fillStyle = WOOD_DARK;
  for (const side of [-1, 1]) {
    const ex = side < 0 ? x + 8 : x + w - 8;
    ctx.beginPath();
    ctx.moveTo(ex, y + 14);
    ctx.lineTo(ex + side * 46, y + 10);
    ctx.lineTo(ex + side * 30, y + h / 2 + 4);
    ctx.lineTo(ex + side * 46, y + h - 2);
    ctx.lineTo(ex, y + h - 6);
    ctx.fill();
  }
  woodPanel(ctx, x, y, w, h, 7);
  text(ctx, label, game.view.w / 2, y + h / 2 + 2, { size: 38, font: SERIF, align: 'center', color: b.sub.startsWith('you survived') ? '#7a3412' : '#262a5c' });
  ctx.restore();
}

/** A short note at the top centre (below a banner when one shows), clear of the keeper. */
function drawNote(ctx, game) {
  const n = game.ui.note;
  if (!n) return;
  ctx.font = `bold 16px ${SANS}`;
  const w = ctx.measureText(n.text).width + 40;
  const x = (game.view.w - w) / 2;
  const y = game.ui.banner ? 222 : 22;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (2.8 - n.t) / 0.5));
  woodPanel(ctx, x, y, w, 40, 4);
  text(ctx, n.text, x + w / 2, y + 21, { size: 16, align: 'center' });
  ctx.restore();
}

/** Red arrows on the screen's edge pointing at wraiths that are coming but not yet in view. */
function drawEdgeWarnings(ctx, game) {
  const v = game.view;
  const k = game.keeper;
  const [cx, cy] = [v.w / 2, v.h / 2];
  for (const w of game.wraiths) {
    if (w.state === 'fade') continue;
    const sx = (w.x - v.left) * v.zoom;
    const sy = (w.y - 26 - v.top) * v.zoom;
    const d = Math.hypot(w.x - k.x, w.y - k.y);
    if ((sx > -10 && sx < v.w + 10 && sy > -10 && sy < v.h + 10) || d > 1100) continue;
    const ang = Math.atan2(sy - cy, sx - cx);
    // Ride the edge, kept clear of the HUD's top and bottom rows.
    const ex = Math.max(44, Math.min(v.w - 44, cx + Math.cos(ang) * v.w));
    const ey = Math.max(132, Math.min(v.h - 118, cy + Math.sin(ang) * v.w));
    const reach = Math.min(Math.abs((ex - cx) / (Math.cos(ang) || 1e-6)), Math.abs((ey - cy) / (Math.sin(ang) || 1e-6)));
    const near = 1 - Math.min(1, Math.max(0, (d - 400) / 700));
    const s = 0.85 + near * 0.55;
    ctx.save();
    ctx.translate(cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 30 * s);
    glow.addColorStop(0, `rgba(255,40,20,${0.45 * (0.5 + near * 0.5)})`);
    glow.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-30 * s, -30 * s, 60 * s, 60 * s);
    ctx.rotate(ang);
    ctx.globalAlpha = Math.min(1, 0.75 + 0.45 * (0.6 + 0.4 * Math.sin(game.time * 9 + w.id)) * near);
    ctx.beginPath();
    ctx.moveTo(18 * s, 0);
    ctx.lineTo(-10 * s, -15 * s);
    ctx.lineTo(-3 * s, 0);
    ctx.lineTo(-10 * s, 15 * s);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2a0806';
    ctx.stroke();
    ctx.fillStyle = w.kind === 'gloam' ? '#ff6a2a' : '#ff3b30';
    ctx.fill();
    ctx.restore();
  }
}

/** The in-game cursor: a ring that turns green over something the keeper can gather. */
function drawCursor(ctx, game) {
  const p = game.pointer;
  if (!p.active || game.ui.placing) return;
  const color = gatherTarget(game, p) ? '#8dff7a' : '#ffffff';
  ctx.save();
  ctx.translate(p.x, p.y);
  for (const [stroke, width] of [['rgba(30,18,8,0.8)', 4], [color, 2]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fillRect(-1.5, -1.5, 3, 3);
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(12, -1, 6, 2);
  }
  ctx.restore();
}

/** Marks over the world, drawn above the dark: the gather ring and the fuel left in nearby fires. */
export function drawWorldMarkers(ctx, game) {
  const g = game.gather;
  const k = game.keeper;
  if (g.node && g.progress > 0) {
    const n = g.node;
    const item = NODE_KINDS[n.kind].item;
    const [x, y] = [n.x, n.y - (n.kind === 'tree' ? 98 * n.size : 56 * n.size)];
    ctx.beginPath();
    ctx.arc(x, y, 23, 0, TAU);
    ctx.fillStyle = 'rgba(34,22,10,0.68)';
    ctx.fill();
    ctx.lineCap = 'round';
    for (const [color, width, frac] of [['rgba(241,227,190,0.35)', 5, 1], [ITEM_COLORS[item], 6, Math.min(1, g.progress)]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x, y, 17, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
      ctx.stroke();
    }
    drawItemIcon(ctx, item, x, y, 20);
  }
  for (const b of game.buildings) {
    if ((b.type !== 'campfire' && b.type !== 'torch') || Math.hypot(b.x - k.x, b.y - k.y) > 320) continue;
    const frac = b.fuel / (b.type === 'campfire' ? FIRE : TORCH).max;
    const w = b.type === 'torch' ? 34 : 54;
    const [x, y] = [b.x - w / 2, b.y - (b.type === 'torch' ? 74 : 62)];
    fillRound(ctx, x - 2, y - 2, w + 4, 10, 4, 'rgba(34,22,10,0.75)');
    fillRound(ctx, x, y, Math.max(0, w * Math.min(1, frac)), 6, 3, frac > 0.3 ? '#ffb347' : frac > 0 ? '#ff5a3a' : '#5a4a40');
    if ((b.sapped ?? 0) > 0 && b.fuel > 0) text(ctx, 'feeding!', b.x, y - 11, { size: 12, align: 'center', color: '#c9b8ff', outline: 'rgba(20,10,30,0.9)' });
  }
}
