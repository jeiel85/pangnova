import assert from 'node:assert/strict';
import test from 'node:test';
import { Sim, worldSize } from '../src/game/sim.js';
import { AMMO, FEVER, FUSE_LEVEL, FUSIONS, LAB, BOSSES, PERKS, SURPRISE, TWIST, TWISTS, WORLD_AREA, stageSpec } from '../src/game/config.js';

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
  sim.orbs = orbs.map((o) => ({ ...base, vx: 0, vy: 0, r: 12, kind: 'normal', armored: false, hp: 1, cool: 0, dead: false, birth: 0, turn: 0, ...o }));
  sim.spawnT = Infinity; // nothing else walks in
  sim.surprise = null;
};
const quiet = (s) => !s.blasts.length && !s.shards.length && !s.zaps.length;
const settled = (s) => ['clear', 'fail'].includes(s.phase);

test('world keeps its area on every aspect ratio', () => {
  for (const a of [0.45, 0.62, 1, 1.8]) {
    const { w, h } = worldSize(a);
    assert.ok(Math.abs(w * h - WORLD_AREA) < 1);
    assert.ok(Math.abs(w / h - a) < 1e-9);
  }
});

test('stage numbers stay sane however far a run goes', () => {
  for (let n = 1; n <= 200; n++) {
    const s = stageSpec(n);
    assert.ok(s.target > 0 && s.count > 0 && s.time > 0 && s.squeeze > 0, `stage ${n}`);
    assert.ok(s.target >= stageSpec(Math.max(1, n - 1)).target || s.boss, `stage ${n}`);
    assert.ok(Number.isFinite(s.baseScore));
  }
});

test('a pop explodes and sets off its neighbour, but not a distant orb', () => {
  const sim = new Sim({ seed: 3 });
  sim.startStage(1);
  // Blasts shrink along the chain, so each neighbour has to stand closer than the last.
  place(sim, [{ x: 100, y: 100 }, { x: 135, y: 100 }, { x: 162, y: 100 }, { x: 100, y: 600 }]);
  assert.equal(sim.tap(45, 100), true);
  const ev = run(sim, quiet);
  assert.deepEqual(ev.filter((e) => e.type === 'pop').map((e) => e.chain), [1, 2, 3]);
  assert.equal(sim.orbs.length, 1);
});

test('the clock starts with the first bomb and running out costs a heart', () => {
  const sim = new Sim({ seed: 3 });
  sim.startStage(1);
  place(sim, [{ x: 100, y: 600 }]);
  for (let i = 0; i < 300; i++) sim.step(DT);
  assert.equal(sim.time, sim.spec.time);
  sim.tap(0, 0);
  run(sim, settled);
  assert.equal(sim.phase, 'fail');
  assert.equal(sim.hearts, LAB.heart.value(0) - 1);
});

test('bombs run out and refill one by one; the card adds room for one more', () => {
  const sim = new Sim({ seed: 3 });
  sim.startStage(1);
  place(sim, []);
  for (let i = 0; i < AMMO.hold; i++) assert.equal(sim.tap(0, 0), true);
  assert.equal(sim.tap(0, 0), false);
  for (let t = 0; t <= AMMO.reload; t += DT) sim.step(DT);
  assert.equal(sim.taps, 1);
  sim.applyPerk('tap', 1);
  sim.startStage(1);
  assert.equal(sim.taps, AMMO.hold + 1);
});

test('meeting the goal bursts every leftover orb and clears', () => {
  const sim = new Sim({ seed: 5 });
  sim.startStage(1);
  const { target } = sim.spec;
  place(sim, [...Array.from({ length: target }, (_, i) => ({ x: 80 + (i % 7) * 7, y: 80 + Math.floor(i / 7) * 7 })), { x: 100, y: 600 }, { x: 300, y: 650 }]);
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
  const ev = run(sim, quiet);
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
  Object.assign(sim.boss, { hp: 1, angle: 0, spin: 0, vx: 0, vy: 0 });
  place(sim, []);
  sim.tap(sim.boss.x + sim.boss.r + 20, sim.boss.y);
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
    sim.tap(sim.rng() * sim.w, sim.rng() * sim.h);
    sim.step(DT);
    sim.events.length = 0;
  }
  assert.ok(Number.isSafeInteger(sim.score));
});

const stage = (n, seed = 5) => {
  const sim = new Sim({ seed });
  sim.startStage(n);
  return sim;
};

test('one bomb that takes many orbs charges fever faster than many small ones', () => {
  const charge = (groups) => {
    const sim = stage(1);
    sim.spec = { ...sim.spec, target: 999 };
    let got = 0;
    sim.addCharge = (n) => { got += n; };
    place(sim, groups.flatMap((n, g) => Array.from({ length: n }, (_, i) => ({ x: 60 + i * 8, y: 100 + g * 250 }))));
    groups.forEach((_, g) => sim.tap(70, 100 + g * 250));
    run(sim, quiet);
    assert.equal(sim.popped, 6);
    return got;
  };
  assert.ok(charge([6]) > charge([2, 2, 2]) * 1.5);
});

