// View: turns the simulation state and its events into sprites. Owns particles,
// camera shake and floating words, none of which affect the rules.
import { Batch, SHAPE } from './gl.js';
import { COAL, GOLD, ICE, STEEL, THEME_LOOK, WATER, WHITE } from './themes.js';

import { SPAWN } from '../game/config.js';

const TAU = Math.PI * 2;
const MAX_PARTS = 1500;
const BIRTH = SPAWN.rest;
const rand = (a, b) => a + Math.random() * (b - a);

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.batch = new Batch(canvas);
    this.parts = [];
    this.rings = [];
    this.words = [];
    this.arcs = [];
    this.waves = new Float32Array(48);
    this.shake = 0;
    this.flash = 0;
    this.flashGate = 0;
    this.heat = 0;
    this.time = 0;
    this.calm = false;
    this.look = THEME_LOOK.night;
    this.view = { scale: 1, x: 0, y: 0, dpr: 1 };
  }

  setTheme(id) { this.look = THEME_LOOK[id]; }

  setWords(list) {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    list.slice(0, 8).forEach((word, i) => {
      let size = 150;
      g.font = `${size}px "Black Han Sans", sans-serif`;
      size *= Math.min(1, 205 / g.measureText(word).width);
      g.font = `${size}px "Black Han Sans", sans-serif`;
      g.lineWidth = 26;
      g.strokeStyle = '#000';
      g.strokeText(word, i * 256 + 128, 132);
      g.fillStyle = '#fff';
      g.fillText(word, i * 256 + 128, 132);
    });
    this.batch.uploadWords(c);
  }

  // `field` is the CSS-pixel rectangle the world must fit into.
  layout(field, world) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.batch.resize(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr));
    const scale = Math.min(field.w / world.w, field.h / world.h) * dpr;
    this.view = {
      dpr, scale,
      x: field.x * dpr + (field.w * dpr - world.w * scale) / 2,
      y: field.y * dpr + (field.h * dpr - world.h * scale) / 2,
    };
  }

  toWorld(cx, cy) {
    const { dpr, scale, x, y } = this.view;
    return { x: (cx * dpr - x) / scale, y: (cy * dpr - y) / scale };
  }

  reset() {
    this.parts.length = 0;
    this.rings.length = 0;
    this.words.length = 0;
    this.arcs.length = 0;
  }

  burst(x, y, color, n, speed, size) {
    for (let i = 0; i < n && this.parts.length < MAX_PARTS; i++) {
      const a = Math.random() * TAU;
      const v = speed * rand(0.25, 1);
      const life = rand(0.35, 0.8);
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life,
        size: size * rand(0.5, 1.2), color, shape: Math.random() < 0.3 ? SHAPE.star : SHAPE.disc,
        rot: Math.random() * TAU, vr: rand(-9, 9),
      });
    }
  }

  ring(x, y, R, color, life = 0.45) { this.rings.push({ x, y, R, color, life, max: life }); }

  word(x, y, index, size, color) {
    if (this.words.length > 14) this.words.shift();
    this.words.push({ x, y, index, size, color, life: 0.75, rot: rand(-0.3, 0.3) });
  }

  punch(shake, flash) {
    this.shake = Math.min(1, this.shake + shake * (this.calm ? 0.35 : 1));
    // Photosensitivity: at most about two full-screen flashes per second, none in calm mode.
    if (flash && !this.calm && this.flashGate <= 0) {
      this.flash = flash;
      this.flashGate = 0.5;
    }
  }

  consume(e, sim) {
    const candy = this.look.candy;
    switch (e.type) {
      case 'tap':
        this.ring(e.x, e.y, 150, WHITE, 0.5);
        this.burst(e.x, e.y, GOLD, 26, 330, 6);
        this.word(e.x, e.y - 20, 0, 58, GOLD);
        this.punch(sim.fever > 0 ? 0.18 : 0.3, sim.fever > 0 ? 0 : 0.18);
        break;
      case 'pop': {
        const color = e.kind === 'gold' ? GOLD : candy[e.color];
        const crowded = this.parts.length > MAX_PARTS * 0.6;
        this.burst(e.x, e.y, color, crowded ? 4 : 10, 240, 5);
        if (e.kind === 'gold') {
          this.burst(e.x, e.y, GOLD, 12, 330, 8);
          this.ring(e.x, e.y, 90, GOLD);
        }
        if (e.kind === 'giant') {
          for (const c of candy) this.burst(e.x, e.y, c, 26, 520, 10);
          for (let i = 1; i <= 3; i++) this.ring(e.x, e.y, 120 * i, candy[i], 0.4 + i * 0.1);
          this.word(e.x, e.y, 5, 110, GOLD);
          this.punch(0.9, 0.4);
        }
        if (e.kind === 'bomb') {
          this.ring(e.x, e.y, 190, candy[1], 0.55);
          this.punch(0.3, 0.12);
        }
        if (e.finale) this.ring(e.x, e.y, 60, color, 0.35);
        if (e.chain % 9 === 0 || e.kind === 'bomb') {
          this.word(e.x, e.y - 10, e.kind === 'bomb' ? 3 : 1 + (e.chain / 9) % 4 | 0, 30 + Math.min(30, e.chain * 0.4), color);
        }
        this.punch(0.05, 0);
        this.heat = Math.min(1, this.heat + 0.02);
        break;
      }
      case 'crack':
        this.burst(e.x, e.y, e.giant ? GOLD : STEEL, e.giant ? 14 : 5, e.giant ? 320 : 160, e.giant ? 7 : 4);
        if (e.giant) this.punch(0.2, 0);
        break;
      case 'zap':
        this.arcs.push({ ...e, life: 0.22 });
        break;
      case 'splash':
        this.burst(e.x, e.y, WATER, 22, 260, 6);
        this.burst(e.x, e.y, ICE, 8, 200, 4);
        this.ring(e.x, e.y, e.r, WATER, 0.6);
        this.ring(e.x, e.y, e.r * 0.6, ICE, 0.45);
        if (e.out) this.punch(0.15, 0);
        break;
      case 'crown':
        for (const c of candy) this.burst(e.x, e.y, c, 9, 420, 7);
        this.ring(e.x, e.y, 130, GOLD, 0.6);
        this.word(e.x, e.y - 14, 7, 78, GOLD);
        this.punch(0.35, 0.2);
        break;
      case 'fever':
        for (let i = 0; i < 5; i++) this.ring(sim.w / 2, sim.h / 2, 120 * (i + 1), candy[i], 0.45 + i * 0.1);
        for (const c of candy) this.burst(sim.w / 2, sim.h / 2, c, 22, 620, 9);
        this.punch(0.8, 0.4);
        break;
      case 'block':
        this.burst(e.x, e.y, STEEL, 6, 220, 4);
        break;
      case 'rage':
        for (let i = 1; i <= 3; i++) this.ring(e.x, e.y, 90 * i, candy[0], 0.35 + i * 0.12);
        this.punch(0.7, 0.3);
        break;
      case 'echo':
        this.ring(e.x, e.y, 80, ICE);
        break;
      case 'bossHit':
        this.burst(e.x, e.y, GOLD, 8, 260, 5);
        this.punch(0.12, 0);
        break;
      case 'bossDead':
        for (const c of candy) this.burst(e.x, e.y, c, 40, 520, 10);
        for (let i = 1; i <= 4; i++) this.ring(e.x, e.y, 110 * i, candy[i], 0.4 + i * 0.12);
        this.word(e.x, e.y, 5, 120, GOLD);
        this.punch(1, 0.6);
        break;
      case 'goal':
        this.punch(0.5, 0.35);
        this.heat = 1;
        break;
      case 'clear':
        for (const c of candy) this.burst(sim.w / 2, sim.h * 0.4, c, 26, 520, 9);
        this.punch(0.4, 0);
        break;
      default:
    }
  }

  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.flashGate -= dt;
    this.heat = this.fever ? 1 : Math.max(0, this.heat - dt * 0.35);
    const drag = Math.exp(-2.6 * dt);
    for (const p of this.parts) {
      p.life -= dt;
      p.vx *= drag;
      p.vy = p.vy * drag + 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const list of ['rings', 'words', 'arcs']) {
      for (const it of this[list]) it.life -= dt;
      this[list] = this[list].filter((it) => it.life > 0);
    }
  }

  render(sim) {
    if (this.batch.lost) return;
    this.fever = Boolean(sim?.fever > 0);
    const { batch: B, look, view } = this;
    const { scale: S } = view;
    const wob = this.shake * this.shake * 16 * view.dpr;
    const ox = view.x + Math.sin(this.time * 71) * wob;
    const oy = view.y + Math.cos(this.time * 83) * wob;
    const X = (x) => ox + x * S;
    const Y = (y) => oy + y * S;

    const blasts = sim ? sim.blasts : [];
    const waves = Math.min(12, blasts.length);
    for (let i = 0; i < waves; i++) {
      const b = blasts[blasts.length - 1 - i];
      this.waves.set([X(b.x), Y(b.y), Math.max(1, b.r * S), 0.55], i * 4);
    }
    B.background({
      cell: 17 * view.dpr, time: this.calm ? 0 : this.time, heat: this.heat, waves: this.waves, waveCount: waves,
      base: look.base, base2: look.base2, dot1: look.dot1, hot: look.hot,
    });

    for (const b of blasts) this.drawBlast(b, X, Y, S);
    if (sim) {
      const focus = this.nearestThreat(sim);
      this.dark = sim.spec?.twist === 'dark' && sim.phase === 'play' && sim.fever <= 0;
      for (const o of sim.orbs) {
        if (this.dark && o.birth <= 0 && o.kind !== 'water' && !this.lit(o, blasts)) this.drawShadow(o, X, Y, S, focus);
        else this.drawOrb(o, X, Y, S, focus);
      }
      if (sim.boss) this.drawBoss(sim.boss, X, Y, S, focus);
      for (const s of sim.shards) {
        const a = Math.atan2(s.vy, s.vx);
        B.add(SHAPE.line, X(s.x) - Math.cos(a) * 9 * S, Y(s.y) - Math.sin(a) * 9 * S, 20 * S, 5 * S, a, look.candy[s.color], 1);
        B.add(SHAPE.star, X(s.x), Y(s.y), 7 * S, 7 * S, a, WHITE, 1);
      }
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max;
      const e = 1 - (1 - k) ** 3;
      B.add(SHAPE.ring, X(r.x), Y(r.y), r.R * e * S, r.R * e * S, 0, r.color, 1 - k, 0.22 * (1 - k) + 0.02);
    }
    for (const a of this.arcs) this.drawArc(a, X, Y, S);
    for (const p of this.parts) {
      const k = p.life / p.max;
      const r = p.size * Math.min(1, k * 2) * S;
      B.add(p.shape, X(p.x), Y(p.y), r, r, p.rot, p.color, 1);
    }
    for (const w of this.words) {
      const age = 0.75 - w.life;
      const pop = age < 0.12 ? 0.4 + (age / 0.12) * 0.85 : 1.25 - Math.min(0.25, (age - 0.12) * 2);
      const r = w.size * pop * S;
      B.add(SHAPE.glyph, X(w.x), Y(w.y - age * 40), r, r, w.rot, w.color, Math.min(1, w.life * 5), 0, 0, w.index);
    }
    if (this.flash > 0) {
      const { width: W, height: H } = this.canvas;
      B.add(SHAPE.disc, W / 2, H / 2, W + H, W + H, 0, WHITE, this.flash);
    }
    B.flush(look.ink);
  }

  nearestThreat(sim) { return sim.blasts[sim.blasts.length - 1] ?? null; }

  lit(o, blasts) { return blasts.some((b) => Math.hypot(b.x - o.x, b.y - o.y) < b.r * 2.2 + 30); }

  // Lights out: only eyes in the dark, whatever kind of orb it is.
  drawShadow(o, X, Y, S, focus) {
    const { ink } = this.look;
    this.batch.add(SHAPE.disc, X(o.x), Y(o.y), o.r * S, o.r * S, 0, ink, 0.75);
    this.eyes(X(o.x), Y(o.y), o.r * S, focus, X, Y, S, ink, 0.3, false);
  }

  drawBlast(b, X, Y, S) {
    const c = this.look.candy[b.color];
    const r = b.r * 1.16 * S;
    if (r < 1) return;
    const pulse = 1 + Math.sin(b.t * 22) * 0.025;
    this.batch.add(SHAPE.burst, X(b.x), Y(b.y), r * pulse, r * pulse, b.spin + b.t * 0.5, c, 0.92, 13, 0, 0.07);
  }

  drawOrb(o, X, Y, S, focus) {
    const B = this.batch;
    const { ink, candy } = this.look;
    const x = X(o.x);
    const y = Y(o.y);
    if (o.birth > BIRTH) return;
    // New orbs swell past their size and settle.
    const age = 1 - Math.max(0, o.birth) / BIRTH;
    let r = o.r * S * (age < 1 ? Math.sin(age * 2.2) * 1.24 : 1);
    if (r <= 0) return;
    let color = candy[o.color];
    if (o.kind === 'water') {
      // The only orb without a candy colour or eyes that look for trouble: read it as "keep away".
      const w = r * 1.25;
      B.add(SHAPE.disc, x, y, w * 1.22, w * 1.22, 0, WHITE, 1);
      B.add(SHAPE.disc, x, y, w * 1.06, w * 1.06, 0, ink, 1);
      B.add(SHAPE.orb, x, y, w * 0.98, w * 0.98, 0, WATER, 1, 1);
      B.add(SHAPE.line, x, y, w * 0.55, w * 0.17, 0.785, WHITE, 1);
      B.add(SHAPE.line, x, y, w * 0.55, w * 0.17, -0.785, WHITE, 1);
      return;
    }
    if (o.kind === 'crown') {
      color = GOLD;
      r *= 1.35;
      const beat = 1 + Math.sin(this.time * 7) * 0.08;
      B.add(SHAPE.glow, x, y, r * 3.4, r * 3.4, 0, GOLD, 0.55, 0, 1);
      B.add(SHAPE.burst, x, y, r * 1.6 * beat, r * 1.6 * beat, this.time * 1.2, candy[4], 1, 8, 0, 0.1);
      for (const i of [-1, 0, 1]) {
        const h = r * (i ? 0.55 : 0.75);
        B.add(SHAPE.star, x + i * r * 0.62, y - r * (i ? 1.05 : 1.3), h * 1.25, h * 1.25, i * 0.35, ink, 1);
        B.add(SHAPE.star, x + i * r * 0.62, y - r * (i ? 1.05 : 1.3), h, h, i * 0.35, GOLD, 1);
      }
    } else if (o.kind === 'giant') {
      const hurt = Math.max(0, o.cool) * 1.6;
      r *= 1 + hurt + Math.sin(this.time * 5) * 0.03;
      B.add(SHAPE.burst, x, y, r * 1.32, r * 1.32, this.time * 0.8, hurt ? WHITE : GOLD, 1, 12, 0, 0.06);
      for (let i = 0; i < o.hp; i++) {
        const a = -Math.PI / 2 + (i / o.maxHp) * TAU;
        B.add(SHAPE.disc, x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, 6 * S, 6 * S, 0, ink, 1);
        B.add(SHAPE.disc, x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, 4 * S, 4 * S, 0, WHITE, 1);
      }
    } else if (o.kind === 'split') {
      for (let i = 0; i < 3; i++) {
        const a = this.time * 1.6 + (i * TAU) / 3;
        B.add(SHAPE.orb, x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, r * 0.72, r * 0.72, 0, candy[(o.color + i) % 5], 1, 0.8);
      }
    } else if (o.kind === 'gold') {
      color = GOLD;
      B.add(SHAPE.star, x, y, r * 1.75, r * 1.75, this.time * 1.5 + o.color, ink, 1);
      B.add(SHAPE.star, x, y, r * 1.5, r * 1.5, this.time * 1.5 + o.color, GOLD, 1);
    } else if (o.kind === 'bomb') {
      color = COAL;
      r *= 1.16 + Math.sin(this.time * 9 + o.color) * 0.06;
      B.add(SHAPE.burst, x, y, r * 1.5, r * 1.5, this.time, candy[1], 1, 9, 0, 0.12);
    } else if (o.kind === 'bolt') {
      color = ICE;
      B.add(SHAPE.bolt, x + r * 0.95, y - r * 0.95, r * 1.05, r * 1.05, 0.2, ink, 1);
      B.add(SHAPE.bolt, x + r * 0.95, y - r * 0.95, r * 0.75, r * 0.75, 0.2, GOLD, 1);
    } else if (o.kind === 'shard') {
      for (let i = 0; i < 3; i++) {
        const a = this.time * 2 + (i * TAU) / 3;
        B.add(SHAPE.star, x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4, r * 0.55, r * 0.55, a, color, 1);
      }
    }
    if (o.armored && o.hp > 1) {
      B.add(SHAPE.disc, x, y, r * 1.4, r * 1.4, 0, ink, 1);
      B.add(SHAPE.ring, x, y, r * 1.28, r * 1.28, 0, STEEL, 1, 0.22);
    }
    B.add(SHAPE.orb, x, y, r, r, 0, color, 1, 0.84);
    this.eyes(x, y, r, focus, X, Y, S, ink, 0.3, o.kind === 'bomb');
  }

  eyes(x, y, r, focus, X, Y, S, ink, size, angry) {
    const B = this.batch;
    let lx = 0;
    let ly = 0;
    let fear = 0;
    if (focus) {
      const dx = X(focus.x) - x;
      const dy = Y(focus.y) - y;
      const d = Math.hypot(dx, dy) || 1;
      lx = dx / d;
      ly = dy / d;
      fear = Math.max(0, 1 - d / (150 * S));
    }
    const e = r * size * (1 + fear * 0.35);
    for (const side of [-1, 1]) {
      const ex = x + side * r * 0.33;
      const ey = y - r * 0.02;
      B.add(SHAPE.disc, ex, ey, e, e, 0, WHITE, 1);
      const p = e * (0.58 - fear * 0.2);
      B.add(SHAPE.disc, ex + lx * e * 0.4, ey + ly * e * 0.4, p, p, 0, ink, 1);
      if (angry) B.add(SHAPE.disc, ex, ey - e * 0.95, e * 1.15, e * 0.42, side * -0.45, ink, 1);
    }
  }

  drawBoss(b, X, Y, S, focus) {
    const { ink, candy } = this.look;
    const x = X(b.x) + (b.hurt ? rand(-4, 4) * S * b.hurt : 0);
    const y = Y(b.y);
    const r = b.r * S * (1 + b.hurt * 0.12);
    const B = this.batch;
    B.add(SHAPE.burst, x, y, r * 1.45, r * 1.45, this.time * 0.6, b.hurt > 0.5 ? WHITE : candy[0], 1, 11, 0, 0.06);
    B.add(SHAPE.orb, x, y, r, r, 0, COAL, 1, 0.93);
    B.add(SHAPE.disc, x, y + r * 0.5, r * 0.34, r * 0.13 + b.hurt * r * 0.12, 0, ink, 1);
    this.eyes(x, y - r * 0.05, r, focus, X, Y, S, ink, 0.26, true);
    // Shield: solid plates everywhere except the gap, which glows and points outward.
    const plates = 40;
    const plate = [];
    for (let i = 0; i < plates; i++) {
      const a = b.angle + ((i + 0.5) / plates) * TAU;
      const off = Math.min(((i + 0.5) / plates) * TAU, TAU - ((i + 0.5) / plates) * TAU);
      if (off <= b.gap / 2) continue;
      const px = x + Math.cos(a) * r * 1.4;
      const py = y + Math.sin(a) * r * 1.4;
      B.add(SHAPE.disc, px, py, r * 0.19, r * 0.19, 0, ink, 1);
      plate.push(px, py);
    }
    for (let i = 0; i < plate.length; i += 2) B.add(SHAPE.disc, plate[i], plate[i + 1], r * 0.125, r * 0.125, 0, STEEL, 1);
    for (let i = 0; i < 3; i++) {
      const d = r * (1.5 + ((this.time * 0.9 + i / 3) % 1) * 0.7);
      const s = r * 0.16;
      B.add(SHAPE.disc, x + Math.cos(b.angle) * d, y + Math.sin(b.angle) * d, s * 1.4, s * 1.4, 0, ink, 1);
      B.add(SHAPE.disc, x + Math.cos(b.angle) * d, y + Math.sin(b.angle) * d, s, s, 0, candy[2], 1);
    }
    const w = r * 1.05;
    const k = b.hp / b.maxHp;
    const by = Math.max(14 * S + this.view.y, y - r * 1.8);
    B.add(SHAPE.line, x, by, w * 1.12, 13 * S, 0, ink, 1);
    for (let i = 0; i < 24; i++) {
      if (i / 24 < k) B.add(SHAPE.disc, x - w + (i + 0.5) * (w / 12), by, 4 * S, 4 * S, 0, GOLD, 1);
    }
  }

  drawArc(a, X, Y, S) {
    const n = 5;
    let px = a.x;
    let py = a.y;
    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i <= n; i++) {
      const j = i === n ? 0 : rand(-13, 13);
      const qx = a.x + (dx * i) / n - (dy / len) * j;
      const qy = a.y + (dy * i) / n + (dx / len) * j;
      const l = Math.hypot(qx - px, qy - py) / 2;
      this.batch.add(SHAPE.line, X((px + qx) / 2), Y((py + qy) / 2), (l + 3) * S, 7 * S, Math.atan2(qy - py, qx - px), GOLD, Math.min(1, a.life * 8));
      px = qx;
      py = qy;
    }
  }
}
