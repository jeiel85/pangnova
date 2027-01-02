// Plays the real game frame by frame, keeps the best moments and sets a caption over each.
// Usage: node scripts/store-shots.mjs <ko|en> <phone|tablet> [only=3,5]
import { mkdirSync, readFileSync } from 'node:fs';
import { withGame } from './browser.mjs';

const [lang = 'ko', device = 'phone', pick] = process.argv.slice(2);
// `cap` is the height of the caption strip; the game gets the rest.
const { W, H, w, cap } = { phone: { W: 1080, H: 1920, w: 400, cap: 372 }, tablet: { W: 1600, H: 2560, w: 640, cap: 440 } }[device];
const dpr = W / w;
const h = Math.round((H - cap) / dpr);
const CAPTION = {
  ko: ['한 번 눌러\n줄줄이 터뜨리기', '공이 모인 곳을\n찾아 누르세요', '불이 꺼지면\n폭발로 비추세요', '피버 동안은\n폭탄이 끝없이', '카드를 골라\n폭발을 키우세요', '보스는 방패가\n열린 쪽으로', '스테이지마다\n달라지는 공'],
  en: ['One tap sets off\nthe whole chain', 'Find the crowd,\nthen tap', 'Lights out: blasts\nlight the room', 'Fever: bombs\nnever run out', 'Pick cards to grow\nyour blasts', 'Bosses: hit the\nopen side', 'The orbs change\nas you go'],
}[lang];
const out = `store/screenshots/${lang}-${device}`;
mkdirSync(out, { recursive: true });
const only = pick?.split('=')[1].split(',').map(Number);
const port = 8320 + (lang === 'en' ? 1 : 0) + (device === 'tablet' ? 2 : 0);
const STRONG = { radius: 9, bolt: 5, shard: 3, linger: 4, combo: 6, tap: 1 };