test('a bomb that takes enough orbs is handed back, and a fever does not count', () => {
  const pile = (sim, n) => place(sim, Array.from({ length: n }, (_, i) => ({ x: 100 + (i % 6) * 4, y: 100 + Math.floor(i / 6) * 4 })));
  for (const [extra, back] of [[-1, 0], [0, 1]]) {
    const sim = stage(1);
    sim.spec = { ...sim.spec, target: 999 };
    sim.addCharge = () => {};
    pile(sim, sim.big + extra);
    sim.tap(105, 105);
    const ev = run(sim, (s) => !s.orbs.length);
    assert.equal(ev.filter((e) => e.type === 'big').length, back);
    assert.equal(sim.taps, sim.hold - 1 + back);
    assert.equal(sim.bestShot, sim.big + extra);
  }
  const sim = stage(1);
  sim.spec = { ...sim.spec, target: 999 };
  sim.addCharge(sim.chargeNeed);
  pile(sim, sim.big);
  sim.tap(105, 105);
  const ev = run(sim, (s) => s.fever <= 0);
  assert.equal(sim.bestShot, 0);
  assert.equal(ev.find((e) => e.type === 'feverEnd').shot.kills, sim.big);
});

test('stages take turns at being different; early and boss stages stay plain', () => {
  const sim = stage(1);
  const seen = new Set();
  const pairs = new Set();
  let last = null;
  for (let n = 1; n <= 400; n++) {
    sim.startStage(n);
    const { twists, boss } = sim.spec;
    if (boss || n < TWIST.from) assert.deepEqual(twists, [], `stage ${n}`);
    if (n < TWIST.pairFrom) assert.ok(twists.length < 2, `stage ${n}`);
    if (twists.length) assert.notEqual(twists[0], last);
    assert.equal(new Set(twists).size, twists.length);
    for (const p of TWIST.never) assert.ok(!p.every((id) => twists.includes(id)), twists.join('+'));
    [last = null] = twists;
    for (const id of twists) seen.add(id);
    if (twists.length === 2) pairs.add([...twists].sort().join('+'));
  }
  assert.equal(seen.size, Object.keys(TWISTS).length);
  assert.equal(pairs.size, 9); // every pair of five but the one that cancels itself out
});

test('a stage tried again keeps its twist and goal', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const sim = stage(8, seed);
    const { twists, target } = sim.spec;
    for (let i = 0; i < 3; i++) {
      sim.startStage(8, true);
      assert.deepEqual([sim.spec.twists, sim.spec.target], [twists, target]);
    }
  }
});

test('a full gauge starts a fever: endless bombs, stopped clock, then back to normal', () => {
  const sim = stage(1);
  place(sim, []);
  sim.tap(0, 0);
  sim.step(DT);
  sim.addCharge(sim.chargeNeed);
  const { time } = sim;
  let thrown = 0;
  const ev = run(sim, (s) => { if (s.fever > 0 && s.tap(5, 5)) thrown += 1; return s.fever <= 0; });
  assert.ok(thrown > FEVER.time / FEVER.gap / 2, `${thrown} bombs`);
  assert.equal(sim.time, time);
  assert.equal(sim.charge, 0);
  assert.ok(ev.some((e) => e.type === 'feverEnd'));
});

test('a pause without pops ends the combo', () => {
  const sim = stage(1);
  place(sim, [{ x: 100, y: 100 }, { x: 200, y: 700 }]);
  sim.tap(100, 100);
  const ev = run(sim, (s) => quiet(s) && s.chain === 0);
  assert.equal(ev.filter((e) => e.type === 'comboOff').length, 1);
});

test('water puts out blasts nearby and is no progress', () => {
  const dry = stage(1);
  place(dry, [{ x: 100, y: 100 }, { x: 135, y: 100 }, { x: 162, y: 100 }]);
  dry.tap(45, 100);
  run(dry, quiet);
  assert.equal(dry.popped, 3);
  const wet = stage(1);
  place(wet, [{ x: 100, y: 100, kind: 'water' }, { x: 135, y: 100 }]);
  wet.tap(45, 100);
  const ev = run(wet, quiet);
  assert.equal(ev.find((e) => e.type === 'splash').out, 1);
  assert.equal(wet.popped, 0);
});

