// The look of the vale, drawn in code: round oaks and tiered pines, berry bushes, rocks, tall
// grass, the keeper, both kinds of wraith, hares, every building, the hatchet's swing and the item
// icons the HUD and pickup labels share. Everything stands on its base point (x, y). Trees, bushes
// and rocks are painted once into cached sprites; what moves is drawn fresh every frame.

const TAU = Math.PI * 2;
const sprites = new Map();
/** Screen pixels per world unit: cached sprites are painted at exactly this, then copied 1:1. */
let res = 1.2;

export function setSpriteScale(px) {
  if (Math.abs(px - res) < 0.001) return;
  res = px;
  sprites.clear();
}

function paint(ctx, color) {
  ctx.fillStyle = color;
  ctx.fill();
}
function blob(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  paint(ctx, color);
}
function oval(ctx, x, y, rx, ry, color, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  paint(ctx, color);
}
function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function poly(ctx, pts, ox, oy, k, color) {
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(ox + px * k, oy + py * k) : ctx.moveTo(ox + px * k, oy + py * k)));
  ctx.closePath();
  paint(ctx, color);
}

/** A rounded rectangle path (filled or stroked by the caller). */
export function roundRect(ctx, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
}

export function drawShadow(ctx, x, y, rx, ry, alpha = 0.26) {
  oval(ctx, x, y, rx, ry, `rgba(16,28,12,${alpha})`);
}

/** Paints `draw` (world units, base point at 0,0) once into an offscreen canvas; reuses it after. */
function sprite(key, w, h, ax, ay, draw) {
  let s = sprites.get(key);
  if (!s) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * res);
    c.height = Math.ceil(h * res);
    const g = c.getContext('2d');
    g.scale(res, res);
    g.translate(ax, ay);
    draw(g);
    s = { c, ax, ay };
    sprites.set(key, s);
  }
  return s;
}
/** Copies a sprite onto whole screen pixels (the world transform is pixel-snapped too). */
function stamp(ctx, s, x, y) {
  ctx.drawImage(s.c, Math.round((x - s.ax) * res) / res, Math.round((y - s.ay) * res) / res, s.c.width / res, s.c.height / res);
}
const q = (v, steps) => Math.round(v * steps) / steps;
const shakeOf = (n, time) => (n.shake > 0 ? Math.sin(time * 70) * n.shake * 3 : 0);

// ---- trees, bushes, rocks, grass ----

const OAK_BLOBS = [[-16, -2, 20], [15, -4, 19], [0, -18, 22], [-7, 10, 16], [10, 9, 16]];

function oakCrown(g, s, hue) {
  const h = 92 + hue * 24;
  for (const [bx, by, br] of OAK_BLOBS) blob(g, bx * s, by * s, (br + 2.6) * s, `hsl(${h + 10},44%,14%)`);
  for (const [bx, by, br] of OAK_BLOBS) blob(g, bx * s, by * s, br * s, `hsl(${h + 4},42%,24%)`);
  for (const [bx, by, br] of OAK_BLOBS) blob(g, (bx - 2) * s, (by - 4) * s, br * 0.8 * s, `hsl(${h},44%,33%)`);
  for (const [bx, by, br] of OAK_BLOBS.slice(0, 3)) blob(g, (bx - 5) * s, (by - 8) * s, br * 0.46 * s, `hsl(${h - 8},48%,44%)`);
  g.fillStyle = `hsl(${h - 14},56%,58%)`;
  for (let i = 0; i < 8; i += 1) {
    const a = hue * 40 + i * 2.3;
    const r = (8 + ((i * 7) % 18)) * s;
    g.fillRect(Math.cos(a) * r - 1.5, -8 * s + Math.sin(a) * r * 0.8 - 1.5, 3, 3);
  }
}

function trunk(g, s, h, flare) {
  drawShadow(g, 12 * s, -2, 42 * s * flare, 15 * s * flare, 0.24);
  g.beginPath();
  g.moveTo(-9 * s * flare, 1);
  g.quadraticCurveTo(-4 * s, -6 * s, -5.5 * s, -h * s);
  g.lineTo(5.5 * s, -h * s);
  g.quadraticCurveTo(4 * s, -6 * s, 9 * s * flare, 1);
  paint(g, '#4e3520');
  box(g, -4 * s, (2 - h) * s, 3.5 * s, (h - 6) * s, '#7a5434');
}