await withGame({ width: w, height: h, dpr, locale: lang === 'ko' ? 'ko-KR' : 'en-US', port }, async (page, browser) => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    __pn.manual = true;
    let s = 11;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    __pn.save.runs = 9;
    window.__go = (n) => { for (let i = 0; i < n; i++) __pn.advance(1 / 60); };
    window.__aim = () => {
      const { sim } = __pn;
      const R = sim.blastRadius() * 1.25;
      const worth = (x, y) => sim.orbs.reduce((v, q) => v + (q.birth > 0 || Math.hypot(q.x - x, q.y - y) > R ? 0 : q.kind === 'water' ? -4 : 1), 0);
      let best = [-9];
      for (let i = 0; i < 500; i++) {
        const x = sim.w * (0.15 + Math.random() * 0.7);
        const y = sim.h * (0.25 + Math.random() * 0.5);
        const v = worth(x, y);
        if (v > best[0]) best = [v, x, y];
      }
      return best;
    };
    // Deals stage n until it comes up with these twists, then lets the orbs settle in.
    window.__deal = ({ n, twist = '', theme = 'night', score = 0, perks = {}, wait = 100 }) => {
      const { sim } = __pn;
      __pn.save.theme = theme;
      __pn.applySettings();
      for (const k of Object.keys(sim.perks)) sim.perks[k] = perks[k] ?? 0;
      for (let i = 0; ; i++) {
        if (i > 900) throw new Error(`Stage ${n} never came up as ${twist}`);
        __pn.startStage(n);
        if (sim.spec.twists.join('+') === twist) break;
      }
      Object.assign(sim, { hearts: 3, score, surprise: null });
      __pn.hud.banner(null);
      __go(wait);
      __pn.scene.say([]);
      __go(20);
    };
    // Throws one aimed bomb at a time until `ok` holds on some frame.
    window.__until = (deal, ok) => {
      for (let i = 0; i < 60; i++) {
        __deal(deal);
        __pn.sim.tap(...__aim().slice(1));
        for (let f = 0; f < 110; f++) {
          __go(1);
          const { sim, scene } = __pn;
          const live = sim.blasts.filter((b) => b.t > 0.1 && b.t < 0.2 + b.hold * 0.7 && b.R > 16).length;
          if (sim.phase === 'play' && sim.fever <= 0 && ok({ sim, live, parts: scene.stage.parts.length, f, kills: sim.bestShot })) return;
        }
      }
      throw new Error('That moment never came');
    };
    __pn.begin(100, 100);
  });
  const SCENES = [
    (S) => __until({ n: 9, perks: S, score: 128400 }, ({ live, kills }) => live >= 14 && kills >= 24),
    () => __until({ n: 2, perks: { radius: 2 }, score: 310 }, ({ live, f }) => live >= 5 && f < 30),
    () => __until({ n: 8, twist: 'dark', perks: { radius: 5, linger: 2 }, score: 41200 }, ({ live, kills }) => live >= 7 && kills >= 10),
    (S) => {
      __deal({ n: 11, theme: 'lava', perks: { ...S, radius: 6, shard: 1, bolt: 2 }, score: 2460000 });
      __pn.sim.addCharge(1e6);
      for (let i = 0; i < 130; i++) { const { sim } = __pn; if (i % 9 === 0) sim.tap(sim.w * (0.5 + 0.3 * Math.sin(i * 0.05)), sim.h * (0.5 + 0.25 * Math.cos(i * 0.07))); __go(1); }
    },
    () => {
      __deal({ n: 6, perks: { radius: 3, gravity: 3, bolt: 2 }, score: 18800 });
      const { sim } = __pn;
      sim.offer = () => [{ id: 'hole', levels: 1, rarity: 'fusion', level: 0 }, { id: 'bolt', levels: 3, rarity: 'epic', level: 2 }, { id: 'gold', levels: 2, rarity: 'rare', level: 1 }];
      __pn.pick();
      // Stop where all three windows have something going off.
      for (let i = 0; i < 52; i++) __go(1);
      delete sim.offer;
    },
    (S) => __until({ n: 20, perks: { ...S, radius: 7, bolt: 2 }, score: 84000000, wait: 170 }, ({ sim, live }) => live >= 5 && sim.boss && sim.boss.hp < sim.boss.maxHp * 0.93),
    (S) => __until({ n: 13, twist: 'jumbo', theme: 'soda', perks: { ...S, radius: 5, bolt: 1 }, score: 7310000 }, ({ live, kills }) => live >= 7 && kills >= 10),
  ];
  const frame = await browser.newPage({ viewport: { width: W, height: H } });
  const font = (f) => readFileSync(`src/fonts/${f}.woff2`).toString('base64');
  const big = W * 0.094;
  for (const [i, scene] of SCENES.entries()) {
    if (only && !only.includes(i + 1)) continue;
    await page.evaluate(scene, STRONG);
    await page.waitForTimeout(700); // CSS animations run on real time
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => { __pn.advance(0.0001); r(); })));
    const png = await page.screenshot();
    await frame.setContent(`<style>@font-face{font-family:D;src:url(data:font/woff2;base64,${font('display')})}
      body{margin:0;background:#05030f;overflow:hidden}
      p{margin:0;height:${cap}px;display:grid;place-items:center;text-align:center;white-space:pre-line;font:${big}px/1.18 D;letter-spacing:-.01em;color:#fff}
      img{position:absolute;left:0;top:${cap}px;width:${W}px;height:${H - cap}px;-webkit-mask:linear-gradient(transparent,#000 ${W * 0.05}px)}</style>
      <p>${CAPTION[i]}</p><img src="data:image/png;base64,${png.toString('base64')}">`);
    await frame.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((x) => x.decode())]));
    await frame.screenshot({ path: `${out}/${i + 1}.jpg`, type: 'jpeg', quality: 93 });
  }
});
console.log(`${out} done`);
