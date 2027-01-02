// Plays the real UI in Chrome: title -> first bomb -> fever -> card -> pause -> result -> lab.
// Saves screenshots to .balance/smoke/.
import { mkdirSync } from 'node:fs';
import { playStage, withGame } from './browser.mjs';

mkdirSync('.balance/smoke', { recursive: true });
const check = (ok, message) => { if (!ok) throw new Error(message); };
await withGame({ width: 412, height: 915 }, async (page) => {
  const shot = (n) => page.screenshot({ path: `.balance/smoke/${n}.png` });
  const act = (a) => page.click(`[data-act="${a}"]`);
  const mode = () => page.evaluate(() => __pn.mode);
  await page.waitForSelector('[data-act="settings"]');
  await page.waitForTimeout(1200);
  await shot('1-title');
  // Tablets in landscape show the game in a 4:5 window; every title button must fit.
  await page.setViewportSize({ width: 800, height: 1000 });
  const bottom = await page.evaluate(() => document.querySelector('[data-act="settings"]').getBoundingClientRect().bottom);
  check(bottom <= 1000, `Title buttons are cut off (bottom=${bottom})`);
  await page.setViewportSize({ width: 412, height: 915 });
  // Every shout that flashes over the field must stay on screen.
  const wide = await page.evaluate(async () => {
    const { STRINGS } = await import('/src/i18n.js');
    const bad = [];
    for (const s of Object.values(STRINGS)) {
      for (const text of [s.feverOn, s.rage, ...Object.values(s.surprise), ...['crown', 'big', 'feverTotal'].map((k) => s[k].replace('{n}', '1234'))]) {
        __pn.hud.flash(text, '#fff');
        const [fx] = document.getElementById('cheer').getAnimations().slice(-1);
        fx.pause();
        fx.currentTime = 300;
        const r = document.querySelector('#cheer span').getBoundingClientRect();
        fx.cancel();
        if (r.left < 8 || r.right > innerWidth - 8) bad.push(text);
      }
    }
    return bad;
  });
  check(!wide.length, `Text runs off the screen: ${wide.join(' | ')}`);

  // The first touch on the title is the first bomb, and nothing on the field may jump.
  const before = await page.evaluate(() => __pn.sim.orbs.slice(0, 20).map((o) => [o.x, o.y]));
  await page.mouse.click(206, 430);
  const first = await page.evaluate(() => ({ mode: __pn.mode, started: __pn.sim.started, orbs: __pn.sim.orbs.map((o) => [o.x, o.y]) }));
  check(first.mode === 'play' && first.started, 'The first touch did not throw a bomb');
  const kept = before.filter(([x, y]) => first.orbs.some(([a, b]) => Math.hypot(a - x, b - y) < 30)).length;
  check(kept >= 10, `Only ${kept} of 20 orbs were still in place after the first touch`);
  await page.waitForTimeout(250);
  await shot('2-first');

  // Fever: a finger that stays down keeps throwing.
  await page.evaluate(() => { __pn.startStage(8); __pn.sim.addCharge(1e6); });
  await page.waitForTimeout(500);
  await page.mouse.move(120, 400);
  await page.mouse.down();
  await page.mouse.move(300, 600, { steps: 30 });
  await page.waitForTimeout(900);
  const thrown = await page.evaluate(() => __pn.sim.popped);
  await shot('3-fever');
  await page.mouse.up();
  check(thrown >= 25, `Fever popped only ${thrown}`);

  // A strong run wins stage 12 with real clicks, and the next card leads to stage 13.
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { Object.assign(__pn.sim.perks, { radius: 9, bolt: 5, shard: 4, linger: 4, tap: 2 }); __pn.startStage(12); });
    await page.waitForTimeout(900);
    await playStage(page);
    if (await page.evaluate(() => __pn.sim.phase !== 'fail')) break;
    check(i < 2, 'Stage 12 was lost three times');
  }
  await page.waitForSelector('.card', { timeout: 20000 });
  await page.waitForTimeout(700);
  await shot('4-cards');
  const perks = () => page.evaluate(() => JSON.stringify([__pn.sim.perks, __pn.sim.hearts, [...__pn.sim.fusions]]));
  const had = await perks();
  await page.click('.card');
  check(await page.evaluate(() => __pn.sim.stage === 13 && __pn.mode === 'play'), 'The card did not lead to the next stage');
  check(had !== await perks(), 'The card changed nothing');
  for (const [n, kind] of [[10, 'iris'], [15, 'runner']]) {
    await page.evaluate((n) => __pn.startStage(n), n);
    check(await page.evaluate(() => __pn.sim.spec.boss) === kind, `Stage ${n} should be ${kind}`);
    await page.waitForTimeout(600);
    await shot(`5-${kind}`);
  }

  // Pause stops the clock; quitting pays out and is saved.
  await page.mouse.click(206, 500);
  await page.click('#hPause');
  const t0 = await page.evaluate(() => __pn.sim.time);
  await page.waitForTimeout(400);
  check(t0 === await page.evaluate(() => __pn.sim.time), 'The clock ran on while paused');
  await shot('6-pause');
  await act('quit');
  check(await mode() === 'over', 'End run did not show the result');
  await page.waitForTimeout(600);
  await shot('7-over');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pangnova.save.v1')));
  check(saved.runs === 1 && saved.dust > 0 && saved.bestStage === 15, `The run was not saved: ${JSON.stringify(saved)}`);

  await page.evaluate(() => { __pn.save.dust = 500; });
  await act('lab');
  await page.click('[data-act="buy"][data-arg="radius"]');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('pangnova.save.v1')).lab.radius) === 1, 'Buying in the lab was not saved');
  await page.click('[data-act="theme"][data-arg="comic"]');
  await page.waitForTimeout(300);
  await shot('8-lab');
  // On a short screen the lab scrolls; its heading must stay reachable.
  await page.setViewportSize({ width: 360, height: 480 });
  const top = await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; return document.querySelector('#screen h2').getBoundingClientRect().top; });
  check(top >= 0, `Lab heading is cut off (top=${top})`);
  await page.setViewportSize({ width: 412, height: 915 });
  await act('home');
  await act('settings');
  await act('privacy');
  await act('settings');
  await act('licenses');
  await act('settings');
  await page.click('[data-act="toggle"][data-arg="sound"]');
  check(await page.evaluate(() => __pn.audio.sound === false), 'The sound switch does nothing');
  await shot('9-settings');
  await act('home');
  check(await mode() === 'title', 'Close did not lead home');
});
console.log('smoke ok');
