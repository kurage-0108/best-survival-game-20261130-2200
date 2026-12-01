// The ground under the vale, painted once per 256-unit chunk and cached: meadow grass with dry and
// lush patches and blades, wild flowers, the sandy shore, the pond's water with lily pads and reeds;
// and the water's moving surface (glints, rain rings, reflected stars) painted each frame.
import { WORLD_H, WORLD_W } from './config.js';
import { clamp } from './math.js';
import { createRandom, hash2 } from './random.js';
import { forestAt, pondDepth } from './world.js';

const CHUNK = 256;
const FLOWERS = ['#f4f1e6', '#f2d14b', '#e88fb0', '#9fbef4', '#f6a65a'];
const TAU = Math.PI * 2;

export function createTerrain(world) {
  return { world, chunks: new Map() };
}

/** Draws the cached ground chunks covering the view, painting any not yet painted. */
export function drawGround(ctx, terrain, left, top, w, h) {
  for (let cy = Math.max(0, Math.floor(top / CHUNK)); cy <= Math.min(Math.ceil(WORLD_H / CHUNK) - 1, Math.floor((top + h) / CHUNK)); cy += 1) {
    for (let cx = Math.max(0, Math.floor(left / CHUNK)); cx <= Math.min(Math.ceil(WORLD_W / CHUNK) - 1, Math.floor((left + w) / CHUNK)); cx += 1) {
      const key = cy * 100 + cx;
      if (!terrain.chunks.has(key)) terrain.chunks.set(key, paintChunk(terrain.world, cx, cy));
      ctx.drawImage(terrain.chunks.get(key), cx * CHUNK, cy * CHUNK, CHUNK + 1, CHUNK + 1);
    }
  }
}

function groundColour(world, x, y, depth) {
  const n = world.noise;
  if (depth < 1) {
    const t = clamp((1 - depth) / 0.55, 0, 1);
    const ripple = n.value(x / 40, y / 40) * 10;
    return [84 - 50 * t + ripple * 0.3, 162 - 72 * t + ripple, 170 - 46 * t + ripple];
  }
  const broad = n.value(x / 300, y / 300);
  const patch = n.value(x / 90 + 40, y / 90 + 40);
  const clump = n.value(x / 24 + 7, y / 24 + 3) - 0.5;
  const grain = hash2(x, y, 7) * 14 - 7;
  const lush = clamp(forestAt(world, x, y) - 1, 0, 1);
  const dry = clamp((patch - 0.68) * 4, 0, 1) * (1 - lush);
  const c = [
    84 + broad * 30 + patch * 12 - 22 * lush + 58 * dry + clump * 18 + grain,
    130 + broad * 28 + patch * 14 - 24 * lush + 22 * dry + clump * 20 + grain,
    52 + broad * 10 - 6 * lush + 22 * dry + grain * 0.5,
  ];
  if (depth < 1.16) {
    const sand = clamp((1.16 - depth) / 0.1, 0, 1);
    const wet = clamp((1.035 - depth) / 0.035, 0, 1);
    [212, 196, 140].forEach((s, i) => { c[i] += (s - c[i]) * sand - [40, 38, 28][i] * wet; });
  }
  return c;
}

function paintChunk(world, cx, cy) {
  const canvas = document.createElement('canvas');
  canvas.width = CHUNK;
  canvas.height = CHUNK;
  const g = canvas.getContext('2d');
  const img = g.createImageData(CHUNK, CHUNK);
  const [ox, oy, pond] = [cx * CHUNK, cy * CHUNK, world.pond];
  const nearPond = Math.abs(ox + CHUNK / 2 - pond.x) < pond.rx * 1.6 + CHUNK && Math.abs(oy + CHUNK / 2 - pond.y) < pond.ry * 1.6 + CHUNK;
  const depthAt = (x, y) => (nearPond ? pondDepth(pond, x, y) : 9);
  const data = img.data;
  for (let i = 0; i < CHUNK * CHUNK; i += 1) {
    const [x, y] = [ox + (i % CHUNK), oy + Math.floor(i / CHUNK)];
    const c = groundColour(world, x, y, depthAt(x, y));
    data[i * 4] = c[0];
    data[i * 4 + 1] = c[1];
    data[i * 4 + 2] = c[2];
    data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const rng = createRandom((cx * 7349 + cy * 1913 + world.seed * 31) | 0);
  g.lineCap = 'round';
  g.lineWidth = 1.4;
  for (let i = 0; i < 260; i += 1) {
    const x = rng.range(0, CHUNK);
    const y = rng.range(0, CHUNK);
    if (depthAt(ox + x, oy + y) < 1.12) continue;
    g.strokeStyle = rng.pick(['rgba(60,104,40,0.55)', 'rgba(126,176,82,0.5)', 'rgba(46,84,32,0.5)']);
    const lean = rng.range(-2.5, 2.5);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + lean, y - rng.range(3, 7));
    g.stroke();
  }
  // Wild flowers in the open meadow: four petals round a bright eye.
  for (let i = 0; i < 7; i += 1) {
    const x = rng.range(4, CHUNK - 4);
    const y = rng.range(4, CHUNK - 4);
    if (depthAt(ox + x, oy + y) < 1.18 || forestAt(world, ox + x, oy + y) > 1) continue;
    const c = rng.pick(FLOWERS);
    g.fillStyle = c;
    g.beginPath();
    for (let p = 0; p < 4; p += 1) {
      const [px, py] = [x + Math.cos(p * 1.57) * 1.8, y + Math.sin(p * 1.57) * 1.8];
      g.moveTo(px + 1.6, py);
      g.arc(px, py, 1.6, 0, TAU);
    }
    g.fill();
    g.fillStyle = c === '#f2d14b' ? '#b86a1e' : '#f2d14b';
    g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
  }
  if (nearPond) paintPondEdge(g, rng, ox, oy, depthAt);
  return canvas;
}

