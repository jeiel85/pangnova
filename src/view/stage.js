// View state of one playfield: springs, debris, rings, lights and lettering. Turns the
// simulation and its events into the instance lists the Renderer draws.
import { SPAWN } from '../game/config.js';
import { Bodies } from './bodies.js';
import { Board } from './board.js';
import { KIND, STUFF } from './shaders/orb.js';
import { SHAPE } from './shaders/fx.js';
import { EMBER, GOLD, ICE, STEEL, WATER, WHITE } from './themes.js';
import { Wave } from './wave.js';

const TAU = Math.PI * 2;
const MAX_PARTS = 520;
const GROW = 0.2;
const SHRINK = 0.18;
const WARM = [1, 0.93, 0.78];
const BOSS = { shield: 0, iris: 1, runner: 2 };
const BOSS_GLOW = { shield: [1, 0.36, 0.16], iris: [0.62, 0.30, 1], runner: [0.25, 1, 0.45] };
const rand = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// What the orbs of a stage are made of follows from what is odd about the stage.
export const MADE_OF = { dash: 'metal', tiny: 'marble', jumbo: 'rubber', dark: 'night', boom: 'powder' };
// What is left of one: [shape, how many, size, speed, width/height]
const SPLINTERS = {
  jelly: [[SHAPE.shred, 3, 7.5, 250, 0.5], [SHAPE.drop, 5, 3.4, 300, 1]],
  metal: [[SHAPE.drop, 6, 3.2, 330, 1], [SHAPE.chip, 3, 4.5, 280, 1]],
  marble: [[SHAPE.shard, 5, 5.2, 290, 1], [SHAPE.glint, 1, 15, 60, 1]],
  rubber: [[SHAPE.shred, 5, 12, 340, 0.36], [SHAPE.drop, 5, 4.5, 260, 1]],
  night: [[SHAPE.shard, 6, 6, 300, 1], [SHAPE.glint, 1, 16, 50, 1]],
  powder: [[SHAPE.puff, 3, 24, 70, 1], [SHAPE.drop, 4, 2.2, 320, 1]],
};

export class Stage {
  constructor() {
    this.wave = new Wave();
    this.board = new Board();
    this.bodies = new Bodies();
    this.parts = [];
    this.rings = [];
    this.skins = [];
    this.ghosts = [];
    this.arcs = [];
    this.flares = [];
    this.lines = [];
    this.time = Math.random() * 60;
    this.glow = 0;
    this.dim = 0; // 0..1, lamps turned down behind a menu
    this.dimTo = 0;
    this.shake = 0;
    this.kick = 0;
    this.heat = 0;
    this.chain = 0; // 0..1, how big the running chain is
    this.open = 0; // 0..1, lights on (fever)
    this.calm = false;
    this.stuff = 'jelly';
  }

  reset() {
    for (const k of ['parts', 'rings', 'skins', 'ghosts', 'arcs', 'flares']) this[k].length = 0;
    this.chain = 0;
  }

  // ---- lettering -------------------------------------------------------------
  say(lines) { this.lines = lines; }

  // ---- events ----------------------------------------------------------------
  punch(k) { this.shake = Math.min(1, this.shake + k * (this.calm ? 0.25 : 1)); }

  ring(x, y, R, color, life = 0.5, width = 0.16) {
    if (this.rings.length < 24) this.rings.push({ x, y, R, color, life, max: life, width });
  }

  flare(x, y, r, color, life) { this.flares.push({ x, y, r, color, life, max: life }); }

  part(shape, x, y, size, speed, color, aspect = 1, up = 1) {
    if (this.parts.length >= MAX_PARTS) return;
    const a = Math.random() * TAU;
    const v = speed * rand(0.35, 1.1);
    const life = shape === SHAPE.puff ? rand(0.5, 0.9) : shape === SHAPE.glint ? rand(0.18, 0.32) : rand(0.55, 1.15);
    this.parts.push({
      x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, z: rand(4, 12), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(60, 210) * up,
      life, max: life, size: size * rand(0.6, 1.25), aspect, color, shape, rot: Math.random() * TAU, vr: rand(-11, 11), seed: Math.random(),
    });
  }

