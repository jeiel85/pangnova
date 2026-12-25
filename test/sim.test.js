import assert from 'node:assert/strict';
import test from 'node:test';
import { Sim, worldSize } from '../src/game/sim.js';
import { BLAST, FUSE_LEVEL, FUSIONS, LAB, LAYOUTS, PERKS, WORLD_AREA, stageSpec } from '../src/game/config.js';
import { BOTS, playRun } from '../scripts/bots.mjs';

const DT = 1 / 60;
const run = (sim, until, max = 4000) => {
  const seen = [];
  for (let i = 0; i < max && !until(sim); i++) {
    sim.step(DT);
    seen.push(...sim.events.splice(0));
  }
  assert.ok(until(sim), `simulation did not settle, phase=${sim.phase}`);
  return seen;
};
const place = (sim, orbs) => {
  const base = sim.orbs[0];
  sim.orbs = orbs.map((o) => ({ ...base, vx: 0, vy: 0, r: 12, kind: 'normal', armored: false, hp: 1, cool: 0, dead: false, group: null, ...o }));
};
const settled = (s) => ['clear', 'fail', 'aim'].includes(s.phase);

test('world keeps its area on every aspect ratio', () => {
  for (const a of [0.45, 0.62, 1, 1.8]) {
    const { w, h } = worldSize(a);
    assert.ok(Math.abs(w * h - WORLD_AREA) < 1);
    assert.ok(Math.abs(w / h - a) < 1e-9);
  }
});

test('targets never exceed the number of orbs', () => {
  for (let n = 1; n <= 200; n++) {
    const s = stageSpec(n);
    if (!s.boss) assert.ok(s.target <= s.count, `stage ${n}`);
    assert.ok(Number.isFinite(s.baseScore));
  }
});

test('a pop explodes and sets off its neighbour, but not a distant orb', () => {
  const sim = new Sim({ seed: 3 });
  sim.startStage(1);
  place(sim, [{ x: 100, y: 100 }, { x: 150, y: 100 }, { x: 205, y: 100 }, { x: 100, y: 600 }]);
  assert.equal(sim.tap(80, 100), true);
  const ev = run(sim, settled);
  assert.deepEqual(ev.filter((e) => e.type === 'pop').map((e) => e.chain), [1, 2, 3]);
  assert.equal(sim.phase, 'fail');
  assert.equal(sim.hearts, LAB.heart.value(0) - 1);
});

test('a stage starts with one bomb unless the card adds more', () => {
  const sim = new Sim({ seed: 3 });
  sim.startStage(1);
  assert.equal(sim.tap(0, 0), true);
  assert.equal(sim.tap(0, 0), false);
  sim.applyPerk('tap', 1);
  sim.startStage(1);
  assert.equal(sim.taps, 2);
});

test('meeting the goal bursts every leftover orb and clears', () => {
  const sim = new Sim({ seed: 5 });
  sim.startStage(1);
  const { target } = sim.spec;
  place(sim, [...Array.from({ length: target }, (_, i) => ({ x: 100 + i * 30, y: 100 })), { x: 100, y: 600 }, { x: 300, y: 650 }]);
  sim.tap(100, 100);
  const ev = run(sim, settled);
  assert.equal(sim.phase, 'clear');
  assert.equal(sim.orbs.length, 0);
  assert.equal(ev.filter((e) => e.type === 'goal').length, 1);
  assert.equal(ev.filter((e) => e.finale).length, 2);
});

test('armored orbs need several hits', () => {
  const sim = new Sim({ seed: 5 });
  sim.startStage(1);
  place(sim, [{ x: 100, y: 100, armored: true, hp: 2 }]);
  sim.tap(100, 100);
  const ev = run(sim, settled);
  assert.deepEqual(ev.filter((e) => e.type === 'crack' || e.type === 'pop').map((e) => e.type), ['crack', 'pop']);
});

test('boss stage is cleared only by breaking the boss', () => {
  const sim = new Sim({ seed: 5 });
  sim.startStage(5);
  place(sim, []);
  sim.tap(sim.w / 2, sim.h / 2);
  run(sim, settled);
  assert.equal(sim.phase, 'fail');
  sim.startStage(5);
  sim.boss.hp = 1;
  place(sim, []);
  sim.tap(sim.w / 2, sim.h / 2);
  const ev = run(sim, settled);
  assert.equal(sim.phase, 'clear');
  assert.equal(ev.filter((e) => e.type === 'bossDead').length, 1);
});

test('offers are distinct and never exceed a card maximum', () => {
  const sim = new Sim({ seed: 9 });
  for (let i = 0; i < 300; i++) {
    const cards = sim.offer();
    assert.equal(new Set(cards.map((c) => c.id)).size, cards.length);
    assert.ok(cards.length >= 1);
    for (const c of cards) {
      if (FUSIONS[c.id]) assert.ok(!sim.fusions.has(c.id));
      else assert.ok(sim.perks[c.id] + c.levels <= PERKS[c.id].max);
    }
    sim.applyPerk(cards[0].id, cards[0].levels);
  }
});

test('a fully upgraded late stage still ends', () => {
  const sim = new Sim({ seed: 2, lab: { radius: 10, heart: 2, head: 3, dust: 10 } });
  for (const id of Object.keys(PERKS)) sim.applyPerk(id, Math.min(99, PERKS[id].max));
  sim.startStage(60);
  while (sim.phase !== 'clear' && sim.phase !== 'fail') {
    if (sim.phase === 'aim') sim.tap(sim.w / 2, sim.h / 2);
    run(sim, settled, 6000);
  }
  assert.ok(Number.isSafeInteger(sim.score));
});

