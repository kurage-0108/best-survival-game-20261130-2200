// Boot and the one loop: fits the canvas to the window, runs the simulation in fixed steps, paints,
// plays the sounds the steps report, and moves between the title, play, pause and game-over screens.
// ?seed=N fixes the vale; ?shot=day|build|night|dawn stages a screenshot scene instead (shots.js);
// ?debug=1 exposes the run as window.__vale for play-testing.
import { createAudio } from './audio.js';
import { createBuilding } from './building.js';
import { snapCamera } from './camera.js';
import { BEST_KEY, STEP, VIEW_H, VIEW_W, WORLD_ZOOM } from './config.js';
import { timeFor } from './daynight.js';
import { createGame, scoreOf, stepGame } from './game.js';
import { createInput, idleInput } from './input.js';
import { createRenderer } from './render.js';
import { buttonAt } from './screens.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
const TITLE_HOUR = 19.1;
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
let scale = 1;

const newSeed = () => (Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 2147483647));
const say = (line) => { status.textContent = line; };

/** Sizes the canvas to the window (sharp on dense screens) and works out the game's view. */
function fit(game) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(1, Math.round(window.innerWidth * dpr));
  const ch = Math.max(1, Math.round(window.innerHeight * dpr));
  if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
  scale = Math.max(0.4, Math.min(cw / VIEW_W, ch / VIEW_H));
  const [w, h] = [cw / scale, ch / scale];
  Object.assign(game.view, { cw, ch, scale, w, h, zoom: WORLD_ZOOM, ww: w / WORLD_ZOOM, wh: h / WORLD_ZOOM });
}

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return { x: ((clientX - rect.left) * canvas.width) / Math.max(1, rect.width) / scale, y: ((clientY - rect.top) * canvas.height) / Math.max(1, rect.height) / scale };
}

/** The best score, kept in local storage when the browser allows it (private windows may not). */
function best(value) {
  try {
    if (value !== undefined) window.localStorage.setItem(BEST_KEY, String(value));
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return value ?? 0;
  }
}

/** The title's backdrop: the new vale at dusk, the keeper by a fire, fireflies coming out. */
function dressTitle(game) {
  game.time = timeFor(1, TITLE_HOUR);
  Object.assign(createBuilding(game, 'campfire', game.world.spawn.x + 56, game.world.spawn.y + 6), { fuel: 140 });
  game.keeper.y += 30;
  snapCamera(game);
}

function fireNearness(game) {
  const k = game.keeper;
  return game.buildings.reduce((near, b) => (b.type === 'campfire' && b.fuel > 0 ? Math.max(near, 1 - Math.hypot(b.x - k.x, b.y - k.y) / 320) : near), 0);
}

function runGame() {
  const input = createInput(canvas, toLogical);
  const idle = idleInput();
  let game = createGame(newSeed());
  let screen = 'title';
  let top = best();
  let result = null;
  let clock = 0;
  let acc = 0;
  let last = performance.now();
  fit(game);
  dressTitle(game);
  if (params.has('debug')) {
    window.__vale = {
      get game() { return game; },
      get screen() { return screen; },
      advance(seconds) { for (let t = 0; t < seconds; t += STEP) stepGame(game, idle, STEP); },
    };
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') screen = 'paused';
  });
  function start() {
    audio.unlock();
    game = createGame(newSeed());
    fit(game);
    snapCamera(game);
    [screen, acc, result] = ['play', 0, null];
    say('Day 1 in the vale. Gather wood and build a campfire before night.');
  }
  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    clock += dt;
    fit(game);
    const m = input.mouse;
    const button = m.pressed ? buttonAt(game.view, screen, m.x, m.y) : null;
    if (input.pressed('KeyM')) say(audio.toggleMute() ? 'Sound off' : 'Sound on');
    let stepped = false;
    if (screen === 'title') {
      game.time = timeFor(1, TITLE_HOUR);
      stepGame(game, idle, dt);
      game.events.length = 0;
      if (input.pressed('Enter') || input.pressed('Space') || button) start();
    } else if (screen === 'play') {
      if (input.pressed('KeyP') || (input.pressed('Escape') && !game.ui.menu && !game.ui.placing)) {
        screen = 'paused';
        audio.unlock();
      } else {
        for (acc += dt; acc >= STEP; acc -= STEP) {
          stepGame(game, input, STEP);
          if (!stepped) input.endFrame();
          stepped = true;
        }
        if (!game.keeper.alive && game.keeper.downTime > 2.2) {
          result = { days: game.stats.days, driven: game.stats.driven, gathered: game.stats.gathered, score: scoreOf(game) };
          if (result.score > top) top = best(result.score);
          screen = 'over';
          say(`The last light fades. Score ${result.score}.`);
        }
      }
    } else if (screen === 'paused') {
      acc = 0;
      if (input.pressed('KeyP') || input.pressed('Escape') || button) screen = 'play';
    } else {
      stepGame(game, idle, dt);
      if (input.pressed('Enter') || input.pressed('KeyR') || button) start();
    }
    for (const e of game.events) {
      audio.play(e.type);
      if (e.say) say(e.say);
    }
    game.events.length = 0;
    const playing = screen === 'play';
    audio.ambience(playing ? game.weather.rain : 0, playing ? fireNearness(game) : 0);
    renderer.draw(game, { screen, best: top, result, clock });
    if (!stepped) input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** Stages a screenshot scene, paints it a few times and flags window.__shotReady. */
function runShot(name) {
  const game = createGame(Number.isInteger(seedParam) ? seedParam : 1);
  fit(game);
  const scene = stageShot(name, game);
  let painted = 0;
  const paint = () => {
    fit(game);
    renderer.draw(game, { screen: scene.screen, best: 0, result: null, clock: game.time });
    if (++painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
}

if (params.get('shot')) runShot(params.get('shot'));
else runGame();
