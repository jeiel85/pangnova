// Captures real gameplay and frames it with a caption for the Play listing.
// Usage: node scripts/store-shots.mjs <ko|en> <phone|tablet>
import { mkdirSync, readFileSync } from 'node:fs';
import { playStage, withGame } from './browser.mjs';

const [lang = 'ko', device = 'phone'] = process.argv.slice(2);
const SIZE = { phone: { W: 1080, H: 1920, w: 405, h: 660, dpr: 2.4 }, tablet: { W: 1600, H: 2560, w: 640, h: 900, dpr: 2.2 } }[device];
const CAPTION = {
  ko: ['연쇄 폭발로\n화면을 싹쓸이', '공이 모인 곳을\n노려 누르세요', '어둠 속에서는\n폭발이 불빛', '피버가 차면\n폭탄이 무한', '두 카드를 키우면\n합체 카드가 열립니다', '도는 방패의\n열린 쪽을 노리세요', '모은 별가루로\n영구 강화'],
  en: ['Chain blasts\nclear the screen', 'Tap where orbs\ncrowd together', 'Lights out: blasts\nshow the orbs', 'Fill the fever:\nendless bombs', 'Raise two cards,\nopen a fusion', 'Hit the boss through\nthe open side', 'Permanent upgrades\nwith stardust'],
}[lang];
const COLOR = ['#ffe14a', '#2fd98a', '#fff6e0', '#29b8ff', '#ff4d6d', '#ff8a1f', '#b46bff'];
const out = `store/screenshots/${lang}-${device}`;
mkdirSync(out, { recursive: true });
const font = (s) => readFileSync(`node_modules/@fontsource/black-han-sans/files/black-han-sans-${s}-400-normal.woff2`).toString('base64');
const port = 8320 + (lang === 'en' ? 1 : 0) + (device === 'tablet' ? 2 : 0);

await withGame({ width: SIZE.w, height: SIZE.h, dpr: SIZE.dpr, locale: lang === 'ko' ? 'ko-KR' : 'en-US', port }, async (page, browser) => {
  const shots = [];
  const snap = async () => shots.push(await page.screenshot());
  const stage = (n, perks, theme = 'night', score = 0, twist = null) => page.evaluate(([n, perks, theme, score, twist]) => {
    Object.assign(__pn.sim.perks, perks);
    __pn.save.theme = theme;
    __pn.save.runs = 9;
    __pn.sim.hearts = 3;
    __pn.applySettings();
    __pn.sim.score = score;
    for (let i = 0; i < 500; i++) {
      __pn.startStage(n);
      if (__pn.sim.spec.twists.join('+') === (twist ?? '')) return;
    }
    throw new Error(`Stage ${n} never came up as ${twist}`);
  }, [n, perks, theme, score, twist]);
  // Plays with real clicks until one bomb has taken enough orbs to show; a lost stage is tried again.
  const shotOf = async (kills, ...args) => {
    // Fevers count as one long shot; this is about a single bomb.
    const shown = `__pn.sim.bestShot >= ${kills} && __pn.sim.fever <= 0 && Number(document.querySelector('#combo b').textContent) >= ${kills}`;
    for (let i = 0; i < 12; i++) {
      await stage(...args);
      await page.evaluate(() => { __pn.sim.bestShot = 0; document.querySelector('#combo b').textContent = ''; });
      await page.waitForTimeout(1700);
      await playStage(page, `() => ${shown}`);
      if (await page.evaluate(shown)) return;
    }
    throw new Error(`No bomb took ${kills} on stage ${args[0]}`);
  };
  await page.waitForSelector('h1');
  await page.click('[data-act="play"]');
  const strong = { radius: 9, bolt: 5, shard: 4, linger: 4, combo: 6, tap: 2 };

  await shotOf(30, 14, strong, 'night', 1.2e6);
  await snap();
  await stage(3, { radius: 3, bolt: 0, shard: 0, linger: 0, tap: 0, gold: 3 }, 'night', 420);
  await page.waitForTimeout(1200);
  const spot = await page.evaluate(() => {
    const { sim, scene: { view: v } } = __pn;
    const near = (o) => sim.orbs.filter((p) => Math.hypot(p.x - o.x, p.y - o.y) < 70).length;
    const o = sim.orbs.filter((o) => o.y > sim.h * 0.3 && o.y < sim.h * 0.8).sort((a, b) => near(b) - near(a))[0];
    return [(o.x * v.scale + v.x) / v.dpr, (o.y * v.scale + v.y) / v.dpr];
  });
  await page.mouse.click(...spot);
  await page.waitForTimeout(260);
  await snap();
  await shotOf(9, 8, { ...strong, radius: 3, bolt: 0, shard: 0, linger: 1, tap: 0 }, 'night', 31000, 'dark');
  await snap();
  await stage(9, { ...strong, radius: 5, bolt: 2, shard: 1 }, 'comic', 86000);
  await page.waitForTimeout(1500);
  await page.evaluate(() => __pn.sim.addCharge(1e6));
  await page.waitForTimeout(1100);
  await page.mouse.move(SIZE.w * 0.25, SIZE.h * 0.4);
  await page.mouse.down();
  await page.mouse.move(SIZE.w * 0.75, SIZE.h * 0.75, { steps: 40 });
  await page.waitForTimeout(500);
  await snap();
  await page.mouse.up();
  await page.evaluate(() => {
    Object.assign(__pn.sim.perks, { bolt: 3, linger: 3, gold: 3, combo: 2, shard: 1, bomb: 0 });
    __pn.hud.pick([{ id: 'storm', levels: 1, rarity: 'fusion', level: 0 }, { id: 'combo', levels: 1, rarity: 'rare', level: 2 }, { id: 'shard', levels: 3, rarity: 'epic', level: 1 }], __pn.sim);
  });
  await page.waitForTimeout(700);
  await snap();
  await page.evaluate(() => __pn.act('home'));
  await page.click('[data-act="play"]');
  await stage(20, { ...strong, radius: 5 }, 'lava', 8.4e7);
  await page.waitForTimeout(2300);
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