  splinter(x, y, stuff, color, k = 1, scale = 1) {
    // The longer the chain, the fewer scraps each orb leaves: big ones should look clean.
    const few = k * (1 - 0.55 * this.chain) * (this.parts.length > MAX_PARTS * 0.6 ? 0.4 : 1);
    for (const [shape, n, size, speed, aspect] of SPLINTERS[stuff]) {
      const count = Math.floor(n * few + Math.random());
      for (let i = 0; i < count; i++) this.part(shape, x, y, size * scale, speed * (1 + this.chain * 0.9), color, aspect);
    }
  }

  consume(e, sim) {
    const { candy } = this.look;
    const R = sim.blastRadius();
    switch (e.type) {
      case 'tap':
        this.wave.kick(e.x, e.y, R * 1.25, 190);
        this.bodies.shove(sim.orbs, e.x, e.y, R * 3.4, 190);
        this.ring(e.x, e.y, R * 3.1, WARM, 0.55, 0.13);
        this.flare(e.x, e.y, R * 3, WARM, 0.22);
        this.skins.push({ x: e.x, y: e.y, r0: 8, r1: R * 1.2, color: mix(WARM, GOLD, 0.4), t: 0, max: 0.34, seed: Math.random() });
        for (let i = 0; i < 9; i++) this.part(SHAPE.drop, e.x, e.y, 2.6, 380, WARM);
        this.punch(sim.fever > 0 ? 0.14 : 0.34);
        break;
      case 'pop': this.burst(e, sim, R); break;
      case 'crack':
        this.wave.kick(e.x, e.y, 20, 60);
        if (e.giant) {
          this.splinter(e.x, e.y, 'jelly', GOLD, 1.2, 1.2);
          this.ring(e.x, e.y, 90, GOLD, 0.35);
          this.punch(0.2);
        } else for (let i = 0; i < 3; i++) this.part(SHAPE.chip, e.x, e.y, 4.5, 230, STEEL);
        for (const o of sim.orbs) if (Math.abs(o.x - e.x) < 0.01 && Math.abs(o.y - e.y) < 0.01) { const b = this.bodies.of(o); b.hurt = 1; b.sv -= 7; }
        break;
      case 'zap':
        this.arcs.push({ ...e, life: 0.24, max: 0.24, seed: Math.random() * 99 });
        this.flare(e.tx, e.ty, 60, ICE, 0.2);
        break;
      case 'splash':
        this.wave.kick(e.x, e.y, e.r * 0.8, 120);
        this.skins.push({ x: e.x, y: e.y, r0: 14, r1: e.r, color: WATER, t: 0, max: 0.5, seed: Math.random() });
        this.ring(e.x, e.y, e.r * 1.05, ICE, 0.5, 0.2);
        for (let i = 0; i < 16; i++) this.part(SHAPE.drop, e.x, e.y, 3.6, 260, WATER);
        if (e.out) this.punch(0.15);
        break;
      case 'crown':
        for (let i = 0; i < 16; i++) this.part(i % 3 ? SHAPE.chip : SHAPE.glint, e.x, e.y, i % 3 ? 5.5 : 22, 360, GOLD);
        this.ring(e.x, e.y, 170, GOLD, 0.6, 0.12);
        this.flare(e.x, e.y, 260, GOLD, 0.5);
        this.punch(0.3);
        break;
      case 'big':
        this.sweep(e.shot.x, e.shot.y, 0.7, sim);
        break;
      case 'fever':
        this.wave.kick(sim.w / 2, sim.h / 2, sim.w * 0.6, 260);
        this.sweep(sim.w / 2, sim.h / 2, 1, sim);
        this.punch(0.5);
        break;
      case 'block':
        for (let i = 0; i < 4; i++) this.part(SHAPE.glint, e.x, e.y, 11, 190, STEEL);
        this.flare(e.x, e.y, 46, STEEL, 0.16);
        break;
      case 'rage':
        this.wave.kick(e.x, e.y, 130, 240);
        for (let i = 1; i <= 2; i++) this.ring(e.x, e.y, 130 * i, candy[0], 0.4 + i * 0.12, 0.14);
        this.flare(e.x, e.y, 320, candy[0], 0.5);
        this.punch(0.7);
        break;
      case 'echo':
        this.ring(e.x, e.y, R * 1.5, ICE, 0.4, 0.12);
        break;
      case 'flee':
        this.wave.kick(e.x, e.y, 70, 170);
        this.ring(e.x, e.y, 110, BOSS_GLOW.runner, 0.4, 0.14);
        for (let i = 1; i < 7; i++) this.flare(e.x + ((e.tx - e.x) * i) / 7, e.y + ((e.ty - e.y) * i) / 7, 60, BOSS_GLOW.runner, 0.16 + i * 0.05);
        break;
      case 'bossHit':
        this.wave.kick(e.x, e.y, 40, 130);
        for (let i = 0; i < 6; i++) this.part(SHAPE.shard, e.x, e.y, 6, 330, [0.32, 0.27, 0.45]);
        this.flare(e.x, e.y, 120, EMBER, 0.2);
        this.punch(0.14);
        break;
      case 'bossDead':
        this.sweep(e.x, e.y, 1, sim);
        for (let i = 0; i < 26; i++) this.part(SHAPE.shard, e.x, e.y, 13, 620, [0.30, 0.25, 0.42]);
        for (let i = 0; i < 22; i++) this.part(SHAPE.chip, e.x, e.y, 9, 560, STEEL);
        this.flare(e.x, e.y, 620, WARM, 0.9);
        this.punch(1);
        break;
      case 'goal':
        this.sweep(sim.w / 2, sim.h / 2, 0.8, sim);
        this.punch(0.35);
        this.heat = 1;
        break;
      case 'clear':
        this.sweep(sim.w / 2, sim.h * 0.45, 1, sim);
        break;
      default:
    }
  }

