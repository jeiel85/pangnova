// Captures real gameplay and frames it with a caption for the Play listing.
// Usage: node scripts/store-shots.mjs <ko|en> <phone|tablet>
import { mkdirSync, readFileSync } from 'node:fs';
import { withGame } from './browser.mjs';

const [lang = 'ko', device = 'phone'] = process.argv.slice(2);
const SIZE = { phone: { W: 1080, H: 1920, w: 405, h: 660, dpr: 2.4 }, tablet: { W: 1600, H: 2560, w: 640, h: 900, dpr: 2.2 } }[device];
const CAPTION = {
  ko: ['한 번 터치하면\n전부 터집니다', '꾹 눌러 조준하고\n손을 떼면 팡!', '카드를 모아\n점점 더 크게', '대장도 한 방에\n날려 버리세요', '연쇄가 길수록\n점수는 억 단위로', '모은 별가루로\n영구 강화'],
  en: ['One tap,\neverything pops', 'Hold to aim,\nlet go to blast', 'Stack cards,\nblast bigger', 'Take down\nthe big boss', 'Longer chains,\nhuge scores', 'Permanent upgrades\nwith stardust'],
}[lang];
const COLOR = ['#ffe14a', '#2fd98a', '#29b8ff', '#ff4d6d', '#ff8a1f', '#b46bff'];
const out = `store/screenshots/${lang}-${device}`;
mkdirSync(out, { recursive: true });
const font = (s) => readFileSync(`node_modules/@fontsource/black-han-sans/files/black-han-sans-${s}-400-normal.woff2`).toString('base64');
const port = 8320 + (lang === 'en' ? 1 : 0) + (device === 'tablet' ? 2 : 0);

await withGame({ width: SIZE.w, height: SIZE.h, dpr: SIZE.dpr, locale: lang === 'ko' ? 'ko-KR' : 'en-US', port }, async (page, browser) => {
  const shots = [];
  const snap = async () => shots.push(await page.screenshot());
  const stage = (n, perks, theme = 'night', score = 0) => page.evaluate(([n, perks, theme, score]) => {
    Object.assign(__pn.sim.perks, perks);
    __pn.save.theme = theme;
    __pn.save.runs = 0;
    __pn.applySettings();
    __pn.sim.score = score;
    __pn.startStage(n);
  }, [n, perks, theme, score]);
  const tapUntil = async (chain) => {
    await page.waitForTimeout(950);
    await page.mouse.click(SIZE.w / 2, SIZE.h * 0.55);
    await page.waitForFunction((c) => __pn.sim.chain >= c || __pn.sim.phase === 'fail', chain, { timeout: 15000 });
    if (await page.evaluate(() => __pn.sim.phase === 'fail')) throw new Error('Demo stage failed; pick stronger cards');
  };
  await page.waitForSelector('h1');
  await page.click('[data-act="play"]');
  const strong = { radius: 9, bolt: 5, shard: 4, linger: 3, combo: 6, crowd: 3 };

  await stage(14, strong, 'night', 1.2e6);
  await tapUntil(80);
  await snap();
  await stage(2, { radius: 3, bolt: 0, shard: 0, gold: 3 }, 'night', 420);
  await page.waitForTimeout(950);
  await page.mouse.move(SIZE.w * 0.5, SIZE.h * 0.52);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await snap();
  await page.mouse.up();
  await stage(7, strong, 'night', 86000);
  await tapUntil(20);
  await page.waitForSelector('.card', { timeout: 20000 });
  await page.evaluate(() => __pn.hud.pick([{ id: 'radius', levels: 3, rarity: 'epic', level: 4 }, { id: 'bolt', levels: 2, rarity: 'rare', level: 1 }, { id: 'bomb', levels: 1, rarity: 'common', level: 0 }]));
  await page.waitForTimeout(700);
  await snap();
  await stage(20, { ...strong, radius: 5 }, 'lava', 8.4e7);
  await tapUntil(14);
  await snap();
  await stage(26, { ...strong, radius: 12, linger: 6 }, 'comic', 3.2e8);
  await tapUntil(95);
  await snap();
  await page.evaluate(() => { Object.assign(__pn.save, { dust: 1240, bestStage: 22, theme: 'soda', lab: { radius: 6, heart: 1, head: 1, dust: 4 } }); __pn.applySettings(); __pn.act('home'); __pn.act('lab'); });
  await page.waitForTimeout(500);
  await snap();

  const frame = await browser.newPage({ viewport: { width: SIZE.W, height: SIZE.H } });
  const pad = SIZE.W * 0.07;
  for (const [i, png] of shots.entries()) {
    await frame.setContent(`<style>@font-face{font-family:BK;src:url(data:font/woff2;base64,${font('korean')})}@font-face{font-family:BL;src:url(data:font/woff2;base64,${font('latin')})}
      body{margin:0;height:100vh;box-sizing:border-box;background:${COLOR[i]};display:flex;flex-direction:column;align-items:center;font-family:BL,BK;color:#140a24;overflow:hidden}
      p{margin:0;height:${SIZE.H * 0.17}px;display:grid;place-items:center;text-align:center;white-space:pre-line;font-size:${SIZE.W * 0.082}px;line-height:1.15}
      img{width:${SIZE.W - pad * 2}px;border:${SIZE.W * 0.014}px solid #140a24;border-radius:${SIZE.W * 0.05}px;box-sizing:border-box}</style>
      <p>${CAPTION[i]}</p><img src="data:image/png;base64,${png.toString('base64')}">`);
    await frame.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((x) => x.decode())]));
    await frame.screenshot({ path: `${out}/${i + 1}.png` });
  }
});
console.log(`${out} done`);