function pineCrown(g, s, hue) {
  const h = 138 + hue * 14;
  for (let i = 0; i < 4; i += 1) {
    const base = -(16 + i * 19) * s;
    const half = (31 - i * 6.5) * s;
    const top = base - (36 - i * 3) * s;
    tier(g, base + 2.5 * s, half + 3 * s, top - 3 * s, '#10231a');
    tier(g, base, half, top, `hsl(${h - i * 4},36%,${20 + i * 4}%)`);
    poly(g, [[0, top + 3 * s], [-half * 0.72, base - 1], [-half * 0.18, base - 5 * s]], 0, 0, 1, `hsl(${h - 16},42%,${36 + i * 3}%)`);
  }
}

function tier(g, base, half, top, color) {
  g.beginPath();
  g.moveTo(-half, base);
  for (let i = 1; i <= 5; i += 1) {
    const px = -half + (2 * half * i) / 5;
    g.lineTo(px - half / 5, base + (i % 2 ? 5 : 2));
    g.lineTo(px, base);
  }
  g.lineTo(0, top);
  g.closePath();
  paint(g, color);
}

/** A tree (round oak or tiered pine), a stump once felled. `see` fades the crown over the keeper. */
export function drawTree(ctx, n, time, wind, see) {
  if (n.left <= 0) {
    drawStump(ctx, n);
    return;
  }
  const s = q(n.size, 10);
  const hue = q(n.hue, 5);
  const pine = n.variant === 1;
  const shake = shakeOf(n, time);
  const x = n.x + shake * 0.4;
  stamp(ctx, sprite(`trunk${pine ? 'p' : 'o'}${s}`, 110 * s, 60 * s, 50 * s, 44 * s, (g) => trunk(g, s, pine ? 20 : 34, pine ? 0.75 : 1)), x, n.y);
  const sway = Math.sin(time * 1.15 + n.hue * 9) * (0.7 + wind * 1.8) + shake;
  if (see) ctx.globalAlpha = 0.42;
  if (pine) stamp(ctx, sprite(`pine:${hue}:${s}`, 76 * s, 130 * s, 38 * s, 120 * s, (g) => pineCrown(g, s, hue)), x + sway, n.y);
  else stamp(ctx, sprite(`oak:${hue}:${s}`, 90 * s, 80 * s, 45 * s, 44 * s, (g) => oakCrown(g, s, hue)), x + sway, n.y - 56 * s);
  ctx.globalAlpha = 1;
}

function drawStump(ctx, n) {
  const s = n.size;
  const { x, y } = n;
  drawShadow(ctx, x + 4, y, 15 * s, 5 * s);
  box(ctx, x - 9 * s, y - 11 * s, 18 * s, 11 * s, '#4e3520');
  oval(ctx, x, y, 9 * s, 3.5 * s, '#4e3520');
  oval(ctx, x, y - 11 * s, 9 * s, 4 * s, '#d4ad74');
  oval(ctx, x, y - 11 * s, 5 * s, 2.2 * s, '#b88c58');
  oval(ctx, x, y - 11 * s, 3.6 * s, 1.4 * s, '#d4ad74');
  if (n.regrow > 160) {
    oval(ctx, x + 6 * s, y - 18 * s, 5 * s, 2.6 * s, '#6aa645', -0.6);
    oval(ctx, x + 11 * s, y - 20 * s, 4 * s, 2.2 * s, '#8cc45a', 0.5);
  }
}

const BUSH_BLOBS = [[-12, -9, 12], [11, -10, 12], [0, -19, 13], [-3, -5, 13], [13, -2, 9], [-14, -1, 9]];
const BERRY_SPOTS = [[-9, -14], [6, -21], [12, -8], [-2, -9], [-13, -4], [3, -2], [9, -15], [-5, -21]];

function berry(ctx, x, y, r) {
  blob(ctx, x, y, r + 1, '#4e0c18');
  blob(ctx, x, y, r, '#d8304a');
  blob(ctx, x - r * 0.35, y - r * 0.38, r * 0.36, '#ffd6dc');
}

export function drawBush(ctx, n, time) {
  const s = q(n.size, 10);
  const count = n.left > 0 ? Math.min(BERRY_SPOTS.length, n.left + 2) : 0;
  const art = sprite(`bush${s}:${count}`, 70 * s, 50 * s, 34 * s, 38 * s, (g) => {
    drawShadow(g, 5, 1, 25 * s, 8 * s);
    for (const [bx, by, br] of BUSH_BLOBS) blob(g, bx * s, by * s, (br + 2.2) * s, '#1d371c');
    for (const [bx, by, br] of BUSH_BLOBS) blob(g, bx * s, by * s, br * s, '#386a2f');
    for (const [bx, by, br] of BUSH_BLOBS) blob(g, (bx - 2) * s, (by - 3) * s, br * 0.6 * s, '#528b3f');
    for (let i = 0; i < count; i += 1) berry(g, BERRY_SPOTS[i][0] * s, BERRY_SPOTS[i][1] * s, 3.7 * s);
  });
  stamp(ctx, art, n.x + shakeOf(n, time) * 0.7, n.y);
}

