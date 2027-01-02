// Model: the whole game rule set, with no DOM, audio or rendering. Views read the
// public arrays and drain `events` once per frame.
import { createRng } from './rng.js';
import {
  AMMO, BLAST, COMBO_TIME, FEVER, FUSE_LEVEL, FUSIONS, LAB, ORB_R, PERKS, RARITIES, SINGLE_LEVEL,
  BOSSES, SPAWN, SURPRISE, TWIST, TWISTS, WATER_REACH, WORLD_AREA, stageSpec,
} from './config.js';

const TAU = Math.PI * 2;
const ZAP_RANGE = 170;
const ZAP_DELAY = 0.07;
const SHARD_SPEED = 330;
const SHARD_LIFE = 0.5;
const ARMOR_COOLDOWN = 0.3;
const GIANT_COOLDOWN = 0.16;
const BOSS_COOLDOWN = 0.12;

const next = (from) => ({ link: from.link + 1, shot: from.shot });

export function worldSize(aspect, area = WORLD_AREA) {
  const a = Math.min(2.4, Math.max(0.38, aspect));
  const w = Math.sqrt(area * a);
  return { w, h: area / w };
}

export class Sim {
  constructor({ aspect = 0.5, seed = 1, lab = {}, area = WORLD_AREA } = {}) {
    this.rng = createRng(seed);
    this.area = area;
    this.setAspect(aspect);
    this.lab = { radius: 0, heart: 0, head: 0, dust: 0, ...lab };
    this.perks = Object.fromEntries(Object.keys(PERKS).map((k) => [k, 0]));
    this.fusions = new Set();
    this.hearts = LAB.heart.value(this.lab.heart);
    this.score = 0;
    this.goldPops = 0;
    this.totalPops = 0;
    this.bestShot = 0; // most orbs taken by one bomb, fevers aside
    this.stage = 0;
    this.lastTwists = [];
    this.events = [];
    this.phase = 'idle';
    this.feverGap = 0;
    this.charge = 0; // fever gauge; carried from stage to stage
    this.clearStage();
    for (let i = 0; i < LAB.head.value(this.lab.head); i++) {
      this.applyPerk(this.offer()[0].id, 1);
    }
  }

  setAspect(aspect) {
    const { w, h } = worldSize(aspect, this.area);
    this.w = w;
    this.h = h;
  }

  clearStage() {
    this.orbs = [];
    this.fever = 0;
    this.mult = 1;
    this.blasts = [];
    this.shards = [];
    this.zaps = [];
    this.boss = null;
    this.popped = 0;
    this.chain = 0;
    this.comboT = 0;
    this.time = 0;
    this.started = false; // the clock waits for the first bomb
    this.reload = 0;
    this.spawnT = 0;
    this.surprise = null;
    this.finaleT = 0;
    this.finaleGap = 0;
  }

  value(perk) {
    return PERKS[perk].value(this.perks[perk]);
  }

  // `again`: the same stage after a lost heart, so it keeps its twist and its goal.
  startStage(n, again = false) {
    this.clearStage();
    this.stage = n;
    const spec = this.twist(stageSpec(n), again);
    this.spec = spec;
    this.time = spec.time;
    this.taps = this.hold;
    if (spec.boss) {
      const { size, speed } = BOSSES[spec.boss];
      this.boss = {
        kind: spec.boss, x: this.w / 2, y: this.h / 2, r: Math.min(58, 40 + n) * size, hp: spec.bossHp,
        maxHp: spec.bossHp, vx: 26 * speed, vy: 19 * speed, hurt: 0, cool: 0,
        gap: spec.shieldGap, angle: this.rng() * TAU, spin: 0.55 + Math.min(0.5, n * 0.015), rage: 0, beat: 0,
      };
    }
    for (let i = 0; i < this.crowd; i++) this.orbs.push(this.makeOrb(spec));
    for (let i = 0; i < spec.waters; i++) this.orbs.push(this.makeOrb(spec, 'water'));
    for (let i = 0; i < spec.crowns; i++) this.orbs.push(this.makeOrb(spec, 'crown'));
    // They pop up all over the field in random order rather than all at once.
    for (const o of this.orbs) o.birth = this.rng() * SPAWN.intro;
    if (n >= SURPRISE.from && this.rng() < SURPRISE.chance) {
      this.surprise = { kind: SURPRISE.kinds[Math.floor(this.rng() * SURPRISE.kinds.length)], at: spec.time * (0.3 + this.rng() * 0.5) };
    }
    this.phase = 'play';
  }

