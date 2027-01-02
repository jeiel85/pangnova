// Mixer, effects and music. Instruments come from instruments.js.
// A longer chain does not get louder: each burst steps back a little while the room, a low
// wind and the melody open up behind it.
import { drums, effects, keys, pops, room, toBuffer } from './instruments.js';

const MINOR = [0, 3, 5, 7, 10];
const MAJOR = [0, 2, 4, 7, 9];
// One band per theme. `root` is a MIDI note; chords count from it.
const BAND = {
  night: { bpm: 112, root: 57, scale: MINOR, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 10]] },
  comic: { bpm: 126, root: 60, scale: MAJOR, chords: [[0, 4, 7, 9], [5, 9, 12, 16], [-3, 0, 4, 7], [-5, -1, 2, 5]] },
  soda: { bpm: 104, root: 62, scale: MAJOR, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [2, 5, 9, 12]] },
  lava: { bpm: 108, root: 52, scale: MINOR, chords: [[0, 3, 7, 12], [1, 5, 8, 13], [0, 3, 7, 12], [-2, 2, 5, 10]] },
};
const ARP = [0, null, 2, 1, null, 3, null, 2, 0, null, 3, 1, 2, null, 1, null];
const BASS = { 0: 1, 3: 0.6, 6: 0.8, 8: 0.9, 11: 0.6, 14: 0.7 };
// The tune over four bars, in chord tones; it only plays once things heat up.
const TUNE = { 0: 3, 6: 2, 12: 1, 16: 2, 22: 3, 32: 3, 36: 2, 38: 3, 44: 1, 48: 2, 54: 1, 58: 0 };
const MUSIC = 0.34;

export class Audio {
  constructor() {
    this.ctx = null;
    this.sound = true;
    this.music = true;
    this.band = BAND.night;
    this.chain = 0; // 0..1, how big the running chain is
    this.heat = 0;
    this.playing = false; // false: only the quiet layer, for menus
    this.fast = false; // fever
    this.hush = false; // slow motion or a menu: the music moves into the next room
    this.nextPop = 0;
    this.lastZap = -1;
    this.step = 0;
    this.nextStep = 0;
    this.at = null; // set by the sound check to schedule without a running clock
    const all = { ...pops(), ...effects(), ...keys(), ...drums() };
    this.bank = Object.fromEntries(Object.entries(all).map(([k, d]) => [k, toBuffer([d])]));
    this.room = room();
  }

  set theme(id) { this.band = BAND[id]; }

  // Browsers only start audio after a touch, so this runs on the first pointer event.
  unlock() {
    if (!this.ctx) this.build(new AudioContext({ latencyHint: 'interactive' }));
    if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
  }

  build(ctx) {
    this.ctx = ctx;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    const out = gain(0.86, ctx.destination);
    limiter.connect(out);
    this.fx = gain(1, limiter);
    const hall = ctx.createConvolver();
    // A convolver only takes the rate of its context, whatever the device runs at.
    hall.buffer = toBuffer(this.room, ctx.sampleRate);
    this.send = gain(1, hall);
    this.wet = gain(0.8, this.fx);
    hall.connect(this.wet);
    this.door = ctx.createBiquadFilter();
    this.door.type = 'lowpass';
    this.door.frequency.value = 16000;
    this.bgm = gain(MUSIC, limiter);
    this.duck = gain(1, this.bgm);
    this.door.connect(this.duck);
    // The wind under a long chain: a low hum and soft noise, always running, usually at zero.
    this.wind = gain(0, this.fx);
    const hum = ctx.createOscillator();
    hum.frequency.value = 65; // about as low as a phone can still be felt
    hum.connect(gain(0.5, this.wind));
    hum.start();
    const breeze = ctx.createBufferSource();
    breeze.buffer = hall.buffer;
    breeze.loop = true;
    breeze.loopStart = 0.02;
    breeze.loopEnd = 0.16;
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 340;
    breeze.connect(dark).connect(gain(1.4, this.wind));
    breeze.start();
    this.apply();
  }

  apply() {
    if (!this.ctx) return;
    this.fx.gain.value = this.sound ? 1 : 0;
    this.bgm.gain.value = this.music ? MUSIC : 0;
  }

