// Shared helper for scripts that need the game in a real browser (dev server + installed Chrome).
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Plays the stage on screen with real clicks until it is won, lost or `until` holds.
export async function playStage(page, until = '() => false') {
  for (let i = 0; i < 400; i++) {
    const spot = await page.evaluate((stop) => {
      const { sim, scene, mode } = __pn;
      if (mode !== 'play' || ['clear', 'fail', 'finale'].includes(sim.phase) || eval(stop)()) return null;
      if (!sim.taps && sim.fever <= 0) return [];
      const R = sim.blastRadius() * 1.25;
      const burning = (o) => sim.blasts.some((b) => Math.hypot(b.x - o.x, b.y - o.y) < b.R + 12);
      const worth = (x, y) => sim.orbs.reduce((s, o) => (o.birth > 0 || Math.hypot(o.x - x, o.y - y) > R + 10 || burning(o) ? s : s + (o.kind === 'water' ? -4 : 1)), 0);
      const best = sim.orbs.filter((o) => o.kind !== 'water' && o.birth <= 0).map((o) => [worth(o.x, o.y), o]).sort((a, b) => b[0] - a[0])[0]?.[1] ?? { x: 0, y: 0 };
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
    // A page that fails to start is reported at once instead of after every wait has run out.
    await page.waitForFunction(() => window.__pn?.sim, null, { timeout: 8000 }).catch(() => { throw new Error(`The game did not start:\n${errors.join('\n').slice(0, 1500)}`); });
    await fn(page, browser);
    if (errors.length) throw new Error(`Page errors:\n${errors.join('\n')}`);
  } finally {
    await browser.close();
    await server.close();
  }
}