  // Rolls what is different about this stage; never the same thing twice in a row.
  twist(spec, again) {
    let ids = again ? this.lastTwists : [];
    if (!again && !spec.boss && spec.n >= TWIST.from && this.rng() < TWIST.chance) {
      const draw = (pool) => pool[Math.floor(this.rng() * pool.length)];
      const first = draw(Object.keys(TWISTS).filter((k) => k !== this.lastTwists[0]));
      ids = [first];
      if (spec.n >= TWIST.pairFrom && this.rng() < TWIST.pairChance) {
        ids.push(draw(Object.keys(TWISTS).filter((k) => k !== first && !TWIST.never.some((p) => p.includes(k) && p.includes(first)))));
      }
    }
    this.lastTwists = ids;
    const all = { count: 1, speed: 1, size: 1, bomb: 0, target: 1 };
    for (const id of ids) {
      const { bomb = 0, ...times } = TWISTS[id];
      all.bomb += bomb;
      for (const k of Object.keys(times)) all[k] *= times[k];
    }
    return {
      ...spec, twists: ids, size: all.size, bomb: all.bomb,
      count: Math.round(spec.count * all.count), speed: spec.speed * all.speed, target: Math.round(spec.target * all.target),
    };
  }

  // Extra orbs from the crowd card do not raise the target.
  get crowd() {
    return Math.round(this.spec.count * this.value('crowd') * (this.fever > 0 ? FEVER.crowd : 1));
  }

