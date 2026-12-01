// The title, pause and game-over screens, drawn over the living vale, and their buttons.
import { SERIF, keycap, text, woodPanel } from './hud.js';

const CONTROLS = [
  [['WASD', 'Arrows'], 'Move'], [['Hold E'], 'Gather; feed a fire; rest'],
  [['Mouse'], 'Aim; click to swing or gather'], [['Space'], 'Swing the hatchet'],
  [['B'], 'Build: fire, torch, wall, hut'], [['C'], 'Craft: planks, cooked meals'],
  [['F'], 'Eat a meal or berries'], [['P', 'Esc'], 'Pause    M  Mute'],
];
const CREAM = { align: 'center', color: '#fbecc6', outline: 'rgba(30,16,8,0.9)' };

/** The clickable button each screen shows, in view units. */
export function screenButtons(view, screen) {
  const cx = view.w / 2;
  if (screen === 'title') return [{ x: cx - 170, y: Math.min(view.h - 96, 560), w: 340, h: 62 }];
  if (screen === 'paused') return [{ x: cx - 130, y: view.h / 2 + 108, w: 260, h: 56 }];
  return screen === 'over' ? [{ x: cx - 140, y: view.h / 2 + 118, w: 280, h: 60 }] : [];
}

export function buttonAt(view, screen, x, y) {
  return screenButtons(view, screen).find((b) => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h) ?? null;
}

function button(ctx, b, label, time) {
  ctx.save();
  ctx.shadowColor = `rgba(255,170,60,${0.55 + 0.2 * Math.sin(time * 3)})`;
  ctx.shadowBlur = 18;
  woodPanel(ctx, b.x, b.y, b.w, b.h, 6);
  ctx.restore();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 24, font: SERIF, align: 'center' });
}

/** A big glowing heading, and the dim veil laid over the vale beneath it. */
function heading(ctx, view, veil, str, y, size) {
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,60,0.85)';
  ctx.shadowBlur = 26;
  text(ctx, str, view.w / 2, y, { ...CREAM, size, font: SERIF, outline: 'rgba(40,22,10,0.95)' });
  ctx.restore();
}

function controlsTable(ctx, x, y) {
  CONTROLS.forEach(([keys, what], i) => {
    const [cx, cy] = [x + (i % 2) * 330, y + Math.floor(i / 2) * 34];
    keys.reduce((kx, key) => kx + keycap(ctx, key, kx, cy, 24) + 6, cx);
    text(ctx, what, cx + 118, cy, { size: 15, weight: 'normal' });
  });
}

/** Draws the overlay for `overlay.screen`; play has none. */
export function drawScreen(ctx, game, overlay) {
  const view = game.view;
  const [cx, cy] = [view.w / 2, view.h / 2];
  const [b] = screenButtons(view, overlay.screen);
  if (overlay.screen === 'title') {
    heading(ctx, view, 'rgba(8,10,22,0.32)', 'Lastlight Vale', 118, 78);
    text(ctx, 'Gather by day. Build by dusk. Keep the fire alive through the night,', cx, 182, { ...CREAM, size: 21 });
    text(ctx, 'for the shadow wraiths fear only the light.', cx, 210, { ...CREAM, size: 21 });
    woodPanel(ctx, cx - 340, 244, 680, 186);
    controlsTable(ctx, cx - 314, 274);
    text(ctx, 'Score: 10 for every night survived + 1 for every wraith driven off', cx, 410, { size: 13, align: 'center', weight: 'normal', color: '#5a3d22' });
    if (b.y > 440) text(ctx, overlay.best > 0 ? `Best score ${overlay.best}` : 'One keeper. One vale. How many nights?', cx, b.y - 34, { ...CREAM, size: 17 });
    button(ctx, b, 'Click or press Enter to begin', overlay.clock);
  } else if (overlay.screen === 'paused') {
    heading(ctx, view, 'rgba(8,10,22,0.55)', 'Paused', cy - 150, 60);
    woodPanel(ctx, cx - 340, cy - 100, 680, 186);
    controlsTable(ctx, cx - 314, cy - 70);
    button(ctx, b, 'Resume (P or Esc)', overlay.clock);
  } else if (overlay.screen === 'over') {
    const { days, driven, gathered, score } = overlay.result;
    heading(ctx, view, 'rgba(10,6,14,0.6)', 'The last light fades', cy - 170, 58);
    woodPanel(ctx, cx - 260, cy - 118, 520, 214);
    text(ctx, `You kept the vale for ${days} night${days === 1 ? '' : 's'}.`, cx, cy - 86, { size: 20, font: SERIF, align: 'center' });
    [['Nights survived', days, `+${days * 10}`], ['Wraiths driven off', driven, `+${driven}`], ['Things gathered', gathered, '']].forEach(([label, value, points], i) => {
      text(ctx, label, cx - 190, cy - 46 + i * 30, { size: 17, weight: 'normal' });
      text(ctx, `${value}`, cx + 90, cy - 46 + i * 30, { size: 18, align: 'right' });
      text(ctx, points, cx + 190, cy - 46 + i * 30, { size: 18, align: 'right', color: '#2f6a2a' });
    });
    text(ctx, `Score ${score}`, cx, cy + 52, { size: 34, font: SERIF, align: 'center', color: '#7a3412' });
    if (overlay.best > 0) text(ctx, `Best ${overlay.best}`, cx, cy + 82, { size: 15, align: 'center', color: '#5a3d22' });
    button(ctx, b, 'Try again (Enter)', overlay.clock);
  }
}