function rockPoints(variant, hue, s) {
  const pts = [];
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * TAU;
    const r = 1 + 0.16 * Math.sin(i * 2.1 + hue * 10) + 0.08 * Math.sin(i * 4.3 + variant);
    pts.push([Math.cos(a) * 24 * s * r, Math.sin(a) * 15 * s * r]);
  }
  return pts;
}

export function drawRock(ctx, n, time) {
  const x = n.x + shakeOf(n, time) * 0.4;
  const y = n.y;
  if (n.left <= 0) {
    for (let i = 0; i < 3; i += 1) {
      oval(ctx, x - 10 + i * 10, y - 2 + (i % 2) * 3, 5.5, 3.6, '#5f646b');
      oval(ctx, x - 11 + i * 10, y - 3 + (i % 2) * 3, 3.6, 2.2, '#9aa0a8');
    }
    return;
  }
  const s = q(n.size * (0.62 + 0.38 * (n.left / n.max)), 10);
  const hue = q(n.hue, 5);
  const art = sprite(`rock:${n.variant}:${hue}:${s}`, 66 * s, 48 * s, 32 * s, 34 * s, (g) => {
    const pts = rockPoints(n.variant, hue, s);
    drawShadow(g, 7 * s, 1, 27 * s, 9 * s, 0.3);
    const cy = -13 * s;
    poly(g, pts, 0, cy, 1.09, '#33373c');
    poly(g, pts, 0, cy, 1, '#7d838b');
    poly(g, pts, -3 * s, cy - 6 * s, 0.7, '#a7adb4');
    poly(g, pts, -7 * s, cy - 9 * s, 0.32, '#cbd0d6');
    g.strokeStyle = '#4b5056';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(3 * s, cy - 8 * s);
    g.lineTo(8 * s, cy - s);
    g.lineTo(5 * s, cy + 6 * s);
    g.stroke();
    if (n.variant === 1) oval(g, -6 * s, cy - 9 * s, 9 * s, 3.6 * s, '#6f8f3e');
  });
  stamp(ctx, art, x, y);
}

/** Tall grass: every tuft in view in two strokes (two shades), swaying, parting round the keeper. */
export function drawTufts(ctx, tufts, time, wind, keeper) {
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const shade of [0, 1]) {
    ctx.strokeStyle = shade ? '#5d9a3f' : '#78b04d';
    ctx.beginPath();
    for (const t of tufts) {
      if ((t.hue > 0.5 ? 1 : 0) !== shade) continue;
      const dx = t.x - keeper.x;
      const bend = Math.abs(dx) < 22 && Math.abs(t.y - keeper.y) < 12 ? Math.sign(dx || 1) * 8 * (1 - Math.abs(dx) / 22) : 0;
      const sway = Math.sin(time * 2.1 + t.phase) * (1.5 + wind * 4) + bend;
      const s = t.size;
      for (let i = 0; i < 5; i += 1) {
        const bx = t.x + (i - 2) * 3 * s;
        const h = (11 + ((i * 5 + t.hue * 10) % 7)) * s;
        ctx.moveTo(bx, t.y);
        ctx.quadraticCurveTo(bx + sway * 0.3, t.y - h * 0.6, bx + (i - 2) * 2.5 * s + sway, t.y - h);
      }
    }
    ctx.stroke();
  }
}

// ---- the keeper ----

const KEEPER = { cloak: '#2f7480', cloakDark: '#1d4f58', hood: '#25616b', scarf: '#ee7a2c', skin: '#f2c9a0', boot: '#4a3426', belt: '#5a3a20' };
const KEEPER_FLASH = { cloak: '#ffffff', cloakDark: '#ffd0c8', hood: '#ffe6e0', scarf: '#ffffff', skin: '#ffffff', boot: '#ffd0c8', belt: '#ffd0c8' };
const SWING_SECONDS = 0.3;

function swingAngle(k) {
  const dir = Math.cos(k.swingAim) >= 0 ? 1 : -1;
  const p = 1 - k.swing / SWING_SECONDS;
  return { dir, start: k.swingAim - 1.25 * dir, sweep: 2.5 * dir * (1 - (1 - p) * (1 - p)), p };
}

