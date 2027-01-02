// Steps the real game frame by frame and saves pictures, so a moment can be looked at closely.
// Usage: node scripts/film.mjs <out-prefix> [key=value ...]
//   stage twist theme seed tap=x,y(0..1) at=0.1,0.25,... w h dpr perks=radius:3,bolt:2 crop=x,y,w,h fever=1 calm=1 text=57 port=8330
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { withGame } from './browser.mjs';

const [out = '.balance/film/a', ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split('=')));
const num = (k, d) => (o[k] === undefined ? d : Number(o[k]));
mkdirSync(dirname(out), { recursive: true });
await withGame({ width: num('w', 412), height: num('h', 915), dpr: num('dpr', 2), port: num('port', 8330) }, async (page) => {
  await page.evaluate(async (o) => {
    await document.fonts.ready;
    __pn.manual = true;
    let s = Number(o.seed ?? 5);
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const now = Date.now();
    Date.now = () => now - (now % 1e9) + Number(o.seed ?? 5) * 1000;
    if (o.theme) __pn.save.theme = o.theme;
    __pn.save.calm = Boolean(o.calm);
    __pn.applySettings();
    if (o.title) return;
    __pn.act('play');
    const perks = Object.fromEntries((o.perks ?? '').split(',').filter(Boolean).map((p) => p.split(':')).map(([k, v]) => [k, Number(v)]));
    Object.assign(__pn.sim.perks, perks);
    for (let i = 0; i < 400; i++) {
      __pn.startStage(Number(o.stage ?? 1));
      if (!o.twist || __pn.sim.spec.twists.join('+') === (o.twist === 'none' ? '' : o.twist)) break;
    }
    __pn.hud.banner(null);
    __pn.scene.say([]);
    for (let i = 0; i < 110; i++) __pn.advance(1 / 60);
    if (o.fever) __pn.sim.addCharge(1e6);
    if (o.text) __pn.scene.say([{ text: o.text, x: __pn.sim.w / 2, y: __pn.sim.h * 0.5, width: __pn.sim.w * 0.74, height: 170 }]);
    if (o.tap === 'best' || !o.tap) {
      const { sim } = __pn;
      const R = sim.blastRadius() * 1.25;
      let best = [-1];
      for (let i = 0; i < 900; i++) {
        const x = Math.random() * sim.w; const y = sim.h * (0.2 + Math.random() * 0.6);
        const v = sim.orbs.filter((q) => q.kind !== 'water' && Math.hypot(q.x - x, q.y - y) < R).length;
        if (v > best[0]) best = [v, x, y];
      }
      sim.tap(best[1], best[2]);
    } else if (o.tap !== 'none') { const [x, y] = o.tap.split(',').map(Number); __pn.sim.tap(__pn.sim.w * x, __pn.sim.h * y); }
  }, o);
  let t = 0;
  for (const at of (o.at ?? '0.12,0.3,0.6').split(',').map(Number)) {
    await page.evaluate((n) => { for (let i = 0; i < n; i++) __pn.advance(1 / 60); }, Math.round((at - t) * 60));
    t = at;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => { __pn.advance(0.0001); r(); })));
    const clip = o.crop ? Object.fromEntries(o.crop.split(',').map(Number).map((v, i) => [['x', 'y', 'width', 'height'][i], v])) : undefined;
    await page.screenshot({ path: `${out}-${at.toFixed(2)}.png`, clip });
  }
  console.log(await page.evaluate(() => JSON.stringify({ shot: __pn.sim.bestShot, orbs: __pn.sim.orbs.length, parts: __pn.scene.stage.parts.length })));
});
