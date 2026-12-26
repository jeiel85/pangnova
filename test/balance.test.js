// The reason these rules exist: in 1.0 tapping anywhere cleared 98-100% of stages past the sixth.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOTS, playRun } from '../scripts/bots.mjs';

const log = (bot) => Array.from({ length: 8 }, (_, i) => playRun(i + 1, BOTS[bot], { stages: 29 })).flatMap((r) => r.log);

test('tapping anywhere fails where aiming succeeds, early and late', () => {
  const [mash, skilled] = ['mash', 'skilled'].map(log);
  for (const [from, to] of [[6, 14], [21, 29]]) {
    const rate = (all) => {
      const part = all.filter((l) => l.stage >= from && l.stage <= to);
      return part.filter((l) => l.won).length / part.length;
    };
    assert.ok(rate(mash) < 0.65, `mash ${from}-${to}: ${rate(mash)}`);
    assert.ok(rate(skilled) > 0.85, `skilled ${from}-${to}: ${rate(skilled)}`);
  }
});
