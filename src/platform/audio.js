// All sound is synthesised, so there are no audio files to license or load.
const PENTA = [0, 2, 4, 7, 9];
const ROOT = 261.63;
const CHORDS = [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [-5, -1, 2]]; // C Am F G
const STEP = 60 / 126 / 4;

export class Audio {
  constructor() {
    this.ctx = null;
    this.sound = true;
    this.music = true;
    this.heat = 0;
    this.playing = false;
    this.nextPop = 0;
    this.step = 0;
    this.nextStep = 0;
    this.fast = false;
  }

  // Browsers only start audio after a touch, so this runs on the first pointer event.
  unlock() {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 8;
      limiter.connect(ctx.destination);
      this.fx = ctx.createGain();
      this.bgm = ctx.createGain();
      this.fx.connect(limiter);
      this.bgm.connect(limiter);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, len);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.apply();
    }
    if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
  }

  apply() {
    if (!this.ctx) return;
    this.fx.gain.value = this.sound ? 0.8 : 0;
    this.bgm.gain.value = this.music ? 0.32 : 0;
  }

  suspend() { this.ctx?.suspend(); }

  resume() { this.ctx?.resume(); }

  tone(out, type, f0, f1, t, dur, vol) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(out, type, freq, t, dur, vol) {
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  get ready() { return this.sound && this.ctx?.state === 'running'; }

  // Each pop is one note higher; long chains keep cycling through the top octave.
  pop(chain, kind) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (this.nextPop > now + 0.12) return; // too many at once: skip instead of lagging behind
    const t = Math.max(now, this.nextPop);
    this.nextPop = t + 0.024;
    const i = chain < 16 ? chain : 11 + (chain % 5);
    const f = ROOT * 2 ** ((PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);
    this.tone(this.fx, 'triangle', f, f * 1.01, t, 0.16, 0.34);
    this.tone(this.fx, 'sine', f * 0.5, f * 0.25, t, 0.09, 0.3);
    this.hiss(this.fx, 'highpass', 2600, t, 0.045, 0.16);
    if (kind === 'gold') {
      this.tone(this.fx, 'square', 1568, 1568, t, 0.07, 0.09);
      this.tone(this.fx, 'square', 2093, 2093, t + 0.07, 0.22, 0.09);
    }
    if (kind === 'bomb') this.boom(0.6);
    if (kind === 'bolt') this.hiss(this.fx, 'bandpass', 3800, t, 0.18, 0.4);
  }

  boom(v = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.tone(this.fx, 'sine', 170, 32, t, 0.5, 0.9 * v);
    this.hiss(this.fx, 'lowpass', 900, t, 0.38, 0.6 * v);
  }

  crack() { if (this.ready) this.tone(this.fx, 'square', 420, 180, this.ctx.currentTime, 0.05, 0.08); }

  click() { if (this.ready) this.tone(this.fx, 'triangle', 660, 990, this.ctx.currentTime, 0.07, 0.25); }

  arp(notes, gap, type = 'square', vol = 0.12) {
    if (!this.ready) return;
    notes.forEach((n, i) => {
      const f = ROOT * 2 ** (n / 12);
      this.tone(this.fx, type, f, f, this.ctx.currentTime + i * gap, 0.22, vol);
    });
  }

  goal() { this.boom(0.8); this.arp([12, 16, 19, 24, 28, 31], 0.055); }

  reload() { if (this.ready) this.tone(this.fx, 'triangle', 520, 780, this.ctx.currentTime, 0.05, 0.12); }

  fever() { this.boom(0.9); this.arp([12, 16, 19, 24, 19, 24, 28, 31, 36], 0.05, 'square', 0.14); }

  surprise() { this.arp([24, 19, 24, 31], 0.06, 'square', 0.12); }

  second() { if (this.ready) this.tone(this.fx, 'square', 880, 880, this.ctx.currentTime, 0.06, 0.1); }

  splash() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.hiss(this.fx, 'bandpass', 1100, t, 0.3, 0.7);
    this.tone(this.fx, 'sine', 620, 140, t, 0.24, 0.4);
  }

  block() { if (this.ready) this.tone(this.fx, 'square', 1250, 900, this.ctx.currentTime, 0.06, 0.1); }

  crown() { this.arp([12, 16, 19, 24, 31], 0.045, 'square', 0.14); }

  clear() { this.arp([12, 19, 24, 28, 31, 36], 0.075, 'triangle', 0.3); }

  fail() { this.arp([7, 4, 0, -5], 0.13, 'triangle', 0.35); }

  card() { this.arp([12, 16, 24], 0.05, 'triangle', 0.3); }

  // Called every frame; schedules a little ahead so the beat survives slow frames.
  tick() {
    if (!this.music || !this.playing || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextStep < now) this.nextStep = now + 0.03;
    while (this.nextStep < now + 0.18) {
      this.beat(this.step, this.nextStep);
      this.step = (this.step + 1) % 64;
      this.nextStep += this.fast ? STEP * 0.78 : STEP;
    }
  }

  beat(s, t) {
    const chord = CHORDS[s >> 4];
    const i = s % 16;
    const f = (n) => ROOT * 2 ** (n / 12);
    if (i % 4 === 0) this.tone(this.bgm, 'sine', 140, 44, t, 0.2, 0.9);
    if (i % 4 === 2) this.hiss(this.bgm, 'highpass', 7000, t, 0.05, 0.25);
    if (i % 8 === 4) this.hiss(this.bgm, 'bandpass', 1900, t, 0.12, 0.45);
    if ([0, 3, 6, 10, 12, 14].includes(i)) this.tone(this.bgm, 'triangle', f(chord[0] - 24), f(chord[0] - 24), t, 0.16, 0.7);
    if (i % 2 === 0) this.tone(this.bgm, 'square', f(chord[(i / 2) % 3] + 12), f(chord[(i / 2) % 3] + 12), t, 0.09, 0.05 + this.heat * 0.09);
    if (this.heat > 0.5 && i % 2) this.hiss(this.bgm, 'highpass', 9000, t, 0.03, 0.2);
  }
}
