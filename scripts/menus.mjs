// Pictures of every menu, for checking wording and layout by eye.
// Usage: node scripts/menus.mjs <out-prefix> [lang=ko] [w=412] [h=915] [dpr=2] [theme=night] [only=title,lab,...] [port=8350]
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { withGame } from './browser.mjs';

const [out = '.balance/menus/a', ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split('=')));
const num = (k, d) => (o[k] === undefined ? d : Number(o[k]));
mkdirSync(dirname(out), { recursive: true });
const only = o.only?.split(',');
await withGame({ width: num('w', 412), height: num('h', 915), dpr: num('dpr', 2), port: num('port', 8350), locale: o.lang === 'en' ? 'en-US' : 'ko-KR' }, async (page) => {
  const shot = async (name, prepare, arg) => {
    if (only && !only.includes(name)) return;
    await page.evaluate(prepare, arg);
    await page.evaluate(() => { for (let i = 0; i < 75; i++) __pn.advance(1 / 60); });
    await page.waitForTimeout(700); // CSS animations run on real time
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => { __pn.advance(1 / 60); r(); })));
    await page.screenshot({ path: `${out}-${name}.png` });
    const cut = await page.evaluate(() => [...document.querySelectorAll('#screen *, #hud *, #banner *')]
      .filter((e) => e.children.length === 0 && e.textContent.trim() && !e.closest('h1,.sr,.text'))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || r.left < -1 || r.right > innerWidth + 1); })
      .map((e) => e.textContent.trim()));
    if (cut.length) console.log(`${name}: does not fit: ${cut.join(' | ')}`);
  };
  await page.evaluate(async (o) => {
    await document.fonts.ready;
    __pn.manual = true;
    Object.assign(__pn.save, { bestScore: 1284000000, bestStage: 23, bestShot: 64, dust: 1830, runs: 12, bestChain: Number(o.chain ?? 0), lab: { radius: 4, heart: 1, head: 1, dust: 0 }, theme: o.theme ?? 'night' });
    __pn.applySettings();
  }, o);
  await shot('title', () => __pn.goHome());
  await shot('lab', () => { __pn.goHome(); __pn.act('lab'); });
  await shot('settings', () => { __pn.goHome(); __pn.act('settings'); });
  await shot('licences', () => { __pn.goHome(); __pn.act('settings'); __pn.act('licenses'); });
  await shot('stage', () => { __pn.goHome(); __pn.begin(200, 300); __pn.startStage(7); });
  await shot('pause', () => { __pn.goHome(); __pn.begin(200, 300); __pn.startStage(6); __pn.act('pause'); });
  await shot('pick', () => {
    __pn.goHome(); __pn.begin(200, 300);
    const { sim } = __pn;
    Object.assign(sim.perks, { radius: 3, gravity: 3, bolt: 2 });
    sim.offer = () => [{ id: 'hole', levels: 1, rarity: 'fusion', level: 0 }, { id: 'bolt', levels: 3, rarity: 'epic', level: 2 }, { id: 'heart', levels: 1, rarity: 'rare', level: 0 }];
    __pn.pick();
  });
  await shot('pick2', () => {
    __pn.goHome(); __pn.begin(200, 300);
    const { sim } = __pn;
    sim.offer = () => [{ id: 'crowd', levels: 2, rarity: 'rare', level: 3 }, { id: 'tap', levels: 1, rarity: 'rare', level: 0 }, { id: 'linger', levels: 1, rarity: 'common', level: 2 }];
    __pn.pick();
  });
  await shot('over', () => {
    __pn.goHome(); __pn.begin(200, 300); __pn.startStage(17);
    Object.assign(__pn.sim, { score: 2318400000, bestShot: 71, goldPops: 64 });
    for (let i = 0; i < 60; i++) __pn.advance(1 / 60);
    __pn.sim.phase = 'fail';
    __pn.act('quit');
  });
});