/** Lily pads (some in flower) out on the water, and reeds with brown heads along the shore. */
function paintPondEdge(g, rng, ox, oy, depthAt) {
  for (let i = 0; i < 90; i += 1) {
    const x = rng.range(6, CHUNK - 6);
    const y = rng.range(6, CHUNK - 6);
    const d = depthAt(ox + x, oy + y);
    if (d > 0.45 && d < 0.88 && rng.next() < 0.18) {
      g.fillStyle = '#2f6b34';
      g.beginPath();
      g.ellipse(x + 0.6, y + 0.8, 7.5, 5.2, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#58a045';
      g.beginPath();
      g.moveTo(x, y);
      g.ellipse(x, y, 7, 4.8, 0, 0.5, TAU - 0.1);
      g.fill();
      if (rng.next() < 0.3) {
        g.fillStyle = '#f2b8d0';
        g.beginPath();
        g.arc(x - 2, y - 1, 2.4, 0, TAU);
        g.fill();
      }
    } else if (d > 0.98 && d < 1.08 && rng.next() < 0.5) {
      g.strokeStyle = rng.pick(['#3d6b2c', '#4f7f34', '#5c8c3a']);
      g.lineWidth = 1.6;
      g.fillStyle = '#6b4423';
      for (let r = 0; r < 4; r += 1) {
        const rx = x + rng.range(-4, 4);
        const h = rng.range(9, 18);
        g.beginPath();
        g.moveTo(rx, y);
        g.lineTo(rx + rng.range(-2, 2), y - h);
        g.stroke();
        if (rng.next() < 0.35) g.fillRect(rx - 1.5, y - h - 1, 3, 6);
      }
    }
  }
}

/** The pond's live surface: drifting glints by day, rain rings in a shower, stars and moon by night. */
export function drawWater(ctx, world, time, sky, rain) {
  const pond = world.pond;
  ctx.save();
  ctx.beginPath();
  pond.outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.clip();
  ctx.strokeStyle = `rgba(226,246,250,${0.12 + 0.28 * (1 - sky.dark)})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const gx = pond.x + Math.sin(i * 12.9) * pond.rx * 0.75 + Math.sin(time * 0.4 + i) * 10;
    const gy = pond.y + Math.cos(i * 7.3) * pond.ry * 0.75;
    const len = 8 + (i % 4) * 4;
    ctx.moveTo(gx - len, gy);
    ctx.lineTo(gx + len, gy);
  }
  ctx.stroke();
  if (sky.stars > 0.02) {
    for (let i = 0; i < 46; i += 1) {
      const twinkle = 0.5 + 0.5 * Math.sin(time * (1.5 + hash2(i, 3, 99) * 3) + i);
      const r = hash2(i, 4, 99) < 0.2 ? 2 : 1.2;
      ctx.fillStyle = `rgba(255,255,236,${sky.stars * (0.35 + 0.65 * twinkle)})`;
      ctx.fillRect(pond.x + (hash2(i, 1, 99) - 0.5) * 2 * pond.rx - r / 2, pond.y + (hash2(i, 2, 99) - 0.5) * 2 * pond.ry - r / 2, r, r);
    }
    const [mx, my] = [pond.x + pond.rx * 0.32, pond.y - pond.ry * 0.22];
    const moon = ctx.createRadialGradient(mx, my, 0, mx, my, 26);
    moon.addColorStop(0, `rgba(245,245,225,${0.75 * sky.stars})`);
    moon.addColorStop(0.35, `rgba(235,235,215,${0.35 * sky.stars})`);
    moon.addColorStop(1, 'rgba(235,235,215,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(mx - 26, my - 26, 52, 52);
  }
  ctx.strokeStyle = `rgba(220,236,246,${0.45 * rain})`;
  ctx.lineWidth = 1.2;
  for (let i = 0; rain > 0.05 && i < Math.round(26 * rain); i += 1) {
    const cycle = time * 1.6 + i * 0.37;
    const k = cycle - Math.floor(cycle);
    const seed = Math.floor(cycle) * 31 + i;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.ellipse(pond.x + (hash2(seed, 5, 3) - 0.5) * 1.7 * pond.rx, pond.y + (hash2(seed, 6, 3) - 0.5) * 1.7 * pond.ry, 2 + k * 12, 1 + k * 5, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
