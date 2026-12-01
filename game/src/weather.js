// Weather and mood: passing showers (streaks, splashes, quieter light, hungrier fires, quicker
// berries), the wind that sways grass and bends the rain, and fireflies that drift out at dusk.
import { approach, smoothstep } from './math.js';

export function createWeather() {
  return { rain: 0, target: 0, timer: 110, wind: 0, gust: 0, drops: [], splashes: [], flies: [] };
}

export function updateWeather(game, dt) {
  const { weather: w, rng, view } = game;
  if ((w.timer -= dt) <= 0) {
    if (w.target > 0) [w.target, w.timer] = [0, rng.range(110, 230)];
    else if (rng.next() < 0.5) {
      [w.target, w.timer] = [rng.range(0.55, 1), rng.range(35, 70)];
      game.events.push({ type: 'rain' });
    } else w.timer = rng.range(60, 140);
  }
  w.rain = approach(w.rain, w.target, 0.3, dt);
  w.gust += dt;
  w.wind = Math.sin(w.gust * 0.35) * 0.45 + Math.sin(w.gust * 0.93 + 1.7) * 0.2 + w.rain * 0.7;
  // Rain falls in screen space; each drop that lands may leave a splash ring.
  const want = Math.round(200 * w.rain);
  while (w.drops.length < want) w.drops.push({ x: rng.range(-120, view.w + 120), y: rng.range(-view.h, view.h), len: rng.range(16, 28), speed: rng.range(820, 1060) });
  w.drops.length = Math.min(w.drops.length, want);
  for (const d of w.drops) {
    d.y += d.speed * dt;
    d.x += d.speed * w.wind * 0.3 * dt;
    if (d.y <= view.h + 30) continue;
    d.y -= view.h + rng.range(60, 160);
    d.x = rng.range(-120, view.w + 120);
    if (rng.next() < 0.6) w.splashes.push({ x: rng.range(0, view.w), y: rng.range(30, view.h), t: 0 });
  }
  w.splashes = w.splashes.filter((s) => (s.t += dt) <= 0.35);
  // Fireflies come out from dusk until well into the night, but not in rain.
  const flies = Math.round(28 * smoothstep(17.3, 18.5, game.hour) * (1 - smoothstep(21.5, 23, game.hour)) * (1 - w.rain));
  if (w.flies.length < flies && rng.next() < 0.35) {
    w.flies.push({
      x: game.camera.x + rng.range(-view.ww * 0.55, view.ww * 0.55), y: game.camera.y + rng.range(-view.wh * 0.55, view.wh * 0.55),
      phase: rng.range(0, 6.28), speed: rng.range(0.5, 1.2), life: 0, max: rng.range(9, 18),
    });
  }
  for (const f of w.flies) {
    f.life += dt;
    f.phase += dt * f.speed;
    f.x += (Math.cos(f.phase * 1.3) * 22 + w.wind * 8) * dt;
    f.y += Math.sin(f.phase * 1.7) * 16 * dt;
  }
  w.flies = w.flies.filter((f) => f.life <= f.max && !(w.flies.length > flies && rng.next() < 0.02));
}

/** Rain streaks and ground splashes, in screen space over everything but the HUD. */
export function drawRain(ctx, w) {
  if (w.rain < 0.02) return;
  ctx.save();
  ctx.strokeStyle = `rgba(206,220,240,${0.22 + 0.22 * w.rain})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const d of w.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * w.wind * 0.3, d.y - d.len);
  }
  ctx.stroke();
  ctx.strokeStyle = `rgba(220,232,246,${0.35 * w.rain})`;
  ctx.lineWidth = 1;
  for (const s of w.splashes) {
    const k = s.t / 0.35;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 2 + k * 9, 1 + k * 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Fireflies glow through the dark, so they are drawn after it, with additive light. */
export function drawFireflies(ctx, w, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of w.flies) {
    const a = Math.min(1, f.life / 1.5, (f.max - f.life) / 1.5) * (0.35 + 0.65 * Math.max(0, Math.sin(time * 2.6 + f.phase * 4)));
    if (a <= 0.02) continue;
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 14);
    g.addColorStop(0, `rgba(226,255,140,${0.55 * a})`);
    g.addColorStop(1, 'rgba(160,255,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(f.x - 14, f.y - 14, 28, 28);
    ctx.fillStyle = `rgba(250,255,210,${a})`;
    ctx.fillRect(f.x - 1.3, f.y - 1.3, 2.6, 2.6);
  }
  ctx.restore();
}
