import assert from 'node:assert/strict';
import test from 'node:test';
import { Sim, worldSize } from '../src/game/sim.js';
import { PERKS, WORLD_AREA, stageSpec } from '../src/game/config.js';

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
  sim.orbs = orbs.map((o) => ({ ...base, vx: 0, vy: 0, r: 12, kind: 'normal', armored: false, hp: 1, cool: 0, dead: false, ...o }));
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
  assert.equal(sim.hearts, 1);
});

test('one tap per stage unless the card adds more', () => {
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
    for (const c of cards) assert.ok(sim.perks[c.id] + c.levels <= PERKS[c.id].max);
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
