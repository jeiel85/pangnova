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
  await act('play');
  await page.waitForTimeout(1000);
  await page.mouse.move(206, 520);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await shot('2-aim');
  await page.mouse.up();
  await page.waitForTimeout(900);
  await shot('3-chain');
  await page.evaluate(() => { Object.assign(__pn.sim.perks, { radius: 9, bolt: 5, shard: 4, linger: 4, tap: 2 }); __pn.startStage(12); });
  await page.waitForTimeout(900);
  await playStage(page, '() => __pn.sim.chain > 30');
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
