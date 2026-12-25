// Shared helper for scripts that need the game in a real browser (dev server + installed Chrome).
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Plays the stage on screen with real clicks until it is won, lost or `until` holds.
export async function playStage(page, until = '() => false') {
  for (let i = 0; i < 160; i++) {
    const spot = await page.evaluate((stop) => {
      const { sim, scene, mode } = __pn;
      if (mode !== 'play' || ['clear', 'fail', 'finale'].includes(sim.phase) || eval(stop)()) return null;
      if (!sim.taps || (sim.phase === 'chain' && sim.chainLeft > 0.6)) return [];
      const R = sim.blastRadius() * 1.25;
      const burning = (o) => sim.blasts.some((b) => Math.hypot(b.x - o.x, b.y - o.y) < b.R + 20);
      const worth = (x, y) => sim.orbs.reduce((s, o) => (Math.hypot(o.x - x, o.y - y) > R * 1.5 || burning(o) ? s : s + (o.kind === 'water' ? -5 : 1)), 0);
      const best = sim.orbs.filter((o) => o.kind !== 'water').map((o) => [worth(o.x, o.y), o]).sort((a, b) => b[0] - a[0])[0]?.[1] ?? { x: 0, y: 0 };
      const v = scene.view;
      return [(best.x * v.scale + v.x) / v.dpr, (best.y * v.scale + v.y) / v.dpr];
    }, until);
    if (!spot) return;
    if (spot.length) await page.mouse.click(...spot);
    await page.waitForTimeout(120);
  }
  throw new Error('Stage did not end');
}

export async function withGame({ width, height, dpr = 1, locale = 'ko-KR', path = '/', port = 8317 }, fn) {
  const server = await createServer({ cacheDir: `node_modules/.vite-${port}`, server: { port, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, locale, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`http://127.0.0.1:${server.config.server.port}${path}`);
    await fn(page, browser);
    if (errors.length) throw new Error(`Page errors:\n${errors.join('\n')}`);
  } finally {
    await browser.close();
    await server.close();
  }
}
