// Plays many runs with a simple bot and prints how far they get.
// "skilled" compares 14 spots before each tap, "casual" compares 3.
import { Sim } from '../src/game/sim.js';

const RUNS = Number(process.argv[2] ?? 60);
const ONLY = process.argv[3]; // run a single profile, so profiles can run in parallel
const DT = 1 / 60;
const PREF = ['tap', 'radius', 'linger', 'bolt', 'shard', 'echo', 'gravity', 'bomb', 'crowd', 'heart', 'gold', 'combo'];

function aim(sim, tries, rnd) {
  let best = { v: -1 };
  for (let i = 0; i < tries; i++) {
    const x = rnd() * sim.w;
    const y = rnd() * sim.h;
    let v = 0;
    for (const o of sim.orbs) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < 130) v += (1 - d / 130) * (o.kind === 'normal' ? 1 : 2);
    }
    if (sim.boss) v += Math.max(0, 3 - Math.hypot(sim.boss.x - x, sim.boss.y - y) / 50);
    if (v > best.v) best = { v, x, y };
  }
  return best;
}

export function playRun(seed, tries, picky, lab) {
  const sim = new Sim({ seed, lab });
  let s = seed * 7919;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let time = 0;
  let stage = 1;
  sim.startStage(stage);
  while (stage < 60) {
    if (sim.phase === 'aim') {
      const p = aim(sim, tries, rnd);
      sim.tap(p.x, p.y);
      time += 1.5;
    }
    sim.step(DT);
    time += DT;
    sim.events.length = 0;
    if (sim.phase === 'clear') {
      const cards = sim.offer();
      const c = picky ? cards.sort((a, b) => PREF.indexOf(a.id) - PREF.indexOf(b.id))[0] : cards[Math.floor(rnd() * 3)];
      sim.applyPerk(c.id, c.levels);
      sim.startStage(++stage);
      time += 2;
    } else if (sim.phase === 'fail') {
      if (sim.hearts <= 0) break;
      sim.startStage(stage);
    }
  }
  return { stage, time, score: sim.score, dust: sim.dustEarned() };
}

const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
for (const [name, tries, picky, lab] of [
  ['casual, new', 3, false, {}],
  ['skilled, new', 14, true, {}],
  ['good, full lab', 14, true, { radius: 10, heart: 2, head: 3, dust: 10 }],
]) {
  if (ONLY && !name.startsWith(ONLY)) continue;
  const r = Array.from({ length: RUNS }, (_, i) => playRun(i + 1, tries, picky, lab));
  const f = (k) => [0.1, 0.5, 0.9].map((p) => Math.round(q(r.map((x) => x[k]), p))).join(' / ');
  console.log(`${name}: stage ${f('stage')} | sec ${f('time')} | score ${f('score')} | dust ${f('dust')}`);
}
