// Model: the whole game rule set, with no DOM, audio or rendering. Views read the
// public arrays and drain `events` once per frame.
import { createRng } from './rng.js';
import {
  BLAST, CHARGE, CLUTCH, FUSE_LEVEL, FUSIONS, LAB, ORB_R, PERKS, RARITIES, SINGLE_LEVEL,
  WATER_REACH, WORLD_AREA, stageSpec,
} from './config.js';
import { arrange, stepGroups } from './formation.js';

const TAU = Math.PI * 2;
const ZAP_RANGE = 170;
const ZAP_DELAY = 0.07;
const SHARD_SPEED = 330;
const SHARD_LIFE = 0.5;
const ARMOR_COOLDOWN = 0.3;
const BOSS_COOLDOWN = 0.12;

export function worldSize(aspect) {
  const a = Math.min(2.4, Math.max(0.38, aspect));
  const w = Math.sqrt(WORLD_AREA * a);
  return { w, h: WORLD_AREA / w };
}

export class Sim {
  constructor({ aspect = 0.5, seed = 1, lab = {} } = {}) {
    this.rng = createRng(seed);
    this.setAspect(aspect);
    this.lab = { radius: 0, heart: 0, head: 0, dust: 0, ...lab };
    this.perks = Object.fromEntries(Object.keys(PERKS).map((k) => [k, 0]));
    this.fusions = new Set();
    this.hearts = LAB.heart.value(this.lab.heart);
    this.score = 0;
    this.goldPops = 0;
    this.totalPops = 0;
    this.bestChain = 0;
    this.stage = 0;
    this.events = [];
    this.phase = 'idle';
    this.clearStage();
    for (let i = 0; i < LAB.head.value(this.lab.head); i++) {
      this.applyPerk(this.offer()[0].id, 1);
    }
  }

  setAspect(aspect) {
    const { w, h } = worldSize(aspect);
    this.w = w;
    this.h = h;
  }

  clearStage() {
    this.orbs = [];
    this.groups = [];
    this.charge = 0;
    this.earned = 0; // bombs charged in this stage
    this.mult = 1;
    this.blasts = [];
    this.shards = [];
    this.zaps = [];
    this.boss = null;
    this.popped = 0;
    this.chain = 0;
    this.finaleT = 0;
    this.finaleGap = 0;
  }

  value(perk) {
    return PERKS[perk].value(this.perks[perk]);
  }

  startStage(n) {
    this.clearStage();
    this.stage = n;
    const spec = stageSpec(n);
    this.spec = spec;
    this.taps = this.value('tap');
    // Extra orbs from the crowd card do not raise the target.
    const count = Math.round(spec.count * this.value('crowd'));
    if (spec.boss) {
      this.boss = {
        x: this.w / 2, y: this.h / 2, r: Math.min(58, 40 + n), hp: spec.bossHp,
        maxHp: spec.bossHp, vx: 26, vy: 19, hurt: 0, cool: 0,
        gap: spec.shieldGap, angle: this.rng() * TAU, spin: 0.55 + Math.min(0.5, n * 0.015), rage: 0,
      };
    }
    for (let i = 0; i < count; i++) this.orbs.push(this.makeOrb(spec));
    for (let i = 0; i < spec.waters; i++) this.orbs.push(this.makeOrb(spec, 'water'));
    this.groups = arrange(spec.layout, this.orbs, this);
    // Crowns roam freely across every formation.
    for (let i = 0; i < spec.crowns; i++) {
      const crown = this.makeOrb(spec, 'crown');
      crown.vx *= 1.8;
      crown.vy *= 1.8;
      this.orbs.push(crown);
    }
    this.phase = 'aim';
  }

