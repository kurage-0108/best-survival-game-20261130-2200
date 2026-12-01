// The clock over the vale: game time to hours and the day count, the darkness and colour of the light
// at every hour (deepened by rain), the stars, and the dawn, dusk and nightfall moments.
import { DAWN_HOUR, DAY_SECONDS, NIGHT_FROM, NIGHT_UNTIL, START_HOUR } from './config.js';
import { mixColor, smoothstep } from './math.js';

/** [hour, darkness laid over the land, colour the land is tinted] through one day. */
const SKY_KEYS = [
  [0, 0.9, [176, 182, 228]], [4.6, 0.88, [176, 182, 228]], [5.5, 0.62, [196, 170, 210]], [6.3, 0.26, [255, 180, 152]],
  [7.4, 0.02, [255, 232, 210]], [9, 0, [255, 252, 244]], [15.5, 0, [255, 248, 232]], [17.6, 0.04, [255, 214, 170]],
  [18.6, 0.2, [255, 170, 120]], [19.4, 0.5, [214, 138, 158]], [20.3, 0.82, [172, 166, 222]], [24, 0.9, [176, 182, 228]],
];
/** [hour, zenith colour, horizon colour] for the sky dial in the HUD. */
const DIAL_KEYS = [
  [0, [10, 14, 40], [26, 34, 78]], [4.8, [12, 18, 50], [44, 46, 96]], [6.2, [72, 92, 164], [248, 162, 122]],
  [8, [84, 150, 222], [188, 226, 246]], [16.5, [84, 150, 222], [204, 228, 240]], [18.6, [72, 72, 152], [252, 142, 82]],
  [20, [24, 26, 72], [84, 50, 104]], [24, [10, 14, 40], [26, 34, 78]],
];

export const clockHours = (time) => START_HOUR + (time / DAY_SECONDS) * 24;
export const hourOfDay = (hours) => ((hours % 24) + 24) % 24;
/** Day 1 runs until the first dawn; each dawn after it starts the next day. */
export const dayNumber = (hours) => Math.floor((hours - DAWN_HOUR) / 24) + 1;
export const isNight = (hour) => hour >= NIGHT_FROM || hour < NIGHT_UNTIL;

/** The game time at which day `day` reads `hour` on the clock (for staging scenes). */
export function timeFor(day, hour) {
  return ((DAWN_HOUR + (day - 1) * 24 + ((hour - DAWN_HOUR + 24) % 24) - START_HOUR) * DAY_SECONDS) / 24;
}

export function phaseName(hour) {
  if (isNight(hour)) return 'Night';
  return hour < 7 ? 'Dawn' : hour < 18 ? 'Day' : 'Dusk';
}

export function formatClock(hour) {
  const pad = (n) => String(Math.floor(n)).padStart(2, '0');
  return `${pad(hour)}:${pad((hour % 1) * 60)}`;
}

function sample(keys, hour) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= hour) i += 1;
  return { a: keys[i], b: keys[i + 1], t: smoothstep(keys[i][0], keys[i + 1][0], hour) };
}

/** Everything the renderer and HUD need to know about the sky at this hour. */
export function skyAt(hour, rain) {
  const s = sample(SKY_KEYS, hour);
  const d = sample(DIAL_KEYS, hour);
  const dark = s.a[1] + (s.b[1] - s.a[1]) * s.t;
  const stars = hour >= 12 ? smoothstep(19.6, 21, hour) : 1 - smoothstep(4.4, 5.9, hour);
  return {
    hour,
    dark: Math.min(0.93, dark + rain * 0.24 * (1 - dark)),
    tint: mixColor(mixColor(s.a[2], s.b[2], s.t), [176, 188, 206], rain * 0.5),
    stars: stars * (1 - rain * 0.8),
    zenith: mixColor(d.a[1], d.b[1], d.t),
    horizon: mixColor(d.a[2], d.b[2], d.t),
  };
}

/** Advances the clock one step; reports the moments the day turns. */
export function tickClock(game, dt) {
  const before = clockHours(game.time);
  const after = clockHours((game.time += dt));
  const [hb, ha] = [hourOfDay(before), hourOfDay(after)];
  game.hour = ha;
  game.day = dayNumber(after);
  return { dawn: game.day > dayNumber(before), dusk: hb < 18.5 && ha >= 18.5, nightfall: hb < NIGHT_FROM && ha >= NIGHT_FROM };
}
