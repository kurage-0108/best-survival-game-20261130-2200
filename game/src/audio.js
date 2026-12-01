// Sound, all synthesized in code with WebAudio (no files): short bleeps for pickups, chops, hits and
// building, a dawn chime, a nightfall drone, wraith whispers, and rain and fire ambience.
let ctx = null;
let master = null;
let noise = null;
let rainGain = null;
let muted = false;

/** An oscillator note from `freq` (sliding to `to`), with a quick attack and an exponential fade. */
function tone(freq, dur, { type = 'sine', gain = 0.2, to = 0, delay = 0, attack = 0.005 } = {}) {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** A burst of filtered noise (chops, swooshes, crackles), its filter optionally sweeping to `to`. */
function hiss(dur, { freq = 1000, q = 1, type = 'bandpass', gain = 0.3, to = 0, delay = 0 } = {}) {
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  src.buffer = noise;
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0, Math.random() * 1.5);
  src.stop(t0 + dur + 0.05);
}

const tri = { type: 'triangle' };
const SOUNDS = {
  pickup: () => { tone(660, 0.09, { ...tri, gain: 0.15 }); tone(990, 0.13, { ...tri, gain: 0.13, delay: 0.06 }); },
  chop: () => { hiss(0.08, { freq: 1400, q: 2, gain: 0.35 }); tone(150, 0.1, { gain: 0.28, to: 70 }); },
  stone: () => { hiss(0.06, { freq: 3200, q: 3 }); tone(820, 0.05, { type: 'square', gain: 0.05, to: 600 }); },
  rustle: () => hiss(0.12, { freq: 2600, q: 0.8, gain: 0.2, type: 'highpass' }),
  fell: () => { hiss(0.5, { freq: 420, q: 0.7, gain: 0.35, to: 120 }); tone(90, 0.4, { gain: 0.28, to: 45 }); },
  swing: () => hiss(0.16, { freq: 500, q: 1.2, gain: 0.22, to: 2200 }),
  hit: () => { tone(260, 0.12, { type: 'square', gain: 0.1, to: 120 }); hiss(0.1, { freq: 900 }); },
  banish: () => { tone(880, 0.32, { gain: 0.12, to: 220 }); tone(1320, 0.26, { ...tri, gain: 0.06, to: 330, delay: 0.04 }); hiss(0.4, { freq: 3000, q: 0.6, gain: 0.12, to: 600 }); },
  hurt: () => { tone(190, 0.22, { type: 'sawtooth', gain: 0.14, to: 80 }); hiss(0.12, { freq: 500, gain: 0.25 }); },
  build: () => {
    for (const delay of [0, 0.12]) tone(110, 0.12, { gain: 0.3, to: 60, delay });
    [523, 784].forEach((f, i) => tone(f, 0.2 + i * 0.12, { ...tri, gain: 0.11, delay: 0.24 + i * 0.08 }));
  },
  craft: () => { tone(587, 0.1, { ...tri, gain: 0.12 }); tone(880, 0.16, { ...tri, gain: 0.12, delay: 0.08 }); },
  cook: () => { hiss(0.5, { freq: 4000, q: 0.5, gain: 0.12, type: 'highpass' }); tone(660, 0.2, { ...tri, gain: 0.1, delay: 0.3 }); },
  eat: () => { hiss(0.05, { freq: 1800, gain: 0.2 }); hiss(0.05, { freq: 1600, gain: 0.2, delay: 0.09 }); tone(520, 0.12, { gain: 0.08, delay: 0.16, to: 700 }); },
  stoke: () => hiss(0.3, { freq: 900, q: 0.6, gain: 0.25, to: 2400 }),
  ignite: () => { hiss(0.6, { freq: 300, q: 0.5, gain: 0.35, to: 2000 }); tone(220, 0.4, { gain: 0.1, to: 440 }); },
  fireout: () => hiss(0.8, { freq: 2200, q: 0.5, gain: 0.16, to: 300 }),
  deny: () => tone(150, 0.12, { type: 'square', gain: 0.07 }),
  click: () => tone(1200, 0.03, { type: 'square', gain: 0.035 }),
  rest: () => tone(392, 0.5, { gain: 0.08 }),
  starve: () => tone(110, 0.25, { gain: 0.15, to: 80 }),
  whisper: () => hiss(0.9, { freq: 700, q: 6, gain: 0.08, to: 300 }),
  dusk: () => { tone(330, 0.6, { ...tri, gain: 0.07 }); tone(262, 0.8, { ...tri, gain: 0.07, delay: 0.25 }); },
  nightfall: () => { tone(98, 2.2, { gain: 0.18, attack: 0.6 }); tone(147, 2.2, { ...tri, gain: 0.06, attack: 0.8, delay: 0.2 }); },
  dawn: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.2, { ...tri, gain: 0.12, delay: i * 0.14, attack: 0.02 })),
  down: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.7, { ...tri, gain: 0.12, delay: i * 0.22 })),
};

/** Starts the audio on the first gesture (browsers keep it silent until then), with a rain bed. */
function unlock() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  ctx = new Context();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  const bed = Object.assign(ctx.createBufferSource(), { buffer: noise, loop: true });
  const low = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' });
  low.frequency.value = 1300;
  rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  bed.connect(low).connect(rainGain).connect(master);
  bed.start();
}

const live = () => ctx && !muted && ctx.state === 'running';

export function createAudio() {
  return {
    unlock,
    play: (name) => live() && SOUNDS[name]?.(),
    /** The steady sounds: rain on the leaves, and the crackle of a fire close by (0..1). */
    ambience(rain, fireNear) {
      if (!ctx) return;
      rainGain.gain.setTargetAtTime(muted ? 0 : rain * 0.16, ctx.currentTime, 0.4);
      if (live() && Math.random() < fireNear * 0.12) hiss(0.03, { freq: 2500 + Math.random() * 2500, q: 4, gain: 0.07 * fireNear });
    },
    toggleMute: () => (muted = !muted),
  };
}