  burst(e, sim, R) {
    const { candy } = this.look;
    if (e.orb && this.ghosts.length < 40) this.ghosts.push({ o: e.orb, t: 0 });
    const gold = e.kind === 'gold' || e.kind === 'crown';
    const color = gold ? GOLD : e.kind === 'bomb' ? EMBER : e.kind === 'bolt' ? ICE : candy[e.color];
    const stuff = gold || e.kind === 'giant' || e.kind === 'split' ? 'jelly' : this.stuff;
    const reach = e.finale ? 40 : R * (e.kind === 'giant' ? 3.6 : e.kind === 'bomb' ? 1.8 : 0.9) * 0.72 ** Math.min(4, (e.shot?.kills ?? 1) > 1 && sim.fever <= 0 ? 1 : 0);
    this.wave.kick(e.x, e.y, Math.min(140, reach * 0.9), e.kind === 'giant' ? 300 : 95);
    const near = this.parts.length < MAX_PARTS * 0.75;
    if (near) this.bodies.shove(sim.orbs, e.x, e.y, reach * 2.2 + 20, 90);
    if (stuff !== 'powder' || gold) this.skins.push({ x: e.x, y: e.y, r0: 12, r1: reach * 1.02, color, t: 0, max: 0.3 + this.chain * 0.05, seed: Math.random() });
    if (gold) for (let i = 0; i < 9; i++) this.part(SHAPE.chip, e.x, e.y, 5, 330, GOLD, 1, 1.4);
    else this.splinter(e.x, e.y, stuff, color, e.finale ? 0.55 : 1, e.kind === 'giant' ? 1.8 : 1);
    if (e.kind === 'giant') {
      for (const c of candy) this.splinter(e.x, e.y, 'jelly', c, 2.4, 1.6);
      this.sweep(e.x, e.y, 0.9, sim);
      this.punch(0.8);
    }
    if (e.kind === 'bomb') {
      this.ring(e.x, e.y, R * 2.6, EMBER, 0.5, 0.14);
      this.flare(e.x, e.y, R * 4, EMBER, 0.3);
      for (let i = 0; i < 5; i++) this.part(SHAPE.chip, e.x, e.y, 5, 360, [0.3, 0.28, 0.36]);
      this.punch(0.24);
    }
    this.punch(0.03);
    this.heat = Math.min(1, this.heat + 0.02);
  }

