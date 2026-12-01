// Lastlight Vale's shared numbers: the fixed step, the view the camera frames, the size of the
// vale, the length of a day and the five things a keeper carries. Each system keeps its finer
// tuning beside its own code.

/** The simulation's fixed step, in seconds. */
export const STEP = 1 / 60;
/** The logical view: the HUD is laid out on 1280 by 720 units, scaled to fit the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
/** The world is drawn this much larger than the HUD's units, so the keeper and the wraiths read at a glance. */
export const WORLD_ZOOM = 1.2;
/** The vale's size in world units. */
export const WORLD_W = 3600;
export const WORLD_H = 2600;
/** Real seconds in one full turn of the clock (24 in-game hours). */
export const DAY_SECONDS = 240;
/** A run starts on day 1 at START_HOUR; the day count turns over at DAWN_HOUR. */
export const START_HOUR = 8;
export const DAWN_HOUR = 6;
/** Wraith hours: they rise at NIGHT_FROM and burn away at NIGHT_UNTIL. */
export const NIGHT_FROM = 20;
export const NIGHT_UNTIL = 5;
export const BEST_KEY = 'lastlight-vale-best';
/** The pack, in the order the HUD shows it. */
export const ITEMS = ['wood', 'stone', 'berries', 'planks', 'meals'];
export const ITEM_NAMES = { wood: 'Wood', stone: 'Stone', berries: 'Berries', planks: 'Planks', meals: 'Meals' };
