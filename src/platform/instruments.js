// Every sound in the game, computed once into short buffers: no files to license or load.
// Nothing here needs an audio context, so it is done before the first touch.
const RATE = 44100;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// fn(t) gives the sample at t seconds; the result is scaled to `peak` and faded out at the end.
function bake(seconds, fn, peak = 0.9) {
  const n = Math.ceil(seconds * RATE);
  const d = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    d[i] = fn(i / RATE) * Math.min(1, (n - i) / 400);
    top = Math.max(top, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= peak / top;
  return d;
}

// Noise through a one-pole low pass whose cutoff may move.
function hiss(seed, cutoff) {
  const rand = rng(seed);
  let y = 0;
  return (t) => {
    const k = 1 - Math.exp((-TAU * cutoff(t)) / RATE);
    y += (rand() * 2 - 1 - y) * k;
    return y;
  };
}
// A sine whose pitch moves; called once per sample, in order.
function sweep(freq) {
  let phase = 0;
  return (t) => { phase += (TAU * freq(t)) / RATE; return Math.sin(phase); };
}
const hit = (t, attack, decay) => (1 - Math.exp(-t / attack)) * Math.exp(-t / decay);
const bar = (f, ratios, gains, decays) => (t) =>
  ratios.reduce((s, r, i) => s + gains[i] * Math.sin(TAU * f * r * t) * Math.exp(-t / decays[i]), 0);

// What bursting sounds like, by material.
export function pops() {
  const plip = sweep((t) => 430 * (1 + Math.min(t, 0.07) * 21));
  const body = sweep((t) => 190 - 700 * Math.min(t, 0.12));
  const wet = hiss(3, (t) => 5200 - 30000 * Math.min(t, 0.14));
  const steel = bar(690, [1, 2.76, 5.4, 8.93], [0.5, 0.4, 0.28, 0.14], [0.17, 0.12, 0.07, 0.03]);
  const tick = hiss(5, () => 9000);
  const glass = bar(1260, [1, 2.32, 4.25, 6.63], [0.5, 0.42, 0.3, 0.2], [0.09, 0.07, 0.045, 0.03]);
  const tick2 = hiss(7, () => 11000);
  const bang = hiss(11, (t) => 900 + 9000 * Math.exp(-t / 0.014));
  const thump = sweep((t) => 60 + 130 * Math.exp(-t / 0.02));
  const rand = rng(23);
  const chips = Array.from({ length: 10 }, () => ({ at: rand() ** 1.6 * 0.15, f: 1900 + rand() * 4200, d: 0.014 + rand() * 0.045, g: 0.35 + rand() * 0.65 }));
  const snap = hiss(13, (t) => 1800 + 7000 * Math.exp(-t / 0.01));
  const puff = hiss(17, (t) => 240 + 1900 * Math.exp(-t / 0.05));
  const thud = sweep((t) => 74 + 60 * Math.exp(-t / 0.03));
  return {
    jelly: bake(0.24, (t) => plip(t) * hit(t, 0.002, 0.036) + body(t) * hit(t, 0.002, 0.04) * 0.6 + wet(t) * hit(t, 0.0006, 0.016) * 0.7),
    metal: bake(0.5, (t) => steel(t) * (1 - Math.exp(-t / 0.0006)) + tick(t) * Math.exp(-t / 0.003) * 0.5),
    marble: bake(0.32, (t) => glass(t) * (1 - Math.exp(-t / 0.0004)) + tick2(t) * Math.exp(-t / 0.002) * 0.4 + (t > 0.055 ? glass(t - 0.055) * 0.3 : 0)),
    rubber: bake(0.26, (t) => bang(t) * hit(t, 0.0004, 0.026) * 1.5 + thump(t) * hit(t, 0.001, 0.05)),
    night: bake(0.4, (t) => snap(t) * hit(t, 0.0005, 0.014) + chips.reduce((s, c) => (t < c.at ? s : s + c.g * 0.34 * Math.sin(TAU * c.f * (t - c.at)) * Math.exp(-(t - c.at) / c.d)), 0)),
    powder: bake(0.42, (t) => puff(t) * hit(t, 0.005, 0.085) * 2.2 + thud(t) * hit(t, 0.003, 0.07) * 0.9),
  };
}

export function effects() {
  const drop = sweep((t) => 52 + 150 * Math.exp(-t / 0.05));
  const blast = hiss(31, (t) => 160 + 5200 * Math.exp(-t / 0.03));
  const crack = hiss(33, () => 7000);
  const rand = rng(41);
  const drips = Array.from({ length: 9 }, () => ({ at: rand() * 0.26, f: 380 + rand() * 900, d: 0.02 + rand() * 0.03, g: 0.4 + rand() * 0.6 }));
  const wash = hiss(43, (t) => 700 + 2600 * Math.exp(-t / 0.05));
  const clank = bar(410, [1, 1.52, 2.67, 4.1], [0.5, 0.45, 0.35, 0.25], [0.06, 0.05, 0.035, 0.02]);
  const air = hiss(47, (t) => 500 + 4200 * Math.sin(Math.min(1, t / 0.34) * Math.PI) ** 2);
  const spark = hiss(53, () => 12000);
  const gate = rng(59);
  let open = 0;
  const rise = hiss(61, (t) => 300 + 9000 * (t / 0.7) ** 2);
  const block = sweep((t) => 900 - 1500 * Math.min(t, 0.05));
  return {
    boom: bake(1.1, (t) => drop(t) * hit(t, 0.002, 0.24) + blast(t) * hit(t, 0.001, 0.13) * 1.5 + crack(t) * Math.exp(-t / 0.004) * 0.35),
    splash: bake(0.5, (t) => wash(t) * hit(t, 0.004, 0.08) * 1.4 + drips.reduce((s, c) => (t < c.at ? s : s + c.g * 0.4 * Math.sin(TAU * c.f * (t - c.at) * (1 + (t - c.at) * 9)) * Math.exp(-(t - c.at) / c.d)), 0)),
    clank: bake(0.25, (t) => clank(t) * (1 - Math.exp(-t / 0.0005))),
    whoosh: bake(0.4, (t) => air(t) * Math.sin(Math.min(1, t / 0.36) * Math.PI) ** 2),
    zap: bake(0.2, (t) => { if (gate() < 0.02) open = gate(); return spark(t) * open * Math.exp(-t / 0.06); }),
    riser: bake(0.72, (t) => rise(t) * (t / 0.7) ** 2),
    wood: bake(0.08, (t) => block(t) * hit(t, 0.0008, 0.014)),
  };
}

// Pitched: all of these sound at A4 (440 Hz) and are played faster or slower for other notes.
export function keys() {
  const f = 440;
  return {
    mallet: bake(0.5, (t) => Math.sin(TAU * f * t) * hit(t, 0.0015, 0.11) + 0.22 * Math.sin(TAU * f * 3.98 * t) * Math.exp(-t / 0.03)),
    bell: bake(1.6, (t) => Math.sin(TAU * f * t + 1.5 * Math.exp(-t / 0.22) * Math.sin(TAU * f * 3.5 * t)) * hit(t, 0.001, 0.42)),
    pluck: bake(0.5, (t) => {
      const b = Math.exp(-t / 0.05);
      return (Math.sin(TAU * f * t) + b * 0.5 * Math.sin(TAU * f * 2 * t) + b * b * 0.35 * Math.sin(TAU * f * 3 * t)) * hit(t, 0.002, 0.12);
    }),
    bass: bake(0.6, (t) => Math.tanh(1.8 * (Math.sin(TAU * f * t) + 0.35 * Math.exp(-t / 0.07) * Math.sin(TAU * f * 2 * t))) * hit(t, 0.004, 0.19)),
  };
}

export function drums() {
  const kick = sweep((t) => 54 + 120 * Math.exp(-t / 0.028));
  const hat = hiss(71, () => 15000);
  const low = hiss(71, () => 5000);
  const clapA = hiss(73, () => 5200);
  const clapB = hiss(73, () => 800);
  return {
    kick: bake(0.34, (t) => kick(t) * hit(t, 0.0015, 0.11)),
    hat: bake(0.09, (t) => (hat(t) - low(t)) * Math.exp(-t / 0.016)),
    clap: bake(0.22, (t) => (clapA(t) - clapB(t)) * (Math.exp(-t / 0.05) * 0.7 + Math.exp(-(t % 0.011) / 0.003) * (t < 0.033 ? 1 : 0))),
  };
}

// A dark, wide room for the convolver: [left, right].
export function room() {
  return [81, 83].map((seed) => {
    const n = hiss(seed, (t) => 5200 * Math.exp(-t / 0.55) + 260);
    return bake(1.9, (t) => n(t) * (1 - Math.exp(-t / 0.012)) * Math.exp(-t / 0.42), 0.35);
  });
}

export const toBuffer = (channels, sampleRate = RATE) => {
  const b = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate });
  channels.forEach((d, i) => b.copyToChannel(d, i));
  return b;
};