  // One clean front that carries every scrap out of the picture.
  sweep(x, y, k, sim) {
    const far = Math.hypot(sim.w, sim.h);
    this.ring(x, y, far * 0.85, WARM, 0.75, 0.07);
    this.wave.kick(x, y, 90 + 60 * k, 260 * k);
    this.bodies.shove(sim.orbs, x, y, far * 0.6, 170 * k);
    this.front = { x, y, r: 0, v: far * 1.35, max: far * 0.9 };
    for (let i = this.parts.length - 1; i >= 0; i--) this.parts[i].swept = false;
  }

  // ---- time ------------------------------------------------------------------
  update(dt, sim) {
    this.time += dt;
    const ease = (from, to, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.open = ease(this.open, sim.fever > 0 && !this.calm ? 1 : sim.fever > 0 ? 0.55 : 0, sim.fever > 0 ? 7 : 3);
    this.heat = sim.fever > 0 ? 1 : Math.max(0, this.heat - dt * 0.35);
    let live = 0;
    for (const b of sim.blasts) {
      if (b.t < GROW + b.hold) live += 1;
      this.wave.hold(b.x, b.y, b.r, 6);
    }
    this.live = live;
    this.chain = ease(this.chain, Math.min(1, live / 26), live ? 5 : 2.2);
    if (this.front) {
      const f = this.front;
      const was = f.r;
      f.r += f.v * dt;
      for (const p of this.parts) {
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d >= was && d < f.r) {
          p.vx += (dx / d) * f.v * 0.75;
          p.vy += (dy / d) * f.v * 0.75;
          p.vz = Math.max(p.vz, 60);
          p.free = true;
        }
      }
      if (f.r > f.max) this.front = null;
    }
    this.glow = ease(this.glow, this.lines.length ? 1 : 0, 9);
    this.board.write(this.wave, this.lines);
    this.wave.step(dt, this.calm);
    this.bodies.update(dt, sim, this.stuff === 'metal' || this.stuff === 'marble' || this.stuff === 'night');
    const drag = Math.exp(-3.1 * dt);
    const slide = Math.exp(-7 * dt);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      const k = p.free ? 1 : p.z <= 0 && p.shape !== SHAPE.puff ? slide : drag;
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shape === SHAPE.puff || p.shape === SHAPE.glint) { p.z += 12 * dt; continue; }
      p.vz -= 640 * dt;
      p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.32; p.vr *= 0.5; }
      p.rot += p.vr * dt;
    }
    for (const key of ['rings', 'arcs', 'flares']) {
      for (const it of this[key]) it.life -= dt;
      this[key] = this[key].filter((it) => it.life > 0);
    }
    for (const g of this.ghosts) g.t += dt / 0.075;
    this.ghosts = this.ghosts.filter((g) => g.t < 1);
    for (const s of this.skins) s.t += dt / s.max;
    this.skins = this.skins.filter((s) => s.t < 1);
  }

  // ---- lists -----------------------------------------------------------------
  fx(batch, shape, x, y, hw, hh, rot, rgb, a, param = 0, seed = 0, lift = 0) {
    let i = batch.next();
    if (i < 0) return;
    const d = batch.data;
    d[i++] = x; d[i++] = y; d[i++] = hw; d[i++] = hh;
    d[i++] = rot; d[i++] = shape; d[i++] = param; d[i++] = seed;
    d[i++] = rgb[0]; d[i++] = rgb[1]; d[i++] = rgb[2]; d[i++] = a;
    d[i] = lift;
  }

  light(batch, x, y, r, reach, rgb, k, edge) {
    let i = batch.next();
    if (i < 0) return;
    const d = batch.data;
    d[i++] = x; d[i++] = y; d[i++] = r; d[i++] = reach;
    d[i++] = rgb[0] * k; d[i++] = rgb[1] * k; d[i++] = rgb[2] * k; d[i] = edge;
  }

  // Fills the renderer's batches and returns this frame's settings.
  compose(R, sim, { world, frame, gauge }) {
    const { look, time } = this;
    const { candy } = look;
    const crowd = 1 / (1 + Math.max(0, sim.blasts.length - 8) * 0.06);
    const white = this.chain * 0.3;
    for (const b of sim.blasts) {
      const end = GROW + b.hold;
      const out = b.t > end ? Math.max(0, 1 - (b.t - end) / SHRINK) : 1;
      const k = (1.05 + 1.5 * Math.max(0, 1 - b.t / 0.16)) * out * crowd * (this.calm ? 0.72 : 1) * (1 - 0.42 * this.open);
      const color = b.from.link === 0 && b.color === 0 ? WARM : mix(candy[b.color], WARM, white);
      this.light(R.lights, b.x, b.y, b.r, Math.max(b.r + 42, b.R * 2.1 + 34), color, k, 1);
    }
    for (const f of this.flares) this.light(R.lights, f.x, f.y, 0, f.r, f.color, 1.6 * (f.life / f.max) ** 2 * (this.calm ? 0.5 : 1), 0);
    // Raised lettering lights the pins round it.
    for (const { x, y, width, height } of this.lines) {
      const n = Math.max(1, Math.round(width / height));
      for (let i = 0; i < n; i++) this.light(R.lights, x + ((i + 0.5) / n - 0.5) * width * 0.9, y, 0, height * 1.05, look.letter, 0.2 * this.glow * look.bulb * (1 - this.open), 0);
    }
    for (const a of this.arcs) this.light(R.lights, (a.x + a.tx) / 2, (a.y + a.ty) / 2, 0, 90, ICE, 0.7 * (a.life / a.max), 0);

    const night = sim.spec?.twists.includes('dark') && sim.phase === 'play' ? 1 : 0;
    this.dark = (this.dark ?? 0) + (night - (this.dark ?? 0)) * 0.08;
    const lamp = 1 - 0.80 * this.dim;
    const dim = (1 - 0.72 * this.dark * (1 - this.open)) * lamp;

    for (const o of sim.orbs) this.orb(R, o);
    // For a few frames after it is hit an orb is still there, blown up to bursting.
    for (const g of this.ghosts) this.orb(R, g.o, g.t);
    if (sim.boss) this.boss(R, sim.boss);
    for (const s of sim.shards) {
      const a = Math.atan2(s.vy, s.vx);
      for (let i = 1; i < 5; i++) this.fx(R.over, SHAPE.glow, s.x - s.vx * i * 0.011, s.y - s.vy * i * 0.011, 11 - i * 1.7, 11 - i * 1.7, 0, candy[s.color], 0.8 - i * 0.14, 0, 0, 4);
      this.fx(R.over, SHAPE.glint, s.x, s.y, 15, 15, a, candy[s.color], 1, 0, 0, 4);
      this.light(R.lights, s.x, s.y, 0, 34, candy[s.color], 0.35, 0);
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const e = 1 - (1 - k) ** 2.6;
      this.fx(R.under, SHAPE.ring, r.x, r.y, r.R * e, r.R * e, 0, r.color, (1 - k) ** 1.5 * (this.calm ? 0.45 : 0.85), r.width * (1 - k * 0.55));
    }
    for (const s of this.skins) {
      const e = 1 - (1 - s.t) ** 3;
      const r = s.r0 + (s.r1 - s.r0) * e;
      this.fx(R.over, SHAPE.skin, s.x, s.y, r, r, 0, s.color, 1, s.t, s.seed);
    }
    for (const a of this.arcs) this.arc(R.over, a);
    for (const p of this.parts) {
      const k = p.life / p.max;
      if (p.shape === SHAPE.puff) {
        const r = p.size * (0.6 + (1 - k) * 1.1);
        this.fx(R.over, p.shape, p.x, p.y, r, r, p.rot, p.color, 1, 1 - k, p.seed, p.z * 0.6);
      } else if (p.shape === SHAPE.glint) {
        const r = p.size * Math.sin(k * Math.PI);
        this.fx(R.over, p.shape, p.x, p.y, r, r, 0, p.color, 1, 0, 0, p.z * 0.6);
      } else {
        const r = p.size * Math.min(1, k * 3.2) * (1 + p.z * 0.006);
        if (p.size > 3) this.fx(R.under, SHAPE.shadow, p.x + p.z * 0.16, p.y + p.z * 0.22 + 1, r * 1.25, r * 1.1, 0, WHITE, 0.34 * Math.max(0, 1 - p.z / 60));
        this.fx(R.over, p.shape, p.x, p.y, r, r * p.aspect, p.rot, p.color, 1, time * 2.2 + p.seed * 9, p.seed, p.z * 0.62);
      }
    }

    const wob = this.shake ** 2 * 9;
    const open = this.open;
    const lerp = (a, b) => a.map((v, i) => v + (b[i] - v) * open);
    return {
      wave: this.wave, time, world, frame, gauge,
      rect: [world[0], world[1], 1 / world[2], 1 / world[3]],
      grid: [this.wave.x - this.wave.cell / 2, this.wave.y - this.wave.cell / 2, 1 / (this.wave.w * this.wave.cell), 1 / (this.wave.h * this.wave.cell)],
      zoom: 1 + this.shake ** 2 * 0.012,
      shake: [Math.sin(time * 67) * wob, Math.cos(time * 79) * wob],
      amb: lerp(look.amb, look.fever.amb).map((v) => v * dim),
      key: lerp(look.key, look.fever.key).map((v) => v * (1 - 0.86 * this.dark * (1 - open)) * lamp),
      gap: lerp(look.gap, look.fever.gap), pin: look.pin, letter: lerp(look.letter, look.fever.letter), ink: look.bulb * (1 - 0.75 * open) * (1 - 0.5 * this.dim),
      body: [0.34, 0.62].map((v) => v * (1 - 0.9 * this.dark * (1 - open)) * lamp),
      open, glow: 1.7, film: sim.blasts.length > 0, haze: 0.10 + 0.06 * this.chain, lip: 1,
      candy: candy.flat(), dark: this.dark * (1 - open), gaugeCol: look.gauge,
    };
  }

  orb(R, o, burst = 0) {
    if (o.birth > SPAWN.rest) return;
    const b = this.bodies.of(o);
    const age = 1 - Math.max(0, o.birth) / SPAWN.rest;
    // New ones swell past their size and settle.
    const size = age < 1 ? Math.min(1.22, Math.sin(age * 2.1) * 1.18) : 1;
    if (size <= 0.02) return;
    const { candy } = this.look;
    let color = candy[o.color];
    let r = o.r * (1.08 + 0.42 * burst);
    const stuff = o.kind === 'normal' ? STUFF[this.stuff] : 0;
    let x = o.x + b.ox;
    let y = o.y + b.oy;
    const more = [0, 0, 0, 0];
    if (o.kind === 'gold') { color = GOLD; r *= 1.02; this.light(R.lights, x, y, 0, 46, GOLD, 0.22, 0); }
    else if (o.kind === 'bomb') { r *= 1.12; this.light(R.lights, x, y, 0, 58, EMBER, 0.24 + 0.12 * Math.sin(this.time * 9 + b.phase * 9), 0); }
    else if (o.kind === 'bolt') { color = ICE; this.light(R.lights, x, y, 0, 60, ICE, 0.26, 0); }
    else if (o.kind === 'crown') { r *= 1.3; this.light(R.lights, x, y, 0, 105, GOLD, 0.42, 0); }
    else if (o.kind === 'water') { color = WATER; r *= 1.16; }
    else if (o.kind === 'split') { r *= 1.1; more[0] = o.color; }
    else if (o.kind === 'giant') { r = o.r * (1.02 + 0.03 * Math.sin(this.time * 5)); color = GOLD; more[0] = o.hp; more[1] = o.maxHp; more[2] = Math.max(b.hurt, o.cool * 4); this.light(R.lights, x, y, 0, 130, GOLD, 0.3, 0); }
    else if (o.armored && o.hp > 1) more[0] = o.hp;
    // Fast metal stretches along its path; everything else only wobbles.
    let angle = b.angle;
    let s = b.s;
    if (stuff === STUFF.metal) {
      const v = Math.hypot(o.vx, o.vy);
      s += Math.min(0.30, v / 620);
      angle = Math.atan2(o.vy, o.vx);
    }
    const lift = 3.5;
    const sh = r * size;
    this.fx(R.under, SHAPE.shadow, x + 3.2, y + 4.6, sh * 1.55, sh * 1.45, 0, WHITE, 0.62);
    let i = R.orbs.next();
    if (i < 0) return;
    const d = R.orbs.data;
    d[i++] = x; d[i++] = y; d[i++] = r; d[i++] = lift;
    d[i++] = angle; d[i++] = s; d[i++] = b.phase; d[i++] = size;
    d[i++] = color[0]; d[i++] = color[1]; d[i++] = color[2]; d[i++] = KIND[o.kind] + stuff * 16;
    d[i++] = b.gx; d[i++] = b.gy; d[i++] = b.fear; d[i++] = b.blink < 0 ? 0 : 1;
    d[i++] = more[0]; d[i++] = more[1]; d[i++] = more[2]; d[i] = more[3];
  }

  boss(R, b) {
    const body = this.bodies.of(b);
    const e = 0.12;
    const watch = this.watch;
    body.gx += ((watch ? Math.sign(watch.x - b.x) * 0.7 : 0) - body.gx) * e;
    this.light(R.lights, b.x, b.y, 0, b.r * 4.2, BOSS_GLOW[b.kind], 0.55 + 0.5 * b.hurt, 0);
    this.fx(R.under, SHAPE.shadow, b.x + 9, b.y + 15, b.r * 2.1, b.r * 2, 0, WHITE, 0.75);
    let i = R.orbs.next();
    if (i < 0) return;
    const d = R.orbs.data;
    const jolt = b.hurt * 3;
    d[i++] = b.x + rand(-jolt, jolt); d[i++] = b.y + rand(-jolt, jolt); d[i++] = b.r; d[i++] = 8;
    const rush = b.dash > 0 ? 0.3 : 0;
    d[i++] = rush ? Math.atan2(b.ty - b.y, b.tx - b.x) : 0; d[i++] = rush; d[i++] = 0.3; d[i++] = 1 + b.hurt * 0.07;
    d[i++] = BOSS[b.kind]; d[i++] = 0; d[i++] = 0; d[i++] = KIND.boss;
    d[i++] = body.gx; d[i++] = 0.25; d[i++] = b.hurt; d[i++] = 1;
    d[i++] = b.angle; d[i++] = b.gap; d[i++] = b.hp / b.maxHp; d[i] = b.hurt;
  }

  arc(batch, a) {
    const n = 7;
    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const k = a.life / a.max;
    const step = Math.floor(this.time * 40);
    let px = a.x;
    let py = a.y;
    for (let i = 1; i <= n; i++) {
      const wob = i === n ? 0 : (Math.sin(a.seed + i * 12.9 + step * 7.7) * 0.5 + Math.sin(a.seed * 3 + i * 4.1 + step * 3.1) * 0.5) * 15;
      const qx = a.x + (dx * i) / n - (dy / len) * wob;
      const qy = a.y + (dy * i) / n + (dx / len) * wob;
      const l = Math.hypot(qx - px, qy - py) / 2;
      this.fx(batch, SHAPE.line, (px + qx) / 2, (py + qy) / 2, l + 2.5, 8 * (0.5 + k * 0.5), Math.atan2(qy - py, qx - px), ICE, Math.min(1, k * 2.2));
      px = qx;
      py = qy;
    }
  }
}
