// Measures frame times on a connected Android device: the dev server's page in its Chrome, or
// the debug app's WebView. Usage: node scripts/device.mjs <serial> [chrome|app] [seconds]
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const [serial, where = 'chrome', secs = '6'] = process.argv.slice(2);
const adb = (...a) => execFileSync('adb', ['-s', serial, ...a], { encoding: 'utf8' }).trim();
let server;
let socket = 'chrome_devtools_remote';
if (where === 'chrome') {
  server = await createServer({ cacheDir: 'node_modules/.vite-8340', server: { port: 8340, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  adb('reverse', 'tcp:8340', 'tcp:8340');
  adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'http://localhost:8340/', 'com.android.chrome');
} else {
  const pid = adb('shell', 'pidof', 'com.jeiel85.pangnova.debug');
  socket = `webview_devtools_remote_${pid}`;
}
await new Promise((r) => setTimeout(r, 4000));
adb('forward', 'tcp:9333', `localabstract:${socket}`);
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0].pages().find((p) => (where === 'chrome' ? p.url().includes('localhost:8340') : true));
if (!page) throw new Error('The game page was not found');
const run = (name, setup) => page.evaluate(async ([name, setup, secs]) => {
  const { scene } = __pn;
  __pn.save.sound = false; __pn.save.music = false; __pn.save.haptics = false; __pn.applySettings(); // quiet: someone may be near
  __pn.act('play');
  new Function('__pn', setup)(__pn);
  await new Promise((r) => setTimeout(r, 1200));
  const gaps = [];
  const cpu = [];
  const real = __pn.timing;
  let last = performance.now();
  const end = last + secs * 1000;
  await new Promise((done) => {
    const tick = (now) => {
      gaps.push(now - last);
      last = now;
      if (real) cpu.push(real.ms);
      const { sim } = __pn;
      new Function('__pn', 'n', window.__each ?? '')(__pn, gaps.length);
      if (now < end) requestAnimationFrame(tick); else done();
      void sim;
    };
    requestAnimationFrame(tick);
  });
  gaps.splice(0, 5);
  cpu.splice(0, 5);
  const q = (a, p) => +[...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]?.toFixed(1);
  const c = scene.canvas;
  return `${name}: ${c.width}x${c.height} q${scene.quality} frames ${gaps.length} | gap p50 ${q(gaps, 0.5)} p95 ${q(gaps, 0.95)} p99 ${q(gaps, 0.99)} max ${q(gaps, 1)} | late(>20ms) ${(100 * gaps.filter((g) => g > 20).length / gaps.length).toFixed(1)}% | js p50 ${q(cpu, 0.5)} p95 ${q(cpu, 0.95)}`;
}, [name, setup, Number(secs)]);
const each = (code) => page.evaluate((c) => { window.__each = c; }, code);
await each('');
console.log(await run('idle   ', '__pn.startStage(12)'));
await each('const s=__pn.sim; s.hearts=9; if(s.phase!=="play"&&n%90===0)__pn.startStage(14); if(s.phase==="play"&&n%45===0){s.time=13;s.popped=0;s.taps=3;s.tap(s.w*Math.random(),s.h*Math.random());}');
console.log(await run('chains ', 'Object.assign(__pn.sim.perks,{radius:9,bolt:5,shard:4,linger:4});__pn.startStage(14)'));
await each('const s=__pn.sim; s.hearts=9; if(s.phase!=="play"&&n%90===0)__pn.startStage(14); s.popped=0; s.time=13; if(s.phase==="play"){ if(s.fever<=0)s.addCharge(1e6); s.tap(s.w*(.5+.4*Math.sin(n*.05)),s.h*(.5+.35*Math.cos(n*.037))); }');
console.log(await run('fever  ', 'Object.assign(__pn.sim.perks,{radius:9,bolt:5,shard:4,linger:4});__pn.startStage(14);__pn.sim.addCharge(1e6)'));
console.log(await page.evaluate(() => `blasts ${__pn.sim.blasts.length} orbs ${__pn.sim.orbs.length} parts ${__pn.scene.stage.parts.length}`));
if (process.argv.includes('--close')) await page.close();
await browser.close();
await server?.close();
adb('forward', '--remove', 'tcp:9333');