test('a crown doubles the score and refills the bombs', () => {
  const sim = stage(2);
  place(sim, [{ x: 100, y: 100, kind: 'crown' }, { x: 300, y: 700 }]);
  sim.tap(100, 100);
  run(sim, (x) => x.mult > 1);
  assert.equal(sim.mult, 2);
  assert.equal(sim.taps, sim.hold);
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
    const ev = run(sim, quiet);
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

test('orbs appear one at a time, spread at random, and popped ones are replaced', () => {
  const sim = stage(3, 8);
  const { orbs } = sim;
  assert.ok(new Set(orbs.map((o) => o.birth)).size > orbs.length * 0.9);
  // Every quarter of the field holds some, and no quarter holds most.
  const quarter = [0, 0, 0, 0];
  for (const o of orbs) quarter[(o.x > sim.w / 2) + 2 * (o.y > sim.h / 2)] += 1;
  assert.ok(Math.min(...quarter) > 3 && Math.max(...quarter) < orbs.length / 2, quarter.join());
  for (let i = 0; i < 900; i++) sim.step(DT);
  for (const o of sim.orbs) assert.ok(o.x >= 0 && o.x <= sim.w && o.y >= 0 && o.y <= sim.h);
  const full = sim.orbs.length;
  sim.orbs.splice(0, 30);
  for (let i = 0; i < 300; i++) sim.step(DT);
  assert.ok(sim.orbs.length >= full - 2, `${sim.orbs.length}/${full}`);
});

test('every surprise brings its orbs, and the giant takes several hits', () => {
  for (const kind of SURPRISE.kinds) {
    const sim = stage(3, 8);
    const before = sim.orbs.length;
    sim.startSurprise(kind);
    const extra = { rain: SURPRISE.gold, flood: SURPRISE.flood, giant: 1 }[kind];
    assert.equal(sim.orbs.length - before, extra);
  }
  const sim = stage(3, 8);
  sim.startSurprise('giant');
  const giant = sim.orbs.at(-1);
  place(sim, [{ ...giant, birth: 0, x: 200, y: 300, vx: 0, vy: 0 }]);
  sim.spec = { ...sim.spec, target: 99 };
  const ev = run(sim, (s) => { s.tap(200, 300); return !s.orbs.length; });
  assert.equal(ev.filter((e) => e.type === 'crack').length, SURPRISE.giantHp - 1);
});

test('bosses take turns, and each is open to harm in its own way', () => {
  const kinds = [5, 10, 15, 20, 25, 30].map((n) => stageSpec(n).boss);
  assert.deepEqual(kinds, [...Object.keys(BOSSES), ...Object.keys(BOSSES)]);

  const iris = stage(10);
  place(iris, []);
  const states = new Set();
  for (let i = 0; i < 400; i++) {
    iris.step(DT);
    const { boss } = iris;
    const sides = [0, 1, 2, 3].map((k) => iris.shielded(boss.x + Math.cos(k * 1.57 + 0.3) * 90, boss.y + Math.sin(k * 1.57 + 0.3) * 90));
    if (new Set(sides).size === 1) states.add(sides[0]);
  }
  assert.deepEqual([...states].sort(), [false, true]); // wide open at times, shut at others

  const runner = stage(15);
  place(runner, []);
  const from = { x: runner.boss.x, y: runner.boss.y };
  const log = [];
  for (let i = 0; i < 2 && runner.boss; i++) {
    runner.boss.cool = 0;
    runner.hitBoss(runner.boss.x, runner.boss.y);
  }
  for (let i = 0; i < 40; i++) { runner.step(DT); log.push(...runner.events.splice(0)); }
  assert.equal(log.filter((e) => e.type === 'flee').length, 1);
  assert.ok(Math.hypot(runner.boss.x - from.x, runner.boss.y - from.y) > 60);
});

test('quitting in the middle of a fever leaves no blast, scrap or fever light behind', () => {
  const sim = new Sim({ seed: 4 });
  Object.assign(sim.perks, { shard: 4, bolt: 4, radius: 6 });
  sim.startStage(11);
  for (let i = 0; i < 60; i++) sim.step(1 / 60);
  sim.addCharge(1e6);
  for (let i = 0; i < 20; i++) { sim.tap(sim.w * ((i * 0.37) % 1), sim.h * ((i * 0.61) % 1)); sim.step(1 / 60); }
  assert.ok(sim.fever > 0 && sim.blasts.length > 0 && sim.orbs.length > 0);
  const { score, stage, bestShot } = sim;
  sim.events = [];
  sim.leave();
  assert.ok(sim.events.some((e) => e.type === 'pop'), 'the rest goes off for show');
  for (let i = 0; i < 30; i++) sim.step(1 / 60);
  assert.deepEqual([sim.phase, sim.fever, sim.blasts.length, sim.shards.length, sim.orbs.length, sim.boss], ['fail', 0, 0, 0, 0, null]);
  assert.deepEqual([sim.score, sim.stage, sim.bestShot], [score, stage, bestShot]);
});
