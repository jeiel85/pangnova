// Records the real game as frames (deterministic, 30 per second) for a short video:
//   title, first bomb, a few aimed bombs, a card, a fever.
// Usage: node scripts/clip.mjs <out-dir> [key=value ...]   seconds seed theme lang w h dpr port
//   node scripts/sound.mjs mix <out-dir>/cues.json <out-dir>/sound.wav
//   ffmpeg -framerate 30 -i <out-dir>/%04d.jpg -i <out-dir>/sound.wav -pix_fmt yuv420p -shortest clip.mp4
import { mkdirSync, writeFileSync } from 'node:fs';
import { withGame } from './browser.mjs';

const [out = '.balance/clip', ...rest] = process.argv.slice(2);
const o = Object.fromEntries(rest.map((a) => a.split('=')));
const num = (k, d) => (o[k] === undefined ? d : Number(o[k]));
mkdirSync(out, { recursive: true });
await withGame({ width: num('w', 412), height: num('h', 892), dpr: num('dpr', 1.5), port: num('port', 8340), locale: o.lang === 'en' ? 'en-US' : 'ko-KR' }, async (page) => {
  await page.evaluate(async (o) => {
    await document.fonts.ready;
    __pn.manual = true;
    let s = Number(o.seed ?? 5);
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const t0 = Date.now();
    Date.now = () => t0 - (t0 % 1e9) + Number(o.seed ?? 5) * 1000;
    if (o.theme) { __pn.save.theme = o.theme; __pn.applySettings(); }
    __pn.goHome();
    // What the sound code was asked for, and when; scripts/sound.mjs turns it into a track.
    window.__cues = [];
    window.__clock = 0;
    const { audio } = __pn;
    for (const k of ['pop', 'boom', 'click', 'card', 'crack', 'block', 'zap', 'splash', 'flee', 'reload', 'second', 'big', 'crown', 'surprise', 'fever', 'goal', 'clear', 'fail']) audio[k] = (...args) => __cues.push([__clock, k, args]);
    audio.tick = () => __cues.push([__clock, 'state', { playing: audio.playing, heat: audio.heat, chain: audio.chain, hush: audio.hush, fast: audio.fast }]);
    window.__aim = () => {
      const { sim } = __pn;
      const R = sim.blastRadius() * 1.25;
      const worth = (x, y) => sim.orbs.reduce((v, q) => v + (q.birth > 0 || Math.hypot(q.x - x, q.y - y) > R ? 0 : q.kind === 'water' ? -4 : sim.blasts.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < b.R + 20) ? 0 : 1), 0);
      let best = [-9];
      for (let i = 0; i < 400; i++) {
        const x = sim.w * (0.1 + Math.random() * 0.8); const y = sim.h * (0.12 + Math.random() * 0.76);
        const v = worth(x, y);
        if (v > best[0]) best = [v, x, y];
      }
      return best;
    };
  }, o);
  const frames = Math.round(num('seconds', 9) * 30);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((i) => {
      const { sim, mode } = __pn;
      if (i === 36 && mode === 'title') {
        Object.assign(sim.perks, { radius: 6, bolt: 2, shard: 2 });
        const [, x, y] = __aim();
        __pn.begin(x, y);
      } else if (mode === 'pick') {
        window.__wait = (window.__wait ?? 0) + 1;
        if (__wait === 42) __pn.act('card', 0);
      } else if (i > 36 && mode === 'play' && sim.phase === 'play') {
        if (sim.stage > 1) window.__played = (window.__played ?? 0) + 1;
        if (window.__played === 56) sim.addCharge(1e6);
        else if (sim.fever > 0 ? i % 5 === 0 : i % 24 === 0 && !(window.__played < 30)) { const [, x, y] = __aim(); sim.tap(x, y); }
      }
      __pn.advance(1 / 60);
      __clock += 1 / 60;
      __pn.advance(1 / 60);
      __clock += 1 / 60;
    }, i);
    await page.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
  }
  writeFileSync(`${out}/cues.json`, await page.evaluate(() => JSON.stringify(__cues)));
});
