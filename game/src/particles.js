// Effects that make every action read at once: wood chips, leaves, stone sparks, smoke, dust and
// wraith wisps, and the floating labels ("+1 Wood") that rise from whatever was gathered.
import { drawItemIcon } from './art.js';
import { createRandom } from './random.js';

/** Per kind: gravity (negative rises), air drag, the share of life spent fading out, growth, glow. */
const KINDS = {
  chip: [560, 1.4, 0.3, 0], leaf: [50, 2.4, 0.4, 0], berry: [560, 1.2, 0.3, 0], dust: [0, 3, 0.6, 12],
  smoke: [-30, 1, 0.7, 13], wisp: [-16, 2.2, 0.6, 10], spark: [-70, 1.2, 0.5, 0, true],
};

export function createEffects(seed) {
  return { parts: [], floaters: [], rng: createRandom(seed ^ 0xa5a5a5) };
}

/** Throws `count` particles of `kind` from (x, y), up and out. */
export function burst(fx, x, y, kind, count, { colors, speed = 120, up = 140, size = 3, life = 0.7, spread = Math.PI * 2, angle = 0 }) {
  const r = fx.rng;
  for (let i = 0; i < count; i += 1) {
    const a = angle + (r.next() - 0.5) * spread;
    const s = speed * (0.4 + r.next() * 0.8);
    fx.parts.push({
      kind, x, y, z: 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: up * (0.5 + r.next() * 0.7),
      life: 0, max: life * (0.7 + r.next() * 0.6), size: size * (0.7 + r.next() * 0.6),
      color: colors[i % colors.length], rot: r.next() * 6.28, spin: (r.next() - 0.5) * 12,
    });
  }
}

/** A label that pops and rises from (x, y): "+1 Wood", "Driven off!", "Built Campfire". */
export function floatText(fx, x, y, text, color, icon = null) {
  fx.floaters.push({ x, y, text, color, icon, t: 0, life: 1.3 });
}

export function updateEffects(fx, dt) {
  fx.parts = fx.parts.filter((p) => (p.life += dt) < p.max);
  for (const p of fx.parts) {
    const [gravity, drag, , grow] = KINDS[p.kind];
    const slow = Math.exp(-drag * dt);
    p.vx *= slow;
    p.vy *= slow;
    p.vz -= gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.z < 0 && gravity > 0) Object.assign(p, { z: 0, vz: p.vz * -0.35, vx: p.vx * 0.5, vy: p.vy * 0.5 });
    p.rot += p.spin * dt;
    p.size += grow * dt;
  }
  fx.floaters = fx.floaters.filter((f) => (f.t += dt) < f.life);
}

/** Draws the particles of one pass: the world pass (glow false) or the glow pass after the dark. */
export function drawParticles(ctx, fx, glow) {
  ctx.save();
  if (glow) ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.parts) {
    const k = KINDS[p.kind];
    if (!!k[4] !== glow) continue;
    ctx.globalAlpha = Math.min(1, (p.max - p.life) / (p.max * k[2]));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.kind === 'chip') {
      ctx.save();
      ctx.translate(p.x, p.y - p.z);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      ctx.restore();
      continue;
    }
    if (p.kind === 'leaf') ctx.ellipse(p.x, p.y - p.z, p.size, p.size * 0.5, p.rot, 0, Math.PI * 2);
    else ctx.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawFloaters(ctx, fx) {
  ctx.font = 'bold 21px "Trebuchet MS", "Noto Sans", "DejaVu Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  for (const f of fx.floaters) {
    const p = f.t / f.life;
    const pop = p < 0.12 ? 1 + (1 - p / 0.12) * 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = p > 0.72 ? 1 - (p - 0.72) / 0.28 : 1;
    ctx.translate(f.x, f.y - 44 * (1 - (1 - p) * (1 - p)));
    ctx.scale(pop, pop);
    let x = -(ctx.measureText(f.text).width + (f.icon ? 26 : 0)) / 2;
    if (f.icon) {
      drawItemIcon(ctx, f.icon, x + 11, 0, 24);
      x += 26;
    }
    ctx.strokeStyle = 'rgba(38,24,12,0.92)';
    ctx.strokeText(f.text, x, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, 1);
    ctx.restore();
  }
}
