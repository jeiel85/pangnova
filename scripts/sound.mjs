// Renders the game's sound without a speaker, so that it can be measured.
//   node scripts/sound.mjs check [out-dir]           one bomb of 5, 15, 40 and 90 orbs in every material, a fever, the cues
//   node scripts/sound.mjs mix cues.json out.wav     the soundtrack of a recording from clip.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { withGame } from './browser.mjs';

const [mode = 'check', a = '.balance/sound', b] = process.argv.slice(2);

function wav(floats, rate) {
  const n = floats[0].length;
  const out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 4, 28);
  out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, floats[c][i])) * 32767), 44 + i * 4 + c * 2);
  return out;
}

await withGame({ width: 300, height: 600, port: 8345 }, async (page) => {
  await page.evaluate(() => {
    __pn.manual = true;
    window.__render = async ({ cues, seconds, music = true, theme = 'night' }) => {
      const { Audio } = await import('/src/platform/audio.js');
      const ctx = new OfflineAudioContext(2, 48000 * seconds, 48000);
      const audio = new Audio();
      audio.theme = theme;
      audio.music = music;
      audio.build(ctx);
      let next = 0;
      for (const [t, name, arg] of cues) {
        audio.at = t;
        if (name === 'state') {
          Object.assign(audio, arg);
          audio.settle(t);
          if (music) for (audio.nextStep = Math.max(next, audio.nextStep); audio.nextStep < t + 0.05;) audio.advance();
          next = audio.nextStep;
        } else audio[name](...arg);
      }
      const out = await ctx.startRendering();
      return [0, 1].map((c) => {
        const bytes = new Uint8Array(out.getChannelData(c).buffer);
        let s = '';
        for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return btoa(s);
      });
    };
  });
  const render = async (o) => (await page.evaluate((x) => __render(x), o)).map((s) => { const buf = Buffer.from(s, 'base64'); return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4); });
  if (mode === 'mix') {
    const cues = JSON.parse(readFileSync(a, 'utf8'));
    writeFileSync(b, wav(await render({ cues, seconds: cues.at(-1)[0] + 0.1 }), 48000));
    return;
  }
  mkdirSync(a, { recursive: true });
  const db = (v) => (20 * Math.log10(Math.max(1e-6, v))).toFixed(1).padStart(6);
  const level = (ch, from, to) => { let s = 0; for (let i = Math.floor(from * 48000); i < to * 48000; i++) s += ch[0][i] ** 2 + ch[1][i] ** 2; return Math.sqrt(s / 2 / ((to - from) * 48000)); };
  const peak = (ch) => Math.max(...ch.map((d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const report = (name, ch, seconds) => {
    let loud = 0;
    for (let t = 0; t + 0.4 <= seconds; t += 0.1) loud = Math.max(loud, level(ch, t, t + 0.4));
    console.log(`${name.padEnd(24)} peak ${db(peak(ch))} dB   loudest 0.4 s ${db(loud)} dB`);
    writeFileSync(`${a}/${name}.wav`, wav(ch, 48000));
  };
  // A bomb of n orbs: pops come quicker in the middle, as they do in play.
  const bomb = (n, stuff) => {
    const cues = [[0.05, 'boom', [0.8, 0]]];
    for (let k = 1; k <= n; k++) cues.push([0.1 + 1.6 * (k / n) ** 0.8, 'pop', [k, 'normal', stuff, Math.sin(k * 2.1) * 0.6]]);
    for (let t = 0; t < 3; t += 1 / 60) cues.push([t, 'state', { chain: t < 1.9 ? Math.min(1, n / 60) * Math.min(1, t) : 0, playing: false }]);
    return cues.sort((x, y) => x[0] - y[0]);
  };
  for (const stuff of ['jelly', 'metal', 'marble', 'rubber', 'night', 'powder']) {
    for (const n of stuff === 'jelly' ? [5, 15, 40, 90] : [15, 60]) report(`${stuff}-${n}`, await render({ cues: bomb(n, stuff), seconds: 4, music: false }), 4);
  }
  const cue = ['click', 'card', 'big', 'crown', 'surprise', 'fever', 'goal', 'clear', 'fail', 'splash', 'flee', 'reload', 'second', 'crack', 'block', 'zap'];
  report('cues', await render({ cues: cue.map((k, i) => [0.1 + i * 1.2, k, []]), seconds: cue.length * 1.2 + 1, music: false }), cue.length * 1.2 + 1);
  for (const theme of ['night', 'comic', 'soda', 'lava']) {
    const cues = [];
    for (let t = 0; t < 16; t += 1 / 60) cues.push([t, 'state', { playing: t > 2, heat: t > 9 ? 1 : 0, fast: t > 12, chain: 0 }]);
    report(`music-${theme}`, await render({ cues, seconds: 16, theme }), 16);
  }
});
