// The reason these rules exist: in 1.0 tapping anywhere cleared 98-100% of stages past the sixth.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOTS, playRun } from '../scripts/bots.mjs';
import { BOSSES, TWISTS } from '../src/game/config.js';

const log = (bot) => Array.from({ length: 12 }, (_, i) => playRun(i + 1, BOTS[bot], { stages: 29 })).flatMap((r) => r.log);
const [mash, skilled] = ['mash', 'skilled'].map(log);
const rate = (all) => all.filter((l) => l.won).length / all.length;

test('tapping anywhere fails where aiming succeeds, early and late', () => {
  for (const [from, to] of [[6, 14], [21, 29]]) {
    const part = (all) => rate(all.filter((l) => l.stage >= from && l.stage <= to));
    assert.ok(part(mash) < 0.45, `mash ${from}-${to}: ${part(mash)}`);
    assert.ok(part(skilled) > 0.85, `skilled ${from}-${to}: ${part(skilled)}`);
  }
});

// A twist is there to change the game, not to hand out wins or hearts.
test('every twist can be beaten by aiming and not by tapping anywhere', () => {
  for (const id of [...Object.keys(TWISTS), 'two at once']) {
    const part = (all) => all.filter((l) => (id === 'two at once' ? l.twists.length > 1 : l.twists.includes(id)));
    const [m, s] = [part(mash), part(skilled)];
    assert.ok(Math.min(m.length, s.length) >= 30, `${id}: only ${m.length} and ${s.length} stages`);
    assert.ok(rate(s) >= 0.75, `skilled ${id}: ${rate(s)}`);
    assert.ok(rate(m) <= rate(s) - 0.3, `mash ${id}: ${rate(m)} against ${rate(s)}`);
  }
});

test('every boss can be beaten by aiming and not by tapping anywhere', () => {
  for (const id of Object.keys(BOSSES)) {
    const part = (all) => rate(all.filter((l) => l.boss === id));
    assert.ok(part(skilled) >= 0.6, `skilled ${id}: ${part(skilled)}`);
    assert.ok(part(mash) <= 0.3, `mash ${id}: ${part(mash)}`);
  }
});