  makeOrb(spec, forced) {
    const { rng } = this;
    const roll = rng();
    const special = Math.min(0.03, spec.n * 0.005);
    let kind = forced ?? 'normal';
    if (!forced) {
      let edge = 0;
      for (const [id, share] of [['gold', this.value('gold')], ['bomb', this.value('bomb') + spec.bomb], ['bolt', special], ['shard', special], ['split', spec.split]]) {
        edge += share;
        if (roll < edge) { kind = id; break; }
      }
    }
    const armored = kind === 'normal' && rng() < spec.armored;
    const angle = rng() * TAU;
    // Some dawdle, a few dash: evenly paced orbs look mechanical.
    const speed = spec.speed * (0.35 + rng() ** 2 * 2.1);
    return {
      x: ORB_R + rng() * (this.w - ORB_R * 2),
      y: ORB_R + rng() * (this.h - ORB_R * 2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: ORB_R * (0.88 + rng() * 0.24) * spec.size,
      kind,
      hp: armored ? spec.armorHp : 1,
      armored,
      color: Math.floor(rng() * 5),
      cool: 0,
      dead: false,
      birth: 0,
      turn: 0,
    };
  }

  get remaining() {
    if (this.spec?.boss) return this.boss ? this.boss.hp : 0;
    return Math.max(0, this.spec.target - this.popped);
  }

  get goalMet() {
    return this.spec.boss ? !this.boss : this.popped >= this.spec.target;
  }

  get hold() { return AMMO.hold + this.value('tap'); }

  get reloadTime() { return AMMO.reload * (this.fusions.has('relay') ? FUSIONS.relay.reload : 1); }

  get big() { return Math.min(AMMO.bigMax, Math.round(AMMO.big + this.stage * AMMO.bigPerStage)); }

  get chargeNeed() { return Math.min(FEVER.max, FEVER.need + this.stage * FEVER.perStage); }

  addCharge(n) {
    if (this.phase !== 'play' || this.fever > 0) return;
    this.charge += n;
    if (this.charge < this.chargeNeed) return;
    this.charge = 0;
    this.fever = FEVER.time;
    this.feverShot = { kills: 0, x: this.w / 2, y: this.h * 0.45, fever: true };
    this.taps = this.hold;
    this.events.push({ type: 'fever' });
  }

  blastRadius() {
    return BLAST.radius * this.spec.squeeze * this.value('radius') * LAB.radius.value(this.lab.radius);
  }

  tap(x, y) {
    if (this.phase !== 'play' || this.time <= 0) return false;
    if (this.fever > 0) {
      if (this.feverGap > 0) return false;
      this.feverGap = FEVER.gap;
    } else {
      if (this.taps <= 0) return false;
      this.taps -= 1;
    }
    this.started = true;
    const cx = Math.min(this.w, Math.max(0, x));
    const cy = Math.min(this.h, Math.max(0, y));
    // Everything thrown in one fever counts as a single shot.
    const from = { link: 0, shot: this.fever > 0 ? this.feverShot : { kills: 0, x: cx, y: cy, fever: false } };
    this.addBlast(cx, cy, 1.25, 0, true, from);
    if (this.fusions.has('hole')) this.blasts.at(-1).hole = true;
    this.events.push({ type: 'tap', x: cx, y: cy });
    if (this.fusions.has('meteor')) this.shatter({ x: cx, y: cy, color: 0 }, FUSIONS.meteor.shards, next(from));
    return true;
  }

  // `from.link` counts the pops between this blast and the bomb that began it; `from.shot`
  // is shared by everything that bomb set off.
  addBlast(x, y, scale, color, echo, from) {
    this.blasts.push({
      x, y, color, t: 0, r: 0, from,
      R: this.blastRadius() * scale * (this.fever > 0 ? FEVER.scale : BLAST.fade ** from.link),
      hold: BLAST.hold * this.value('linger'),
      echo: echo && this.rng() < this.value('echo') * (this.fever > 0 ? 1 : BLAST.fade ** from.link),
      touched: false,
      hole: false,
      spin: this.rng() * TAU,
    });
  }

  step(dt) {
    if (this.phase === 'idle' || this.phase === 'clear') return;
    if (this.phase === 'fail') { this.moveOrbs(dt); return; } // what got away wanders on
    if (this.phase === 'play') this.stepClock(dt);
    this.moveOrbs(dt);
    this.stepBlasts(dt);
    this.stepShards(dt);
    this.stepZaps(dt);
    if (this.orbs.some((o) => o.dead)) this.orbs = this.orbs.filter((o) => !o.dead);
    if (this.phase === 'play') this.settle();
    else this.stepFinale(dt);
  }

  stepClock(dt) {
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) {
      this.chain = 0;
      this.events.push({ type: 'comboOff' });
    }
    if (this.fever > 0) {
      this.feverGap = Math.max(0, this.feverGap - dt);
      this.fever = Math.max(0, this.fever - dt);
      if (this.fever === 0) this.events.push({ type: 'feverEnd', shot: this.feverShot });
    } else if (this.started && this.time > 0) {
      this.time = Math.max(0, this.time - dt);
      this.charge *= Math.exp(-FEVER.leak * dt);
      if (this.time === 0) this.events.push({ type: 'timeUp' });
    }
    if (this.taps < this.hold) {
      this.reload += dt;
      if (this.reload >= this.reloadTime) {
        this.reload = 0;
        this.taps += 1;
        this.events.push({ type: 'bomb', taps: this.taps });
      }
    } else this.reload = 0;
    if (this.time <= 0) return;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.orbs.length < this.crowd + this.spec.waters) {
      this.spawnT = (this.rng() * 2) / (SPAWN.refill * (this.fever > 0 ? 3 : 1));
      this.spawn();
    }
    if (this.surprise && this.started && this.time <= this.surprise.at) {
      const { kind } = this.surprise;
      this.surprise = null;
      this.startSurprise(kind);
    }
  }

  spawn(kind, delay = 0) {
    const thirsty = this.fever <= 0 && this.orbs.reduce((n, o) => n + (o.kind === 'water'), 0) < this.spec.waters;
    const o = this.makeOrb(this.spec, kind ?? (thirsty && this.rng() < 0.3 ? 'water' : undefined));
    o.birth = SPAWN.rest + delay;
    this.orbs.push(o);
    return o;
  }

  startSurprise(kind) {
    this.events.push({ type: 'surprise', kind });
    if (kind === 'rain') for (let i = 0; i < SURPRISE.gold; i++) this.spawn('gold', this.rng() * 0.8);
    if (kind === 'flood') for (let i = 0; i < SURPRISE.flood; i++) this.spawn('normal', this.rng() * 0.8);
    if (kind === 'giant') {
      const o = this.spawn('giant');
      Object.assign(o, { r: SURPRISE.giantR, hp: SURPRISE.giantHp, maxHp: SURPRISE.giantHp, armored: false, vx: o.vx * 0.6, vy: o.vy * 0.6 });
      this.bounce(o, o.r);
    }
  }

  moveOrbs(dt) {
    const pull = this.value('gravity');
    const holes = this.blasts.some((b) => b.hole);
    for (const o of this.orbs) {
      if (o.birth > 0) { o.birth -= dt; continue; }
      if (o.cool > 0) o.cool -= dt;
      // Headings drift at random, so nobody runs in straight lines.
      o.turn += ((this.rng() - 0.5) * 22 - o.turn * 1.6) * dt;
      const c = Math.cos(o.turn * dt);
      const s = Math.sin(o.turn * dt);
      [o.vx, o.vy] = [o.vx * c - o.vy * s, o.vx * s + o.vy * c];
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
      if (this.boss.kind === 'iris') this.stepIris(dt);
      if (this.boss.dash > 0) this.stepDash(dt);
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
        if (o.dead || o.birth > 0) continue;
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const reach = b.r + o.r * 0.8;
        if (dx * dx + dy * dy < reach * reach) this.hit(o, next(b.from));
      }
      const boss = this.boss;
      if (boss && !b.touched && Math.hypot(boss.x - b.x, boss.y - b.y) < b.r + boss.r) {
        b.touched = true;
        this.hitBoss(b.x, b.y);
      }
    }
    this.blasts = this.blasts.filter((b) => {
      if (b.t < BLAST.grow + b.hold + BLAST.shrink) return true;
      if (b.echo && this.phase === 'play') {
        this.events.push({ type: 'echo', x: b.x, y: b.y });
        this.addBlast(b.x, b.y, 0.9, b.color, false, b.from);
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
        if (!o.dead && o.birth <= 0 && o.cool <= 0 && Math.hypot(o.x - s.x, o.y - s.y) < o.r + 5) {
          this.hit(o, s.from);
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
      else if (!z.orb.dead) this.hit(z.orb, z.from, true);
    }
  }

  hit(o, from, force = false) {
    if (o.cool > 0 && !force) return;
    o.hp -= 1;
    if (o.hp > 0) {
      o.cool = o.kind === 'giant' ? GIANT_COOLDOWN : ARMOR_COOLDOWN;
      this.events.push({ type: 'crack', x: o.x, y: o.y, giant: o.kind === 'giant' });
      return;
    }
    this.pop(o, from);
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

  pop(o, from) {
    if (o.kind === 'water' && this.phase === 'play' && this.fever <= 0) { this.splash(o); return; }
    o.dead = true;
    if (o.kind === 'water') return;
    this.popped += 1;
    this.totalPops += 1;
    this.chain += 1;
    this.comboT = COMBO_TIME;
    if (o.kind === 'gold') this.goldPops += 1;
    const jackpot = this.fusions.has('jackpot');
    const shot = this.phase === 'finale' ? null : from.shot;
    if (shot) shot.kills += 1;
    const gain = this.addScore(o.kind === 'gold' ? 5 * (jackpot ? FUSIONS.jackpot.score : 1) : 1);
    this.events.push({
      type: 'pop', orb: o, x: o.x, y: o.y, kind: o.kind, color: o.color, chain: this.chain, gain, shot,
      finale: !shot,
    });
    if (!this.spec.boss && this.popped === this.spec.target) this.events.push({ type: 'goal' });
    if (!shot) return;
    if (!shot.fever) {
      this.bestShot = Math.max(this.bestShot, shot.kills);
      if (shot.kills % this.big === 0) {
        this.taps = Math.min(this.hold, this.taps + 1);
        this.events.push({ type: 'big', shot });
      }
    }
    this.addCharge(Math.min(FEVER.steep, shot.kills) * (o.kind === 'gold' && jackpot ? FUSIONS.jackpot.charge : 1));
    if (o.kind === 'crown') {
      this.mult *= 2;
      this.taps = this.hold;
      this.events.push({ type: 'crown', x: o.x, y: o.y, mult: this.mult });
    }
    if (o.kind === 'split') this.breed(o);
    if (this.fusions.has('storm') && this.chain % FUSIONS.storm.every === 0) this.strike(o, FUSIONS.storm.strikes, next(from));
    if (o.kind === 'giant') {
      this.addBlast(o.x, o.y, 4, o.color, false, { link: 0, shot });
      this.shatter(o, 16, next(from));
    } else this.addBlast(o.x, o.y, o.kind === 'bomb' ? 2 : 1, o.color, true, from);
    // Card sparks fade along the chain like the blasts do, or they would feed themselves forever.
    const fade = this.fever > 0 ? 1 : BLAST.fade ** from.link;
    if (o.kind === 'bolt') this.zapFrom(o, 4, next(from));
    else if (this.rng() < this.value('bolt') * fade) this.zapFrom(o, 2, next(from));
    if (o.kind === 'shard') this.shatter(o, 6, next(from));
    else if (this.rng() < this.value('shard') * fade) this.shatter(o, 3, next(from));
  }

  breed(o) {
    const base = this.rng() * TAU;
    for (let i = 0; i < 3; i++) {
      const a = base + (i / 3) * TAU;
      this.orbs.push({
        ...o, x: o.x + Math.cos(a) * 8, y: o.y + Math.sin(a) * 8, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130,
        r: ORB_R * 0.75, kind: 'normal', hp: 1, dead: false, cool: 0.3, birth: 0, turn: 0, color: (o.color + i) % 5,
      });
    }
  }

  strike(o, count, from) {
    const live = this.orbs.filter((x) => !x.dead && x.birth <= 0 && x.kind !== 'water' && !this.zaps.some((z) => z.orb === x));
    for (let i = 0; i < count && live.length; i++) {
      const [orb] = live.splice(Math.floor(this.rng() * live.length), 1);
      this.zaps.push({ orb, from, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: orb.x, ty: orb.y });
    }
  }

  addScore(mult) {
    const gain = Math.round(this.mult * this.spec.baseScore * mult * (1 + this.chain * this.value('combo')));
    this.score += gain;
    return gain;
  }

  zapFrom(o, count, from) {
    const near = [];
    for (const other of this.orbs) {
      if (other.dead || other.birth > 0 || other.kind === 'water' || this.zaps.some((z) => z.orb === other)) continue;
      const d = Math.hypot(other.x - o.x, other.y - o.y);
      if (d < ZAP_RANGE) near.push({ d, orb: other });
    }
    near.sort((a, b) => a.d - b.d);
    // Lightning prefers orbs outside the new blast: those are the ones it would miss.
    const reach = this.blastRadius();
    const far = near.filter((n) => n.d > reach);
    const picks = (far.length >= count ? far : near).slice(0, count);
    for (const { orb } of picks) {
      this.zaps.push({ orb, from, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: orb.x, ty: orb.y });
    }
    const boss = this.boss;
    if (boss && Math.hypot(boss.x - o.x, boss.y - o.y) < ZAP_RANGE + boss.r) {
      this.zaps.push({ boss: true, x: o.x, y: o.y, t: ZAP_DELAY });
      this.events.push({ type: 'zap', x: o.x, y: o.y, tx: boss.x, ty: boss.y });
    }
  }

  shatter(o, count, from) {
    const base = this.rng() * TAU;
    for (let i = 0; i < count; i++) {
      const a = base + (i / count) * TAU;
      this.shards.push({
        x: o.x, y: o.y, vx: Math.cos(a) * SHARD_SPEED, vy: Math.sin(a) * SHARD_SPEED,
        life: SHARD_LIFE, color: o.color, from,
      });
    }
  }

  // The run is over: everything still on the field goes off at once, for show. The player may
  // have quit mid-blast, and nothing would burn out after this, so the field is cleared.
  leave() {
    for (const o of this.orbs) if (o.birth <= 0) this.events.push({ type: 'pop', orb: o, x: o.x, y: o.y, kind: o.kind === 'water' ? 'normal' : o.kind, color: o.color, chain: 0, gain: 0, shot: null, finale: true });
    this.clearStage();
    this.phase = 'fail';
  }

  // The iris boss opens its shield all the way and shuts it again; anger makes it quicker.
  stepIris(dt) {
    const { boss } = this;
    const { open, shut, slide } = BOSSES.iris;
    const pace = 1 + boss.rage * 0.22;
    boss.beat = (boss.beat + dt * pace) % (open + shut);
    const t = boss.beat;
    const k = t < open ? Math.min(1, t / slide, (open - t) / slide) : 0;
    boss.gap = TAU * k;
  }

  // The runner is never where it was hit.
  stepDash(dt) {
    const { boss } = this;
    const step = Math.min(dt, boss.dash) / boss.dash;
    boss.x += (boss.tx - boss.x) * step;
    boss.y += (boss.ty - boss.y) * step;
    boss.dash -= dt;
  }

  flee() {
    const { boss } = this;
    let far = -1;
    for (let i = 0; i < 6; i++) {
      const x = boss.r + this.rng() * (this.w - boss.r * 2);
      const y = boss.r + this.rng() * (this.h - boss.r * 2);
      const d = Math.hypot(x - boss.x, y - boss.y);
      if (d > far) { far = d; boss.tx = x; boss.ty = y; }
    }
    boss.dash = BOSSES.runner.dash;
    this.events.push({ type: 'flee', x: boss.x, y: boss.y, tx: boss.tx, ty: boss.ty });
  }

  // The shield covers the boss except for one gap.
  shielded(x, y) {
    const { boss } = this;
    if (boss.kind === 'runner') return false;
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
    this.comboT = COMBO_TIME;
    const gain = this.addScore(2);
    this.addCharge(FEVER.boss);
    this.events.push({ type: 'bossHit', x, y, hp: boss.hp, gain, chain: this.chain });
    if (boss.hp > 0) {
      if (boss.rage < 2 && boss.hp <= (boss.maxHp * (2 - boss.rage)) / 3) this.enrage();
      boss.taken = (boss.taken ?? 0) + 1;
      if (boss.kind === 'runner' && boss.taken % BOSSES.runner.hits === 0) this.flee();
      return;
    }
    this.boss = null;
    const reward = this.addScore(40);
    const healed = this.hearts < LAB.heart.value(this.lab.heart);
    if (healed) this.hearts += 1;
    this.events.push({ type: 'bossDead', x: boss.x, y: boss.y, gain: reward, healed });
    this.events.push({ type: 'goal' });
    this.addBlast(boss.x, boss.y, 3.4, 1, false, { link: 0, shot: { kills: 0, x: boss.x, y: boss.y, fever: false } });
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
    // A fever that is still burning is played out before the finale.
    if (this.goalMet && this.fever <= 0) {
      this.phase = 'finale';
      this.finaleT = 0.25;
      this.finaleGap = 0.09;
      for (const o of this.orbs) o.birth = 0;
      this.events.push({ type: 'finale', left: this.orbs.length });
    } else if (this.time <= 0 && this.fever <= 0 && !this.blasts.length && !this.shards.length && !this.zaps.length) {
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
      const bonus = this.time >= 1 ? this.addScore(3 * Math.floor(this.time)) : 0;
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