const stage = (n, seed = 5) => {
  const sim = new Sim({ seed });
  sim.startStage(n);
  return sim;
};
const row = (n, y = 100) => Array.from({ length: n }, (_, i) => ({ x: 40 + i * 25, y }));

test('a long chain earns a bomb, and the next one costs more', () => {
  const sim = stage(1);
  const need = sim.chargeNeed;
  sim.spec = { ...sim.spec, target: 999 };
  place(sim, row(need));
  sim.tap(40, 100);
  const ev = run(sim, settled);
  assert.equal(ev.filter((e) => e.type === 'bomb').length, 1);
  assert.equal(sim.phase, 'aim');
  assert.equal(sim.taps, 1);
  assert.ok(sim.chargeNeed > need);
});

test('a dead chain loses its length and charge', () => {
  const sim = stage(1);
  sim.taps = 2;
  place(sim, [...row(3), { x: 200, y: 700 }]);
  sim.tap(40, 100);
  run(sim, settled);
  assert.equal(sim.phase, 'aim');
  assert.deepEqual([sim.chain, sim.charge], [0, 0]);
});

test('water puts out blasts nearby and is no progress', () => {
  const dry = stage(1);
  place(dry, [{ x: 100, y: 100 }, { x: 150, y: 100 }, { x: 200, y: 100 }]);
  dry.tap(60, 100);
  run(dry, settled);
  assert.equal(dry.popped, 3);
  const wet = stage(1);
  place(wet, [{ x: 100, y: 100, kind: 'water' }, { x: 175, y: 100 }]);
  wet.tap(60, 100);
  const ev = run(wet, settled);
  assert.equal(ev.find((e) => e.type === 'splash').out, 1);
  assert.equal(wet.popped, 0);
});

test('a crown doubles the score and hands over a bomb', () => {
  const sim = stage(2);
  place(sim, [{ x: 100, y: 100, kind: 'crown' }, { x: 300, y: 700 }]);
  sim.tap(100, 100);
  run(sim, settled);
  assert.equal(sim.mult, 2);
  assert.equal(sim.taps, 1);
});

test('a cluster orb breaks into three', () => {
  const sim = stage(2);
  sim.spec = { ...sim.spec, target: 99 };
  place(sim, [{ x: 200, y: 300, kind: 'split' }]);
  sim.tap(200, 300);
  sim.step(DT);
  assert.equal(sim.orbs.length, 3);
});

test('the boss is hurt only through the gap in its shield', () => {
  for (const [side, hurt] of [[1, true], [-1, false]]) {
    const sim = stage(5);
    place(sim, []);
    Object.assign(sim.boss, { angle: 0, spin: 0, vx: 0, vy: 0 });
    sim.tap(sim.boss.x + side * (sim.boss.r + 20), sim.boss.y);
    const ev = run(sim, settled);
    assert.equal(ev.some((e) => e.type === 'bossHit'), hurt);
    assert.equal(ev.some((e) => e.type === 'block'), !hurt);
  }
});

test('two cards at the fusion level open their fusion, once', () => {
  const sim = new Sim({ seed: 4 });
  const [id, { of }] = Object.entries(FUSIONS)[0];
  assert.ok(!sim.offer().some((c) => FUSIONS[c.id]));
  for (const p of of) sim.perks[p] = FUSE_LEVEL;
  assert.equal(sim.offer()[0].id, id);
  sim.applyPerk(id, 1);
  assert.ok(!sim.offer().some((c) => c.id === id));
});

test('every formation stays on the field and leaves gaps a plain blast cannot cross', () => {
  for (const aspect of [0.45, 0.62, 1.6]) {
    for (const layout of LAYOUTS) {
      const n = [...Array(60).keys()].slice(6).find((k) => stageSpec(k).layout === layout);
      const sim = new Sim({ seed: 8, aspect });
      sim.startStage(n);
      sim.orbs = sim.orbs.filter((o) => o.group);
      for (let i = 0; i < 600; i++) sim.step(DT);
      for (const o of sim.orbs) assert.ok(o.x > -30 && o.x < sim.w + 30 && o.y > -5 && o.y < sim.h + 5, `${layout} ${aspect} ${o.x},${o.y}`);
      // Flood fill: orbs within reach of one another's blast.
      const reach = BLAST.radius * sim.spec.squeeze + 10;
      const left = new Set(sim.orbs);
      let biggest = 0;
      while (left.size) {
        const queue = [left.values().next().value];
        left.delete(queue[0]);
        for (const o of queue) for (const p of left) if (Math.hypot(o.x - p.x, o.y - p.y) < reach) { left.delete(p); queue.push(p); }
        biggest = Math.max(biggest, queue.length);
      }
      assert.ok(biggest < sim.orbs.length * 0.7, `${layout} ${aspect}: ${biggest}/${sim.orbs.length} connected`);
    }
  }
});

// The reason these rules exist: in 1.0 tapping anywhere cleared 98-100% of stages past the sixth.
test('tapping anywhere fails where aiming succeeds, early and late', () => {
  const rate = (bot, from, to) => {
    const log = Array.from({ length: 8 }, (_, i) => playRun(i + 1, BOTS[bot], { stages: to })).flatMap((r) => r.log).filter((l) => l.stage >= from);
    return log.filter((l) => l.won).length / log.length;
  };
  for (const [from, to] of [[6, 14], [21, 29]]) {
    const mash = rate('mash', from, to);
    const skilled = rate('skilled', from, to);
    assert.ok(mash < 0.65, `mash ${from}-${to}: ${mash}`);
    assert.ok(skilled > 0.85, `skilled ${from}-${to}: ${skilled}`);
  }
});
