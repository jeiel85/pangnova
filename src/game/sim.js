// Model: the whole game rule set, with no DOM, audio or rendering. Views read the
// public arrays and drain `events` once per frame.
import { createRng } from './rng.js';
import {
  BLAST, LAB, ORB_R, PERKS, RARITIES, SINGLE_LEVEL, WORLD_AREA, stageSpec,
} from './config.js';

const TAU = Math.PI * 2;
const ZAP_RANGE = 170;
const ZAP_DELAY = 0.07;
const SHARD_SPEED = 330;
const SHARD_LIFE = 0.5;
const ARMOR_COOLDOWN = 0.3;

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
        x: this.w / 2, y: this.h / 2, r: Math.min(62, 40 + n), hp: spec.bossHp,
        maxHp: spec.bossHp, vx: 26, vy: 19, hurt: 0,
      };
    }
    for (let i = 0; i < count; i++) this.orbs.push(this.makeOrb(spec));
    this.phase = 'aim';
  }

  makeOrb(spec) {
    const { rng } = this;
    const roll = rng();
    const gold = this.value('gold');
    const bomb = this.value('bomb');
    const special = Math.min(0.06, spec.n * 0.008);
    let kind = 'normal';
    if (roll < gold) kind = 'gold';
    else if (roll < gold + bomb) kind = 'bomb';
    else if (roll < gold + bomb + special) kind = 'bolt';
    else if (roll < gold + bomb + special * 2) kind = 'shard';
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
    };
  }

  get remaining() {
    if (this.spec?.boss) return this.boss ? this.boss.hp : 0;
    return Math.max(0, this.spec.target - this.popped);
  }

  get goalMet() {
    return this.spec.boss ? !this.boss : this.popped >= this.spec.target;
  }

  blastRadius() {
    return BLAST.radius * this.spec.squeeze * this.value('radius') * LAB.radius.value(this.lab.radius);
  }

  tap(x, y) {
    if (this.taps <= 0 || (this.phase !== 'aim' && this.phase !== 'chain')) return false;
    this.taps -= 1;
    this.phase = 'chain';
    const cx = Math.min(this.w, Math.max(0, x));
    const cy = Math.min(this.h, Math.max(0, y));
    this.addBlast(cx, cy, 1.25, 0, true);
    this.events.push({ type: 'tap', x: cx, y: cy });
    return true;
  }

  addBlast(x, y, scale, color, echo) {
    this.blasts.push({
      x, y, color, t: 0, r: 0, R: this.blastRadius() * scale,
      hold: BLAST.hold * this.value('linger'),
      echo: echo && this.rng() < this.value('echo'),
      hitBoss: false,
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
    for (const o of this.orbs) {
      if (o.cool > 0) o.cool -= dt;
      let gx = 0;
      let gy = 0;
      if (pull > 0) {
        for (const b of this.blasts) {
          const dx = b.x - o.x;
          const dy = b.y - o.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < b.R * 2.4) {
            gx += dx / d;
            gy += dy / d;
          }
        }
        const g = Math.hypot(gx, gy);
        if (g > 1) { gx /= g; gy /= g; }
      }
      o.x += (o.vx + gx * pull) * dt;
      o.y += (o.vy + gy * pull) * dt;
      this.bounce(o, o.r);
    }
    if (this.boss) {
      this.boss.x += this.boss.vx * dt;
      this.boss.y += this.boss.vy * dt;
      this.boss.hurt = Math.max(0, this.boss.hurt - dt * 4);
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
      if (boss && !b.hitBoss && Math.hypot(boss.x - b.x, boss.y - b.y) < b.r + boss.r) {
        b.hitBoss = true;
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
      if (z.boss) this.hitBoss(this.boss?.x, this.boss?.y);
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

  pop(o) {
    o.dead = true;
    this.popped += 1;
    this.totalPops += 1;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    if (o.kind === 'gold') this.goldPops += 1;
    const gain = this.addScore(o.kind === 'gold' ? 5 : 1);
    this.events.push({
      type: 'pop', x: o.x, y: o.y, kind: o.kind, color: o.color, chain: this.chain, gain,
      finale: this.phase === 'finale',
    });
    if (!this.spec.boss && this.popped === this.spec.target) this.events.push({ type: 'goal' });
    if (this.phase === 'finale') return;
    this.addBlast(o.x, o.y, o.kind === 'bomb' ? 2 : 1, o.color, true);
    if (o.kind === 'bolt' || this.rng() < this.value('bolt')) this.zapFrom(o, o.kind === 'bolt' ? 4 : 2);
    if (o.kind === 'shard' || this.rng() < this.value('shard')) this.shatter(o, o.kind === 'shard' ? 6 : 3);
  }

  addScore(mult) {
    const gain = Math.round(this.spec.baseScore * mult * (1 + this.chain * this.value('combo')));
    this.score += gain;
    return gain;
  }

  zapFrom(o, count) {
    const near = [];
    for (const other of this.orbs) {
      if (other.dead || this.zaps.some((z) => z.orb === other)) continue;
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
      this.zaps.push({ boss: true, t: ZAP_DELAY });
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

  hitBoss(x, y) {
    const boss = this.boss;
    if (!boss) return;
    boss.hp -= 1;
    boss.hurt = 1;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    const gain = this.addScore(2);
    this.events.push({ type: 'bossHit', x, y, hp: boss.hp, gain, chain: this.chain });
    if (boss.hp > 0) return;
    this.boss = null;
    const reward = this.addScore(40);
    this.events.push({ type: 'bossDead', x: boss.x, y: boss.y, gain: reward });
    this.events.push({ type: 'goal' });
    this.addBlast(boss.x, boss.y, 3.4, 1, false);
  }

  settle() {
    if (this.blasts.length || this.shards.length || this.zaps.length) return;
    if (this.goalMet) {
      this.phase = 'finale';
      this.finaleT = 0.25;
      this.finaleGap = 0.09;
      this.events.push({ type: 'finale', left: this.orbs.length });
    } else if (this.taps > 0) {
      this.phase = 'aim';
      this.events.push({ type: 'reload' });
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
    if (id === 'heart') this.hearts += levels;
    this.perks[id] = Math.min(PERKS[id].max, this.perks[id] + levels);
  }

  dustEarned() {
    const cleared = this.phase === 'clear' ? this.stage : Math.max(0, this.stage - 1);
    const base = cleared * 5 + Math.floor(cleared * cleared * 0.35) + this.goldPops;
    return Math.round(base * LAB.dust.value(this.lab.dust));
  }
}