function drawHatchet(ctx, k, x, y) {
  let angle = k.facing > 0 ? -0.95 : Math.PI + 0.95;
  if (k.swing > 0) {
    const s = swingAngle(k);
    angle = s.start + s.sweep;
  } else if (k.chop > 0) angle = k.aim - 1.1 * k.facing * Math.sin((k.chop / 0.2) * Math.PI);
  const hx = x + Math.cos(angle) * 7;
  const hy = y - 19 + Math.sin(angle) * 4;
  const ex = hx + Math.cos(angle) * 19;
  const ey = hy + Math.sin(angle) * 19;
  ctx.lineCap = 'round';
  for (const [color, width] of [['#3d2614', 5], ['#9a6a3e', 3]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(angle);
  const f = k.facing;
  poly(ctx, [[-6, -1.5 * f], [5, -1.5 * f], [7, -10 * f], [-8, -9 * f]], 0, 0, 1, '#3b4047');
  poly(ctx, [[-5, -2.4 * f], [4, -2.4 * f], [5.6, -8.8 * f], [-6.6, -8.2 * f]], 0, 0, 1, '#cfd6de');
  ctx.restore();
  blob(ctx, hx, hy, 3, KEEPER.skin);
}

/** The keeper: hooded teal cloak and orange scarf, hatchet in hand; flashes when struck. */
export function drawKeeper(ctx, k, time) {
  const { x, y } = k;
  if (!k.alive) {
    ctx.globalAlpha = Math.max(0.35, 1 - k.downTime * 0.3);
    drawShadow(ctx, x, y, 18, 5, 0.3);
    oval(ctx, x - 2, y - 6, 15, 7, KEEPER.cloak);
    oval(ctx, x + 13, y - 7, 6.5, 6, KEEPER.hood);
    oval(ctx, x - 4, y - 8, 6, 3, KEEPER.scarf);
    ctx.globalAlpha = 1;
    return;
  }
  const flash = k.flash > 0 && Math.floor(k.flash * 28) % 2 === 0;
  const c = flash ? KEEPER_FLASH : KEEPER;
  if (k.invuln > 0 && !flash && Math.floor(k.invuln * 14) % 2 === 0) ctx.globalAlpha = 0.65;
  const bob = k.moving ? Math.abs(Math.sin(k.step)) * 2 : Math.sin(time * 2.2) * 0.5;
  const f = k.facing;
  const away = Math.sin(k.aim) < -0.6 && !k.resting;
  const sit = k.resting ? 7 : 0;
  drawShadow(ctx, x, y, 12, 4.5, 0.34);
  if (!k.resting) {
    const stride = k.moving ? Math.sin(k.step) * 3.5 : 0;
    oval(ctx, x - 4 + stride * 0.5, y - 2 - Math.max(0, stride) * 0.6, 3.8, 2.7, c.boot);
    oval(ctx, x + 4 - stride * 0.5, y - 2 - Math.max(0, -stride) * 0.6, 3.8, 2.7, c.boot);
  }
  if (away) drawHatchet(ctx, k, x, y - bob + sit);
  const by = y - 3 - bob + sit;
  ctx.beginPath();
  ctx.moveTo(x - 11, by);
  ctx.quadraticCurveTo(x - 12, by - 14, x - 7, by - 23);
  ctx.lineTo(x + 7, by - 23);
  ctx.quadraticCurveTo(x + 12, by - 14, x + 11, by);
  ctx.quadraticCurveTo(x, by + 3.5, x - 11, by);
  paint(ctx, c.cloak);
  ctx.beginPath();
  ctx.moveTo(x + 3, by + 1.5);
  ctx.quadraticCurveTo(x + 8, by - 12, x + 6, by - 22);
  ctx.lineTo(x + 7, by - 23);
  ctx.quadraticCurveTo(x + 12, by - 14, x + 11, by);
  paint(ctx, c.cloakDark);
  box(ctx, x - 10, by - 10, 20, 2.6, c.belt);
  roundRect(ctx, x - 8.5, by - 25.5, 17, 5.5, 2.5);
  paint(ctx, c.scarf);
  const flutter = Math.sin(time * 9 + k.step) * 2;
  poly(ctx, [[x - f * 4, by - 22], [x - f * 14, by - 12 + flutter], [x - f * 9, by - 13]], 0, 0, 1, c.scarf);
  const hy = by - 31;
  blob(ctx, x, hy, 9, '#173f46');
  blob(ctx, x, hy, 8, c.hood);
  if (!away) {
    blob(ctx, x + f * 1.8, hy + 1.6, 5.8, c.skin);
    blob(ctx, x + f * 3.4 - 2.2, hy + 1.6, 1.1, '#2a1e14');
    blob(ctx, x + f * 3.4 + 2.2, hy + 1.6, 1.1, '#2a1e14');
  }
  poly(ctx, [[x - f * 5, hy - 6], [x - f * 13, hy + 1], [x - f * 12, hy + 6], [x - f * 6, hy + 2]], 0, 0, 1, c.hood);
  if (!away) drawHatchet(ctx, k, x, y - bob + sit);
  ctx.globalAlpha = 1;
}

/** The hatchet's bright arc while a swing is in the air (drawn over the dark). */
export function drawSwingArc(ctx, k) {
  if (k.swing <= 0 || !k.alive) return;
  const s = swingAngle(k);
  ctx.globalAlpha = 1 - s.p * 0.75;
  ctx.lineCap = 'round';
  for (const [color, width, r, from] of [['rgba(170,210,255,0.45)', 16, 56, 0.35], ['rgba(255,255,255,0.92)', 6, 58, 0]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(k.x, k.y - 16, r, s.start + s.sweep * from, s.start + s.sweep, s.dir < 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---- wraiths and hares ----

const WRAITH_LOOK = {
  shade: { s: 1, core: 'rgba(64,48,128,0.97)', edge: 'rgba(12,9,30,0.9)', rim: 'rgba(176,148,255,0.85)', aura: '120,96,255', eye: '170,248,255' },
  gloam: { s: 1.4, core: 'rgba(104,32,56,0.97)', edge: 'rgba(20,6,14,0.92)', rim: 'rgba(255,132,104,0.8)', aura: '255,84,60', eye: '255,154,66' },
};

function wraithAlpha(w) {
  if (w.state === 'rise') return Math.min(1, w.t / 0.9);
  if (w.state === 'fade') return Math.max(0, 1 - w.t / 1.4);
  return 1;
}

function glow(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A wraith: a hooded shroud with a tattered, rippling hem in a cold aura; gloams are larger, horned. */
export function drawWraith(ctx, w, time, keeper) {
  const L = WRAITH_LOOK[w.kind];
  const s = L.s;
  const alpha = wraithAlpha(w);
  if (alpha <= 0) return;
  const x = w.x;
  const hover = Math.sin(w.phase) * 3 * s;
  const top = w.y - 48 * s + hover;
  const hem = w.y - 7 * s + hover;
  const half = 15 * s;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, top + 24 * s, 44 * s, L.aura, 0.34);
  ctx.globalCompositeOperation = 'source-over';
  const grow = w.state === 'rise' ? 0.4 + 0.6 * alpha : w.state === 'fade' ? 1 + (1 - alpha) * 0.5 : 1;
  ctx.translate(x, w.y);
  ctx.scale(grow, grow);
  ctx.translate(-x, -w.y);
  const dx = keeper.x - x;
  const d = Math.hypot(dx, keeper.y - w.y) || 1;
  if (d < 130) {
    const reach = (1 - d / 130) * 26 * s * (dx / d);
    ctx.strokeStyle = L.edge;
    ctx.lineWidth = 6 * s;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * half * 0.75, top + 22 * s);
      ctx.quadraticCurveTo(x + side * half * 1.3, top + 30 * s, x + side * half * 0.6 + reach, top + 28 * s + Math.sin(time * 8 + side) * 3);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.moveTo(x - half, hem);
  ctx.bezierCurveTo(x - half * 1.12, hem - 16 * s, x - half * 0.98, top + 9 * s, x, top);
  ctx.bezierCurveTo(x + half * 0.98, top + 9 * s, x + half * 1.12, hem - 16 * s, x + half, hem);
  for (let i = 1; i <= 6; i += 1) {
    const px = x + half - (2 * half * i) / 6;
    const wave = Math.sin(time * 6 + i * 1.7 + w.phase) * 3 * s;
    ctx.lineTo(px + half / 6, hem + (i % 2 ? 10 : 3) * s + wave);
    ctx.lineTo(px, hem + wave * 0.5);
  }
  ctx.closePath();
  const body = ctx.createRadialGradient(x, top + 16 * s, 2, x, top + 16 * s, 36 * s);
  body.addColorStop(0, L.core);
  body.addColorStop(1, L.edge);
  paint(ctx, body);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = L.rim;
  ctx.stroke();
  if (w.flash > 0) paint(ctx, `rgba(255,255,255,${Math.min(1, w.flash) * 0.85})`);
  if (w.kind === 'gloam') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 6 * s, top + 6 * s);
      ctx.quadraticCurveTo(x + side * 21 * s, top - s, x + side * 17 * s, top - 17 * s);
      ctx.quadraticCurveTo(x + side * 13 * s, top - 4 * s, x + side * 1.5 * s, top + 3 * s);
      ctx.closePath();
      paint(ctx, w.flash > 0 ? '#ffffff' : '#1c0b12');
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Two slanted, glowing eyes that watch the keeper, drawn through the dark. */
export function drawWraithEyes(ctx, w, time, keeper) {
  const L = WRAITH_LOOK[w.kind];
  const s = L.s;
  const alpha = wraithAlpha(w);
  if (alpha <= 0.02) return;
  const x = w.x + Math.max(-2.2, Math.min(2.2, (keeper.x - w.x) * 0.03)) * s;
  const y = w.y - 32 * s + Math.sin(w.phase) * 3 * s;
  const open = Math.sin(time * 0.9 + w.id * 3.1) > 0.985 ? 0.15 : 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, 20 * s, L.eye, 0.5 * alpha);
  for (const side of [-1, 1]) {
    oval(ctx, x + side * 5.4 * s, y, 3.8 * s, 2.3 * s * open, `rgba(${L.eye},${alpha})`, side * 0.38);
    oval(ctx, x + side * 5.4 * s, y, 1.9 * s, 1.2 * s * open, `rgba(255,255,255,${alpha})`, side * 0.38);
  }
  ctx.restore();
}

export function drawHare(ctx, h) {
  if (h.shown < 0.05) return;
  const x = h.x;
  const y = h.y - h.z;
  const d = h.dir;
  ctx.globalAlpha = h.shown;
  drawShadow(ctx, h.x, h.y, 8, 3, 0.25);
  oval(ctx, x, y - 6, 8.5, 5.8, '#8f7152');
  oval(ctx, x - d * 7.5, y - 7, 2.7, 2.7, '#f4efe6');
  oval(ctx, x + d * 6.5, y - 10, 4.6, 4.1, '#9a7b5a');
  for (const e of [0, 2.4]) {
    oval(ctx, x + d * (4.5 + e), y - 18, 1.9, 5.8, '#7f6046', -d * 0.25);
    oval(ctx, x + d * (4.5 + e), y - 18, 0.8, 4, '#dca39b', -d * 0.25);
  }
  blob(ctx, x + d * 8.4, y - 11, 1.1, '#1d140c');
  ctx.globalAlpha = 1;
}

// ---- buildings ----

/** A flame of layered tongues; `sapped` turns its outer edge cold while wraiths feed on it. */
export function drawFlame(ctx, x, y, size, time, seed, sapped) {
  for (const [color, k] of [[sapped ? '#7464ff' : '#e2452a', 1], ['#ff9a2e', 0.74], ['#ffe07a', 0.48], ['#fffadf', 0.24]]) {
    for (let i = -1; i <= 1; i += 1) {
      const h = size * k * (1 + 0.2 * Math.sin(time * 13 + i * 2.3 + seed) + 0.1 * Math.sin(time * 23 + i)) * (i === 0 ? 1.15 : 0.8);
      const w = size * 0.42 * k;
      const fx = x + i * size * 0.32 * k;
      ctx.beginPath();
      ctx.moveTo(fx - w, y);
      ctx.quadraticCurveTo(fx - w * 1.05, y - h * 0.55, fx + Math.sin(time * 7 + i + seed) * size * 0.12, y - h);
      ctx.quadraticCurveTo(fx + w * 1.05, y - h * 0.55, fx + w, y);
      ctx.quadraticCurveTo(fx, y + w * 0.5, fx - w, y);
      paint(ctx, color);
    }
  }
}

function log(ctx, x, y, angle, len, lit) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  roundRect(ctx, -len / 2 - 1, -5, len + 2, 10, 4);
  paint(ctx, '#3d2614');
  roundRect(ctx, -len / 2, -4, len, 8, 3.5);
  paint(ctx, '#6e4526');
  oval(ctx, len / 2, 0, 2.6, 4, lit ? '#ffb057' : '#c9a06a');
  ctx.restore();
}

export function drawCampfire(ctx, b, time) {
  const { x, y } = b;
  const lit = b.fuel > 0;
  drawShadow(ctx, x, y + 2, 27, 9, 0.3);
  const stones = (front) => {
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU;
      if (Math.sin(a) >= 0 !== front) continue;
      const sx = x + Math.cos(a) * 21;
      const sy = y - 2 + Math.sin(a) * 9;
      oval(ctx, sx, sy, 6.5, 5, '#4b5056');
      oval(ctx, sx - 0.5, sy - 1, 5.2, 3.6, i % 2 ? '#8d939b' : '#a7adb4');
    }
  };
  stones(false);
  oval(ctx, x, y - 2, 16, 6.5, lit ? '#7a2c10' : '#2e2622');
  log(ctx, x, y - 4, 0.42, 30, lit);
  log(ctx, x, y - 4, -0.42, 30, lit);
  if (lit) drawFlame(ctx, x, y - 6, 13 + 17 * Math.min(1, b.fuel / 90), time, b.id, (b.sapped ?? 0) > 0);
  else oval(ctx, x, y - 6, 7, 3, '#5a4a40');
  stones(true);
}

export function drawTorch(ctx, b, time) {
  const { x, y } = b;
  drawShadow(ctx, x + 3, y, 10, 3.6, 0.3);
  oval(ctx, x - 5, y - 1, 4.5, 3.2, '#7f858d');
  oval(ctx, x + 5, y, 4.5, 3.2, '#9aa0a8');
  for (const [bx, by, bw, bh, color] of [[-4, -37, 8, 37, '#3d2614'], [-3, -36, 6, 36, '#6e4526'], [-3, -36, 2, 36, '#93623a'], [-6, -46, 12, 11, '#3d2614'], [-5, -45, 10, 9, '#b07a42'], [-5, -42, 10, 1.5, '#6b4423']]) box(ctx, x + bx, y + by, bw, bh, color);
  if (b.fuel > 0) drawFlame(ctx, x, y - 45, 10 + 4 * Math.min(1, b.fuel / 30), time, b.id, false);
  else oval(ctx, x, y - 46, 4, 2, '#2e2622');
}

export function drawWall(ctx, b) {
  const x0 = b.x - 20;
  const y = b.y;
  drawShadow(ctx, b.x + 5, y + 1, 25, 5.5, 0.32);
  for (let i = 0; i < 4; i += 1) {
    const px = x0 + 1 + i * 9.6;
    const h = 42 + ((i * 7 + b.id * 3) % 4) * 2;
    box(ctx, px - 1, y - h, 10, h + 1, '#3d2614');
    poly(ctx, [[px - 1, y - h + 0.5], [px + 4, y - h - 10], [px + 9, y - h + 0.5]], 0, 0, 1, '#3d2614');
    box(ctx, px, y - h, 8, h, '#8a5a33');
    box(ctx, px + 0.8, y - h, 2.4, h, '#b07a46');
    box(ctx, px + 5.6, y - h, 2.4, h, '#5e3a1e');
    poly(ctx, [[px + 0.5, y - h], [px + 4, y - h - 8], [px + 7.5, y - h]], 0, 0, 1, '#c08a55');
  }
  for (const band of [14, 32]) {
    box(ctx, x0, y - band + 3, 40, 1.5, '#7a5a2a');
    box(ctx, x0, y - band, 40, 3.5, '#d6b066');
  }
}

/** The hut: plank walls, a thatched roof, a stone chimney and a window lit warm from within. */
export function drawHut(ctx, b, time, glowing) {
  const { x, y } = b;
  drawShadow(ctx, x + 12, y - 2, 86, 20, 0.32);
  box(ctx, x - 62, y - 58, 124, 58, '#3d2614');
  box(ctx, x - 60, y - 56, 120, 56, '#8a5a33');
  for (let i = 1; i < 6; i += 1) box(ctx, x - 60, y - 56 + i * 9.4, 120, 1.6, '#6e4526');
  for (const px of [-63, 54]) box(ctx, x + px, y - 60, 9, 60, '#5e3a1e');
  ctx.beginPath();
  ctx.moveTo(x - 14, y);
  ctx.lineTo(x - 14, y - 32);
  ctx.arc(x, y - 32, 14, Math.PI, 0);
  ctx.lineTo(x + 14, y);
  paint(ctx, '#2a190c');
  ctx.strokeStyle = '#5e3a1e';
  ctx.lineWidth = 3;
  ctx.stroke();
  blob(ctx, x + 8, y - 20, 1.8, '#d6b066');
  // The window, lit warm from within (brighter at night), then the stone chimney.
  const lamp = `rgba(255,${190 + 20 * Math.sin(time * 5)},100,${0.55 + 0.45 * glowing})`;
  for (const [bx, by, bw, bh, color] of [[22, -46, 28, 22, '#3d2614'], [24, -44, 24, 18, lamp], [35, -44, 2, 18, '#3d2614'], [24, -36, 24, 2, '#3d2614'], [30, -132, 17, 30, '#7f858d'], [28, -136, 21, 6, '#5f646b']]) box(ctx, x + bx, y + by, bw, bh, color);
  poly(ctx, [[-80, -50], [80, -50], [60, -118], [-60, -118]], x, y, 1, '#5a3d1a');
  poly(ctx, [[-76, -53], [76, -53], [57, -115], [-57, -115]], x, y, 1, '#c99a4a');
  ctx.strokeStyle = '#a8772f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = -6; i <= 6; i += 1) {
    ctx.moveTo(x + i * 11.5, y - 53);
    ctx.lineTo(x + i * 8.6, y - 114);
  }
  ctx.stroke();
  for (let i = -7; i <= 6; i += 1) poly(ctx, [[i * 11, -53], [i * 11 + 5.5, -46], [i * 11 + 11, -53]], x, y, 1, '#e0b866');
  box(ctx, x - 62, y - 121, 124, 8, '#8a5f2a');
}

/** Draws any building by type (the world, the build ghost and the menu's previews share it). */
export function drawBuilding(ctx, b, time, glowing) {
  if (b.type === 'campfire') drawCampfire(ctx, b, time);
  else if (b.type === 'torch') drawTorch(ctx, b, time);
  else if (b.type === 'wall') drawWall(ctx, b);
  else drawHut(ctx, b, time, glowing);
}

// ---- icons ----

const STONE_ICON = [[-12, 6], [-13, -2], [-6, -10], [5, -11], [13, -3], [12, 7], [2, 11], [-8, 10]];

/** The pack's item icons, plus heart, hammer and pot for the HUD, centred on (x, y). */
export function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, size / 32);
  if (item === 'wood') {
    for (const [ox, oy] of [[-3, 5], [3, -5]]) {
      roundRect(ctx, ox - 15, oy - 6, 28, 12, 5);
      paint(ctx, '#3d2614');
      roundRect(ctx, ox - 14, oy - 5, 26, 10, 4);
      paint(ctx, '#8a5a33');
      box(ctx, ox - 12, oy - 3.5, 20, 2.2, '#ad7444');
      oval(ctx, ox + 12, oy, 5, 6, '#3d2614');
      oval(ctx, ox + 12, oy, 3.8, 4.8, '#e8c48a');
      oval(ctx, ox + 12, oy, 1.6, 2.2, '#b88a50');
    }
  } else if (item === 'stone') {
    poly(ctx, STONE_ICON, 0, 0, 1.12, '#2c3035');
    poly(ctx, STONE_ICON, 0, 0, 1, '#7d838b');
    poly(ctx, STONE_ICON, -2, -3, 0.66, '#a9afb6');
    poly(ctx, STONE_ICON, -5, -5, 0.3, '#d4d9de');
  } else if (item === 'berries') {
    oval(ctx, 5, -11, 7.5, 3.6, '#2d5a26', -0.5);
    oval(ctx, 5, -11, 6, 2.4, '#5a9a44', -0.5);
    berry(ctx, -6, 3, 6.8);
    berry(ctx, 6.5, 4, 6.8);
    berry(ctx, 0, -5, 6.8);
  } else if (item === 'planks') {
    for (const oy of [6, -5]) {
      roundRect(ctx, -15, oy - 5.5, 30, 11, 2);
      paint(ctx, '#5e3a1e');
      roundRect(ctx, -14, oy - 4.5, 28, 9, 1.5);
      paint(ctx, '#dcae6c');
      box(ctx, -11, oy - 1, 16, 1.2, '#b98a52');
      blob(ctx, -10.5, oy, 1.3, '#4a4a4a');
      blob(ctx, 10.5, oy, 1.3, '#4a4a4a');
    }
  } else if (item === 'meals') {
    ctx.strokeStyle = 'rgba(255,250,240,0.85)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const sx of [-5, 1, 7]) {
      ctx.moveTo(sx, -6);
      ctx.quadraticCurveTo(sx - 3, -10, sx, -14);
    }
    ctx.stroke();
    for (const [rx, ry, color] of [[15, 12, '#3d2614'], [13.5, 10.5, '#a8673a']]) {
      ctx.beginPath();
      ctx.ellipse(0, 1, rx, ry, 0, 0, Math.PI);
      paint(ctx, color);
    }
    oval(ctx, 0, 1, 15, 4.6, '#3d2614');
    oval(ctx, 0, 1, 13.5, 3.6, '#d2662a');
    blob(ctx, -5, 0.5, 1.8, '#f0b050');
    blob(ctx, 4, 1.5, 1.8, '#7fa848');
    blob(ctx, 1, -0.5, 1.6, '#e0344f');
  } else if (item === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-18, 0, -14, -15, 0, -7);
    ctx.bezierCurveTo(14, -15, 18, 0, 0, 12);
    paint(ctx, '#5a0f12');
    ctx.scale(0.82, 0.82);
    paint(ctx, '#e0413c');
    blob(ctx, -6, -4, 3, '#ffb3ad');
  } else if (item === 'hammer') {
    ctx.rotate(-0.6);
    box(ctx, -3, -6, 6, 22, '#3d2614');
    box(ctx, -2, -5, 4, 20, '#a8703f');
    roundRect(ctx, -11, -14, 22, 10, 2);
    paint(ctx, '#2c3035');
    roundRect(ctx, -10, -13, 20, 8, 1.5);
    paint(ctx, '#9aa2ab');
  } else if (item === 'pot') {
    oval(ctx, 0, 2, 14, 11, '#2c3035');
    oval(ctx, 0, 2, 12, 9, '#59616b');
    oval(ctx, 0, -5, 13, 3.8, '#2c3035');
    oval(ctx, 0, -5, 11, 2.6, '#d2662a');
    ctx.strokeStyle = '#2c3035';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -8, 10, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.restore();
}
