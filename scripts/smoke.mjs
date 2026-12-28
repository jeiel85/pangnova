// Plays the real UI in Chrome: title -> stage 1 -> card -> pause -> result. Saves screenshots to .balance/.
import { mkdirSync } from 'node:fs';
import { playStage, withGame } from './browser.mjs';

mkdirSync('.balance', { recursive: true });
await withGame({ width: 412, height: 915 }, async (page) => {
  const shot = (n) => page.screenshot({ path: `.balance/${n}.png` });
  const act = (a) => page.click(`[data-act="${a}"]`);
  await page.waitForSelector('h1');
  await page.waitForTimeout(2600);
  await shot('1-title');
  // Tablets in landscape show the game in a 4:5 window; every title button must fit.
  await page.setViewportSize({ width: 800, height: 1000 });
  const bottom = await page.evaluate(() => document.querySelector('[data-act="settings"]').getBoundingClientRect().bottom);
  if (bottom > 1000) throw new Error(`Title buttons are cut off (bottom=${bottom})`);
  await page.setViewportSize({ width: 412, height: 915 });
  // Every shout that flashes over the field must stay on screen, tilt and outline included.
  const wide = await page.evaluate(async () => {
    const { STRINGS } = await import('/src/i18n.js');
    const bad = [];
    for (const s of Object.values(STRINGS)) {
      for (const text of [s.feverOn, s.rage, ...Object.values(s.surprise), ...['crown', 'big', 'feverTotal'].map((k) => s[k].replace('{n}', '1234'))]) {
        __pn.hud.flash(text, '#fff');
        const [fx] = document.getElementById('cheer').getAnimations().slice(-1);
        fx.pause();
        fx.currentTime = 200;
        const r = document.querySelector('#cheer span').getBoundingClientRect();
        fx.cancel();
        if (r.left < 8 || r.right > innerWidth - 8) bad.push(text);
      }
    }
    return bad;
  });
  if (wide.length) throw new Error(`Text runs off the screen: ${wide.join(' | ')}`);
  await act('play');
  await page.waitForTimeout(1000);
  await shot('2-field');
  await page.mouse.click(206, 560);
  if (!(await page.evaluate(() => __pn.sim.started))) throw new Error('A press did not throw a bomb');
  await page.waitForTimeout(300);
  await shot('3-blast');
  // Fever: a finger that stays down keeps throwing.
  await page.evaluate(() => { __pn.startStage(8); __pn.sim.addCharge(1e6); });
  await page.waitForTimeout(500);
  await page.mouse.move(120, 500);
  await page.mouse.down();
  await page.mouse.move(300, 700, { steps: 30 });
  await page.waitForTimeout(900);
  const thrown = await page.evaluate(() => __pn.sim.popped);
  await shot('3-fever');
  await page.mouse.up();
  if (thrown < 25) throw new Error(`Fever popped only ${thrown}`);
  await page.evaluate(() => { Object.assign(__pn.sim.perks, { radius: 9, bolt: 5, shard: 4, linger: 4, tap: 2 }); __pn.startStage(12); });
  await page.waitForTimeout(900);
  await playStage(page, '() => __pn.sim.chain > 60');
  await shot('4-big');
  await playStage(page);
  if (await page.evaluate(() => __pn.sim.phase === 'fail')) throw new Error('Stage 12 was lost');
  await page.waitForSelector('.card', { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot('5-cards');
  await page.evaluate(() => __pn.startStage(10));
  await page.waitForTimeout(900);
  await shot('6-boss');
  await page.click('#hPause');
  await shot('7-pause');
  await act('quit');
  await shot('8-over');
  await act('lab');
  await shot('9-lab');
  // On a short screen the lab scrolls; its heading must stay reachable.
  await page.setViewportSize({ width: 360, height: 560 });
  const top = await page.evaluate(() => { document.getElementById('screen').scrollTop = 0; return document.querySelector('#screen h2').getBoundingClientRect().top; });
  if (top < 0) throw new Error(`Lab heading is cut off (top=${top})`);
  await page.setViewportSize({ width: 412, height: 915 });
  await act('home');
  await act('settings');
  await act('privacy');
  await act('settings');
  await shot('10-settings');
});
console.log('smoke ok');
