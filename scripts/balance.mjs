// Plays the game with bots and prints the share of stages each one clears.
// Playing well must keep paying off: `mash` (taps anywhere) has to fall behind
// `skilled` in every band, however many cards have been collected.
// Usage: node scripts/balance.mjs [runs] [mash|casual|skilled] ; `--runs` plays with hearts.
import { BOTS, playRun } from './bots.mjs';

const args = process.argv.slice(2);
const RUNS = Number(args.find((a) => /^\d+$/.test(a)) ?? 24);
const HEARTS = args.includes('--runs');
const ONLY = args.find((a) => BOTS[a]);

const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
const pct = (a) => `${Math.round((100 * a.filter((l) => l.won).length) / Math.max(1, a.length))}%`.padStart(5);
for (const [name, bot] of Object.entries(BOTS)) {
  if (ONLY && name !== ONLY) continue;
  const rs = Array.from({ length: RUNS }, (_, i) => playRun(i + 1, bot, { hearts: HEARTS, stages: HEARTS ? 60 : 30 }));
  if (HEARTS) {
    const f = (k) => [0.1, 0.5, 0.9].map((p) => Math.round(q(rs.map((r) => r[k]), p))).join(' / ');
    console.log(`${name.padEnd(8)} stage ${f('stage')} | sec ${f('time')} | dust ${f('dust')} | score ${f('score')}`);
    continue;
  }
  const all = rs.flatMap((r) => r.log);
  const band = (a, b, boss) => pct(all.filter((l) => l.stage >= a && l.stage <= b && (l.stage % 5 === 0) === boss));
  console.log(name.padEnd(8), 'stage', [[1, 2], [3, 4], [6, 9], [11, 14], [16, 19], [21, 24], [26, 29]].map(([a, b]) => `${a}-${b}:${band(a, b, false)}`).join(' '),
    '| boss', [5, 10, 15, 20, 25, 30].map((n) => `${n}:${band(n, n, true)}`).join(' '),
    `| sec ${q(all.map((l) => l.sec), 0.5).toFixed(1)} taps ${q(all.map((l) => l.taps), 0.5)} fever ${(all.reduce((s, l) => s + l.fevers, 0) / all.length).toFixed(2)}`);
}