  makeOrb(spec, forced) {
    const { rng } = this;
    const roll = rng();
    const special = Math.min(0.03, spec.n * 0.005);
    let kind = forced ?? 'normal';
    if (!forced) {
      let edge = 0;
      for (const [id, share] of [['gold', this.value('gold')], ['bomb', this.value('bomb')], ['bolt', special], ['shard', special], ['split', spec.split]]) {
        edge += share;
        if (roll < edge) { kind = id; break; }
      }
    }
    const armored = kind === 'normal' && rng() < spec.armored;
    const angle = rng() * TAU;
    const speed = spec.speed * (0.6 + rng() * 0.8);
    return {
      x: ORB_R + rng() * (this.w - ORB_R * 2),
      y: ORB_R + rng() * (this.h - ORB_R * 2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: ORB_R * (0.88 + rng() * 0.24),
      kind,
      hp: armored ? spec.armorHp : 1,
      armored,
      color: Math.floor(rng() * 5),
      cool: 0,
      dead: false,
      group: null,
    };
  }

  get remaining() {
    if (this.spec?.boss) return this.boss ? this.boss.hp : 0;
    return Math.max(0, this.spec.target - this.popped);
  }

  get goalMet() {
    return this.spec.boss ? !this.boss : this.popped >= this.spec.target;
  }

  get hold() { return CHARGE.hold + this.value('tap') - 1; }

  get chargeNeed() {
    return Math.max(4, Math.round(this.spec.charge * (CHARGE.dearer + this.stage * CHARGE.perStageDearer) ** this.earned * (this.fusions.has('relay') ? FUSIONS.relay.charge : 1)));
  }

  addCharge(n) {
    if (this.phase !== 'chain') return;
    this.charge += n;
    while (this.charge >= this.chargeNeed) {
      if (this.taps >= this.hold) { this.charge = this.chargeNeed - 1; return; }
      this.charge -= this.chargeNeed;
      this.earned += 1;
      this.gainBomb();
    }
  }

  gainBomb(x, y) {
    if (this.taps >= this.hold) return;
    this.taps += 1;
    this.events.push({ type: 'bomb', taps: this.taps, x, y });
  }

  // Seconds until the last thing that can still spread the chain is gone.
  get chainLeft() {
    if (this.shards.length || this.zaps.length) return 1;
    return this.blasts.reduce((m, b) => Math.max(m, BLAST.grow + b.hold - b.t), 0);
  }

  blastRadius() {
    return BLAST.radius * this.spec.squeeze * this.value('radius') * LAB.radius.value(this.lab.radius);
  }

  tap(x, y) {
    if (this.taps <= 0 || (this.phase !== 'aim' && this.phase !== 'chain')) return false;
    const clutch = this.phase === 'chain' && this.chain >= CLUTCH.chain && this.chainLeft < CLUTCH.left;
    this.taps -= 1;
    this.phase = 'chain';
    const cx = Math.min(this.w, Math.max(0, x));
    const cy = Math.min(this.h, Math.max(0, y));
    this.addBlast(cx, cy, 1.25, 0, true);
    if (this.fusions.has('hole')) this.blasts.at(-1).hole = true;
    this.events.push({ type: 'tap', x: cx, y: cy });
    if (clutch) this.events.push({ type: 'clutch', x: cx, y: cy, gain: this.addScore(8) });
    if (this.fusions.has('meteor')) this.shatter({ x: cx, y: cy, color: 0 }, FUSIONS.meteor.shards);
    return true;
  }

  addBlast(x, y, scale, color, echo) {
    this.blasts.push({
      x, y, color, t: 0, r: 0, R: this.blastRadius() * scale,
      hold: BLAST.hold * this.value('linger'),
      echo: echo && this.rng() < this.value('echo'),
      touched: false,
      hole: false,
      spin: this.rng() * TAU,
    });
  }

  step(dt) {
    if (this.phase === 'idle' || this.phase === 'clear' || this.phase === 'fail') return;
    this.moveOrbs(dt);
    if (this.phase === 'aim') return;
    this.stepBlasts(dt);
    this.stepShards(dt);
    this.stepZaps(dt);
    if (this.orbs.some((o) => o.dead)) this.orbs = this.orbs.filter((o) => !o.dead);
    if (this.phase === 'chain') this.settle();
    else this.stepFinale(dt);
  }

  moveOrbs(dt) {
    const pull = this.value('gravity');
    const holes = this.blasts.some((b) => b.hole);
    stepGroups(this.groups, dt);
    for (const o of this.orbs) {
      if (o.cool > 0) o.cool -= dt;
      let gx = 0;
      let gy = 0;
      let power = pull;
      if (pull > 0 || holes) {
        for (const b of this.blasts) {
          const dx = b.x - o.x;
          const dy = b.y - o.y;
          const d = Math.hypot(dx, dy) || 1;
          if (b.hole ? d < b.R * FUSIONS.hole.reach : pull > 0 && d < b.R * 1.9) {
            if (b.hole) power = Math.max(power, FUSIONS.hole.pull);
            gx += dx / d;
            gy += dy / d;
          }
        }
        const g = Math.hypot(gx, gy);
        if (g > 1) { gx /= g; gy /= g; }
      }
      if (o.group) {
        // Formation orbs drift back to their slot; a strong pull still drags them out.
        const slot = o.group.slot(o);
        const k = Math.min(1, dt * (gx || gy ? 1.2 : 5));
        o.x += (slot.x - o.x) * k + gx * power * dt;
        o.y += (slot.y - o.y) * k + gy * power * dt;
        continue;
      }
      o.x += (o.vx + gx * power) * dt;
      o.y += (o.vy + gy * power) * dt;
      this.bounce(o, o.r);
    }
    if (this.boss) {
      this.boss.x += this.boss.vx * dt;
      this.boss.y += this.boss.vy * dt;
      this.boss.hurt = Math.max(0, this.boss.hurt - dt * 4);
      this.boss.cool = Math.max(0, this.boss.cool - dt);
      this.boss.angle = (this.boss.angle + this.boss.spin * dt) % TAU;
      this.bounce(this.boss, this.boss.r);
    }
  }

  bounce(o, r) {
    if (o.x < r) { o.x = r; o.vx = Math.abs(o.vx); }
    if (o.x > this.w - r) { o.x = this.w - r; o.vx = -Math.abs(o.vx); }
    if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy); }
    if (o.y > this.h - r) { o.y = this.h - r; o.vy = -Math.abs(o.vy); }
  }

  stepBlasts(dt) {
    const live = this.blasts.length; // blasts added below start colliding next step
    for (let i = 0; i < live; i++) {
      const b = this.blasts[i];
      b.t += dt;
      const holdEnd = BLAST.grow + b.hold;
      if (b.t < BLAST.grow) {
        const k = 1 - b.t / BLAST.grow;
        b.r = b.R * (1 - k * k * k);
      } else if (b.t < holdEnd) b.r = b.R;
      else b.r = b.R * Math.max(0, 1 - (b.t - holdEnd) / BLAST.shrink);
      for (const o of this.orbs) {
        if (o.dead) continue;
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const reach = b.r + o.r * 0.8;
        if (dx * dx + dy * dy < reach * reach) this.hit(o);
      }
      const boss = this.boss;
      if (boss && !b.touched && Math.hypot(boss.x - b.x, boss.y - b.y) < b.r + boss.r) {
        b.touched = true;
        this.hitBoss(b.x, b.y);
      }
    }
    this.blasts = this.blasts.filter((b) => {
      if (b.t < BLAST.grow + b.hold + BLAST.shrink) return true;
      if (b.echo && this.phase === 'chain') {
        this.events.push({ type: 'echo', x: b.x, y: b.y });
        this.addBlast(b.x, b.y, 0.9, b.color, false);
      }
      return false;
    });
  }

  stepShards(dt) {
    for (const s of this.shards) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < 0 || s.x > this.w) s.vx = -s.vx;
      if (s.y < 0 || s.y > this.h) s.vy = -s.vy;
      for (const o of this.orbs) {
        if (!o.dead && o.cool <= 0 && Math.hypot(o.x - s.x, o.y - s.y) < o.r + 5) {
          this.hit(o);
          s.life = 0;
          break;
        }
      }
      if (s.life > 0 && this.boss && Math.hypot(this.boss.x - s.x, this.boss.y - s.y) < this.boss.r) {
        s.life = 0;
        this.hitBoss(s.x, s.y);
      }
    }
    this.shards = this.shards.filter((s) => s.life > 0);
  }

  stepZaps(dt) {
    const due = [];
    this.zaps = this.zaps.filter((z) => {
      z.t -= dt;
      if (z.t > 0) return true;
      due.push(z);
      return false;
    });
    for (const z of due) {
      if (z.boss) this.hitBoss(z.x, z.y);
      else if (!z.orb.dead) this.hit(z.orb, true);
    }
  }

  hit(o, force = false) {
    if (o.cool > 0 && !force) return;
    o.hp -= 1;
    if (o.hp > 0) {
      o.cool = ARMOR_COOLDOWN;
      this.events.push({ type: 'crack', x: o.x, y: o.y });
      return;
    }
    this.pop(o);
  }

  // A water orb is no progress: it puts out every blast around it.
  splash(o) {
    o.dead = true;
    let out = 0;
    for (const b of this.blasts) {
      const end = BLAST.grow + b.hold;
      if (b.t < end && Math.hypot(b.x - o.x, b.y - o.y) < WATER_REACH) {
        b.t = end;
        b.echo = false;
        out += 1;
      }
    }
    this.events.push({ type: 'splash', x: o.x, y: o.y, r: WATER_REACH, out });
  }

  pop(o) {
    if (o.kind === 'water') {
      if (this.phase === 'finale') o.dead = true;
      else this.splash(o);
      return;
    }
    o.dead = true;
    this.popped += 1;
    this.totalPops += 1;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    if (o.kind === 'gold') this.goldPops += 1;
    const jackpot = this.fusions.has('jackpot');
    const gain = this.addScore(o.kind === 'gold' ? 5 * (jackpot ? FUSIONS.jackpot.score : 1) : 1);
    this.events.push({
      type: 'pop', x: o.x, y: o.y, kind: o.kind, color: o.color, chain: this.chain, gain,
      finale: this.phase === 'finale',
    });
    if (!this.spec.boss && this.popped === this.spec.target) this.events.push({ type: 'goal' });
    if (this.phase === 'finale') return;
    this.addCharge(o.kind === 'gold' && jackpot ? FUSIONS.jackpot.charge : 1);
    if (o.kind === 'crown') {
      this.mult *= 2;
      this.gainBomb(o.x, o.y);
      this.events.push({ type: 'crown', x: o.x, y: o.y, mult: this.mult });
    }
    if (o.kind === 'split') this.breed(o);
    if (this.fusions.has('storm') && this.chain % FUSIONS.storm.every === 0) this.strike(o, FUSIONS.storm.strikes);
    this.addBlast(o.x, o.y, o.kind === 'bomb' ? 2 : 1, o.color, true);
    if (o.kind === 'bolt' || this.rng() < this.value('bolt')) this.zapFrom(o, o.kind === 'bolt' ? 4 : 2);
    if (o.kind === 'shard' || this.rng() < this.value('shard')) this.shatter(o, o.kind === 'shard' ? 6 : 3);
  }

  breed(o) {
    const base = this.rng() * TAU;
    for (let i = 0; i < 3; i++) {
      const a = base + (i / 3) * TAU;
      this.orbs.push({
        ...o, x: o.x + Math.cos(a) * 8, y: o.y + Math.sin(a) * 8, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130,
        r: ORB_R * 0.75, kind: 'normal', hp: 1, dead: false, cool: 0.3, group: null, color: (o.color + i) % 5,
      });
    }
  }

  strike(o, count) {
    const live = this.orbs.filter((x) => !x.dead && x.kind !== 'water' && !this.zaps.some((z) => z.orb === x));
    for (let i = 0; i < count && live.length; i++) {
      const [orb] = live.splice(Math.floor(this.rng() * live.length), 1);
      this.zaps.push({ orb, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: orb.x, ty: orb.y });
    }
  }

  addScore(mult) {
    const gain = Math.round(this.mult * this.spec.baseScore * mult * (1 + this.chain * this.value('combo')));
    this.score += gain;
    return gain;
  }

  zapFrom(o, count) {
    const near = [];
    for (const other of this.orbs) {
      if (other.dead || other.kind === 'water' || this.zaps.some((z) => z.orb === other)) continue;
      const d = Math.hypot(other.x - o.x, other.y - o.y);
      if (d < ZAP_RANGE) near.push({ d, orb: other });
    }
    near.sort((a, b) => a.d - b.d);
    // Lightning prefers orbs outside the new blast: those are the ones it would miss.
    const reach = this.blastRadius();
    const far = near.filter((n) => n.d > reach);
    const picks = (far.length >= count ? far : near).slice(0, count);
    for (const { orb } of picks) {
      this.zaps.push({ orb, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: orb.x, ty: orb.y });
    }
    const boss = this.boss;
    if (boss && Math.hypot(boss.x - o.x, boss.y - o.y) < ZAP_RANGE + boss.r) {
      this.zaps.push({ boss: true, x: o.x, y: o.y, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: boss.x, ty: boss.y });
    }
  }

  shatter(o, count) {
    const base = this.rng() * TAU;
    for (let i = 0; i < count; i++) {
      const a = base + (i / count) * TAU;
      this.shards.push({
        x: o.x, y: o.y, vx: Math.cos(a) * SHARD_SPEED, vy: Math.sin(a) * SHARD_SPEED,
        life: SHARD_LIFE, color: o.color,
      });
    }
  }

  // The shield covers the boss except for one turning gap.
  shielded(x, y) {
    const { boss } = this;
    let d = Math.atan2(y - boss.y, x - boss.x) - boss.angle;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return Math.abs(d) > boss.gap / 2;
  }

  hitBoss(x, y) {
    const boss = this.boss;
    if (!boss || boss.cool > 0) return;
    if (this.shielded(x, y)) {
      this.events.push({ type: 'block', x, y });
      return;
    }
    boss.hp -= 1;
    boss.hurt = 1;
    boss.cool = BOSS_COOLDOWN;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const gain = this.addScore(2);
    this.events.push({ type: 'bossHit', x, y, hp: boss.hp, gain, chain: this.chain });
    if (boss.hp > 0) {
      if (boss.rage < 2 && boss.hp <= (boss.maxHp * (2 - boss.rage)) / 3) this.enrage();
      return;
    }
    this.boss = null;
    const reward = this.addScore(40);
    const healed = this.hearts < LAB.heart.value(this.lab.heart);
    if (healed) this.hearts += 1;
    this.events.push({ type: 'bossDead', x: boss.x, y: boss.y, gain: reward, healed });
    this.events.push({ type: 'goal' });
    this.addBlast(boss.x, boss.y, 3.4, 1, false);
  }

  // At two thirds and one third of its health the boss turns the shield round and spits orbs.
  enrage() {
    const { boss } = this;
    boss.rage += 1;
    boss.spin *= -1.35;
    boss.angle += Math.PI;
    const count = 14 + this.stage;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const o = this.makeOrb(this.spec, i % 9 === 8 ? 'water' : undefined);
      const speed = 90 + this.rng() * 170;
      Object.assign(o, { x: boss.x + Math.cos(a) * boss.r, y: boss.y + Math.sin(a) * boss.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, cool: 0.5 });
      this.orbs.push(o);
    }
    this.events.push({ type: 'rage', x: boss.x, y: boss.y });
  }

  settle() {
    if (this.blasts.length || this.shards.length || this.zaps.length) return;
    if (this.goalMet) {
      this.phase = 'finale';
      this.finaleT = 0.25;
      this.finaleGap = 0.09;
      this.events.push({ type: 'finale', left: this.orbs.length });
    } else if (this.taps > 0) {
      // The chain died: its length and the half-filled bomb are gone with it.
      this.events.push({ type: 'reload', chain: this.chain });
      this.phase = 'aim';
      this.chain = 0;
      this.charge = 0;
    } else {
      this.phase = 'fail';
      this.hearts -= 1;
      this.events.push({ type: 'fail', missing: this.remaining, hearts: this.hearts });
    }
  }

  // Goal reached: every leftover orb bursts one after another, faster and faster.
  stepFinale(dt) {
    this.finaleT -= dt;
    while (this.finaleT <= 0 && this.orbs.length) {
      const o = this.orbs.pop();
      this.pop(o);
      this.finaleT += this.finaleGap;
      this.finaleGap = Math.max(0.012, this.finaleGap * 0.93);
    }
    if (!this.orbs.length && this.finaleT <= -0.35) {
      const perfect = this.stage > 0 && this.taps > 0;
      const bonus = perfect ? this.addScore(10 * this.taps) : 0;
      this.phase = 'clear';
      this.events.push({ type: 'clear', stage: this.stage, bonus, chain: this.chain });
    }
  }

  offer() {
    const pool = Object.keys(PERKS).filter((id) => this.perks[id] < PERKS[id].max);
    const cards = [];
    const ready = Object.keys(FUSIONS).filter((id) => !this.fusions.has(id) && FUSIONS[id].of.every((p) => this.perks[p] >= FUSE_LEVEL));
    if (ready.length) cards.push({ id: ready[Math.floor(this.rng() * ready.length)], levels: 1, rarity: 'fusion', level: 0 });
    while (cards.length < 3 && pool.length) {
      // The two cards that change the rules most stay a little rarer.
      let id = pool[Math.floor(this.rng() * pool.length)];
      if (SINGLE_LEVEL.has(id) && this.rng() < 0.5) id = pool[Math.floor(this.rng() * pool.length)];
      pool.splice(pool.indexOf(id), 1);
      let roll = this.rng() * RARITIES.reduce((s, r) => s + r.weight, 0);
      let rarity = RARITIES[0];
      for (const r of RARITIES) {
        rarity = r;
        roll -= r.weight;
        if (roll < 0) break;
      }
      const room = PERKS[id].max - this.perks[id];
      const levels = SINGLE_LEVEL.has(id) ? 1 : Math.min(room, rarity.levels);
      cards.push({
        id,
        levels,
        rarity: SINGLE_LEVEL.has(id) ? 'rare' : RARITIES.find((r) => r.levels === levels).id,
        level: this.perks[id],
      });
    }
    return cards;
  }

  applyPerk(id, levels) {
    if (FUSIONS[id]) { this.fusions.add(id); return; }
    if (id === 'heart') this.hearts += levels;
    this.perks[id] = Math.min(PERKS[id].max, this.perks[id] + levels);
  }

  dustEarned() {
    const cleared = this.phase === 'clear' ? this.stage : Math.max(0, this.stage - 1);
    const base = cleared * 5 + Math.floor(cleared * cleared * 0.35) + this.goldPops;
    return Math.round(base * LAB.dust.value(this.lab.dust));
  }
}
