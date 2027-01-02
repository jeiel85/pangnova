// Bots that play the simulation; used by the balance report and by the tests.
import { Sim } from '../src/game/sim.js';

const DT = 1 / 60;
export const BOTS = {
  mash: { spots: 1, delay: 0.15, picky: false },
  casual: { spots: 5, delay: 0.75, picky: false },
  skilled: { spots: 50, delay: 0.4, picky: true },
};
const PREF = ['storm', 'relay', 'jackpot', 'hole', 'meteor', 'tap', 'radius', 'linger', 'bolt', 'echo', 'gravity', 'bomb', 'shard', 'crowd', 'heart', 'gold', 'combo'];

function aim(sim, spots, rnd) {
  const R = sim.blastRadius() * 1.25;
  let best = { v: -Infinity };
  for (let i = 0; i < spots; i++) {
    let x = rnd() * sim.w;
    let y = rnd() * sim.h;
    if (sim.boss && i % 2) {
      const a = sim.boss.angle + sim.boss.spin * 0.2;
      x = sim.boss.x + Math.cos(a) * (sim.boss.r + R * 0.6);
      y = sim.boss.y + Math.sin(a) * (sim.boss.r + R * 0.6);
    }
    let v = 0;
    for (const o of sim.orbs) {
      if (o.birth > 0) continue;
      const d = Math.hypot(o.x - x, o.y - y) - (o.kind === 'giant' ? 30 : 0);
      if (d > R * 2.2) continue;
      if (sim.blasts.some((b) => Math.hypot(b.x - o.x, b.y - o.y) < b.R + 30)) continue; // already burning
      const w = d < R ? 1 : 0.4;
      v += w * ({ water: sim.fever > 0 ? 0 : -4, giant: 8, crown: 6, gold: 1.5, split: 3 }[o.kind] ?? 1);
    }
    if (sim.boss && Math.hypot(sim.boss.x - x, sim.boss.y - y) < R + sim.boss.r) v += sim.shielded(x, y) ? 0 : 12;
    if (v > best.v) best = { v, x, y };
  }
  return best;
}

export function playRun(seed, bot, { hearts = false, stages = 30 } = {}) {
  const sim = new Sim({ seed });
  let s = seed * 7919;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const log = [];
  let time = 0;
  let wait = 0;
  let stage = 1;
  let began = 0;
  let taps = 0;
  let fevers = 0;
  let top = 0;
  if (!hearts) sim.hearts = 1e9;
  sim.startStage(1);
  while (stage <= stages) {
    wait -= DT;
    if (wait <= 0 && sim.phase === 'play' && sim.time > 0 && (sim.taps > 0 || sim.fever > 0)) {
      const p = aim(sim, bot.spots, rnd);
      sim.tap(p.x, p.y);
      taps += 1;
      wait = bot.delay * (sim.fever > 0 ? 0.5 : 1);
    }
    sim.step(DT);
    time += DT;
    for (const e of sim.events) if (e.shot && !e.shot.fever) top = Math.max(top, e.shot.kills);
    fevers += sim.events.reduce((n, e) => n + (e.type === 'fever'), 0);
    sim.events.length = 0;
    if (sim.phase !== 'clear' && sim.phase !== 'fail') continue;
    const won = sim.phase === 'clear';
    log.push({ stage, won, sec: time - began, taps, fevers, popped: sim.popped, clock: sim.time / sim.spec.time, twists: sim.spec.twists, boss: sim.spec.boss, shot: top });
    if (hearts && !won && sim.hearts <= 0) break;
    if (won || !hearts) {
      const cards = sim.offer();
      const c = bot.picky ? cards.sort((a, b) => PREF.indexOf(a.id) - PREF.indexOf(b.id))[0] : cards[Math.floor(rnd() * cards.length)];
      sim.applyPerk(c.id, c.levels);
      stage += 1;
    }
    began = time;
    taps = 0;
    fevers = 0;
    top = 0;
    sim.startStage(stage, !won && hearts);
    wait = 1;
  }
  return { log, stage, time, dust: sim.dustEarned(), score: sim.score };
}
