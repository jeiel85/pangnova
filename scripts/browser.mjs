// Shared helper for scripts that need the game in a real browser (dev server + installed Chrome).
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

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