  suspend() { this.ctx?.suspend(); }

  resume() { this.ctx?.resume(); }

  get now() { return this.at ?? this.ctx.currentTime; }

  get ready() { return this.sound && (this.at !== null || this.ctx?.state === 'running'); }

  play(name, { t = this.now, vol = 1, rate = 1, pan = 0, wet = 0, to = this.fx } = {}) {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = this.bank[name];
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    s.connect(g);
    let end = g;
    if (pan) {
      end = ctx.createStereoPanner();
      end.pan.value = pan;
      g.connect(end);
    }
    end.connect(to);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      end.connect(w).connect(this.send);
    }
    s.start(t);
  }

  note(name, midi, options) { this.play(name, { ...options, rate: 2 ** ((midi - 69) / 12) }); }

  // Each orb of one bomb is a note higher than the last; past the top the tune circles there.
  pop(kills, kind, stuff = 'jelly', pan = 0) {
    if (!this.ready) return;
    const { now } = this;
    if (this.nextPop > now + 0.12) return; // too many at once: skip instead of lagging behind
    const t = Math.max(now, this.nextPop);
    this.nextPop = t + 0.026;
    const far = Math.min(1, kills / 32);
    const i = kills < 15 ? kills - 1 : 10 + (kills % 5);
    const { scale, root } = this.band;
    const midi = root + 12 + scale[((i % 5) + 5) % 5] + 12 * Math.floor(Math.max(0, i) / 5);
    const soft = 1 / Math.sqrt(1 + kills / 7);
    this.play(stuff, { t, vol: 0.62 * soft, rate: 0.92 + 0.012 * Math.min(kills, 24) + Math.random() * 0.1, pan, wet: 0.10 + 0.34 * far });
    this.note('mallet', midi, { t, vol: 0.34 * (0.55 + 0.45 * soft), pan: pan * 0.6, wet: 0.16 + 0.42 * far });
    if (kind === 'gold') this.note('bell', midi + 12, { t, vol: 0.13, pan, wet: 0.3 });
    if (kind === 'bomb') this.play('boom', { t, vol: 0.5, rate: 1.25, pan, wet: 0.2 });
    if (kind === 'giant') this.play('boom', { t, vol: 0.9, rate: 0.8, pan, wet: 0.5 });
  }

  boom(v = 1, pan = 0) {
    if (!this.ready) return;
    this.play('boom', { vol: 0.85 * v, rate: 0.96 + Math.random() * 0.08, pan: pan * 0.5, wet: 0.22 });
    if (v < 0.5) return;
    // The music makes way for the blast and comes back.
    const { gain } = this.duck;
    const t = this.now;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.35, t, 0.008);
    gain.setTargetAtTime(1, t + 0.09, 0.16);
  }

  run(notes, gap, { voice = 'bell', vol = 0.2, wet = 0.35, up = 12 } = {}) {
    if (!this.ready) return;
    notes.forEach((n, i) => this.note(voice, this.band.root + up + n, { t: this.now + i * gap, vol, wet, pan: (i / Math.max(1, notes.length - 1) - 0.5) * 0.7 }));
  }

  // The n-th step of the theme's scale, in semitones.
  tone(n) { return this.band.scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5); }

  up(from, count) { return Array.from({ length: count }, (_, i) => this.tone(from + i)); }

  click() { if (this.ready) this.play('jelly', { vol: 0.3, rate: 1.35 }); }

  card() { if (this.ready) this.play('jelly', { vol: 0.5, rate: 0.9 }); this.run([0, 7, 12], 0.05); }

  crack(pan = 0) { if (this.ready) this.play('metal', { vol: 0.26, rate: 1.1 + Math.random() * 0.2, pan, wet: 0.12 }); }

  block(pan = 0) { if (this.ready) this.play('clank', { vol: 0.5, rate: 0.95 + Math.random() * 0.1, pan, wet: 0.2 }); }

  empty() { if (this.ready) this.play('wood', { vol: 0.35, rate: 0.6 }); }

  zap(pan = 0) {
    if (!this.ready || this.now - this.lastZap < 0.045) return; // a storm of bolts is one crackle
    this.lastZap = this.now;
    this.play('zap', { vol: 0.24, rate: 0.9 + Math.random() * 0.3, pan, wet: 0.15 });
  }

  splash(pan = 0) { if (this.ready) this.play('splash', { vol: 0.6, pan, wet: 0.2 }); }

  flee(pan = 0) { if (this.ready) this.play('whoosh', { vol: 0.6, pan, wet: 0.25 }); }

  reload() { if (this.ready) this.play('wood', { vol: 0.24, rate: 1.5 }); }

  second() { if (this.ready) this.play('wood', { vol: 0.5 }); }

  big() { this.run(this.up(5, 4), 0.05, { vol: 0.17 }); }

  crown() { this.run(this.up(5, 6), 0.045, { vol: 0.17 }); }

  surprise() { this.run([12, 19, 24], 0.09, { vol: 0.16 }); if (this.ready) this.play('whoosh', { vol: 0.35 }); }

  fever() { this.boom(1); if (this.ready) this.play('riser', { vol: 0.3, wet: 0.3 }); this.run(this.up(0, 11), 0.045, { vol: 0.15 }); }

  goal() { this.boom(0.8); this.run([0, 7, 12, 19, 24], 0.06, { vol: 0.18, wet: 0.5 }); }

  clear() { this.run([0, 7, 12, 16 - (this.band.scale === MINOR ? 1 : 0), 24], 0.085, { vol: 0.2, wet: 0.6 }); }

  fail() { this.run([7, 3, 0, -5], 0.15, { voice: 'mallet', vol: 0.34, up: 0, wet: 0.5 }); }

  // Called every frame; schedules a little ahead so the beat survives slow frames.
  tick() {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.settle(now);
    if (!this.music) return;
    if (this.nextStep < now) this.nextStep = now + 0.03;
    while (this.nextStep < now + 0.18) this.advance();
  }

  settle(t) {
    this.wind.gain.setTargetAtTime(0.24 * this.chain, t, this.chain > 0.2 ? 0.12 : 0.5);
    this.door.frequency.setTargetAtTime(this.hush ? 620 : 16000, t, 0.09);
  }

  advance() {
    this.beat(this.step, this.nextStep);
    this.step = (this.step + 1) % 128;
    this.nextStep += 60 / (this.band.bpm * (this.fast ? 1.14 : 1)) / 4;
  }

  beat(s, t) {
    const { root, chords } = this.band;
    const chord = chords[(s >> 4) % 4];
    const i = s % 16;
    const to = this.door;
    const accent = i % 4 === 0 ? 1 : 0.7;
    if (i === 0) for (const [k, n] of chord.slice(0, 3).entries()) this.note('bell', root - 12 + n, { t, vol: 0.09, pan: (k - 1) * 0.5, wet: 0.35, to });
    const a = ARP[i];
    if (a !== null && (this.playing || i % 4 === 0)) this.note('pluck', root + chord[a] + (s >= 64 && i > 7 ? 12 : 0), { t, vol: (0.22 + 0.07 * this.heat) * accent, pan: i % 2 ? 0.35 : -0.35, wet: 0.12, to });
    if (!this.playing) return;
    if (i % 4 === 0) this.play('kick', { t, vol: 0.34, to });
    if (i % 4 === 2) this.play('hat', { t, vol: 0.16, to });
    // An octave up from where a bass would sit: phone speakers say nothing below 150 Hz or so.
    if (BASS[i]) this.note('bass', (root < 55 ? root : root - 12) + chord[0], { t, vol: 0.2 * BASS[i], to });
    if (i % 8 === 4 && (s >= 32 || this.heat > 0.3)) this.play('clap', { t, vol: 0.2, wet: 0.06, to });
    if (this.heat > 0.35 && i % 2) this.play('hat', { t, vol: 0.08, rate: 1.2, to });
    const m = TUNE[s % 64];
    if (m !== undefined && (this.heat > 0.3 || this.fast)) this.note('bell', root + 12 + chord[m], { t, vol: 0.17, wet: 0.35, to });
  }
}
