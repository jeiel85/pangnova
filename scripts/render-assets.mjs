// Draws the launcher icon, splash icon and Play graphics from one vector source.
import { mkdirSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const font = (s) => readFileSync(`node_modules/@fontsource/black-han-sans/files/black-han-sans-${s}-400-normal.woff2`).toString('base64');
const fontCss = ['latin', 'korean'].map((s) => `@font-face{font-family:B${s};src:url(data:font/woff2;base64,${font(s)})}`).join('');
const spikes = (n, r1, r2, off = 0) => Array.from({ length: n * 2 }, (_, i) => {
  const a = (i * Math.PI) / n + off;
  const r = i % 2 ? r2 : r1;
  return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
}).join(' ');
const burst = (x, y, r, c, off = 0) => `<g transform="translate(${x} ${y})"><polygon points="${spikes(13, r, r * 0.74, off)}" fill="${c}" stroke="#140a24" stroke-width="${r * 0.07}" stroke-linejoin="round"/><polygon points="${spikes(13, r * 0.56, r * 0.4, off)}" fill="#fff" opacity=".5"/></g>`;
const orb = (x, y, r, c, lx = 0, ly = 0) => `<g transform="translate(${x} ${y}) scale(${r / 100})"><circle r="100" fill="${c}" stroke="#140a24" stroke-width="16"/><path d="M-60 62A86 86 0 0 0 84 18 90 90 0 0 1-60 62z" fill="#140a24" opacity=".25"/><ellipse cx="-42" cy="-56" rx="20" ry="13" fill="#fff" opacity=".85"/>${[-34, 34].map((ex) => `<circle cx="${ex}" cy="2" r="33" fill="#fff"/><circle cx="${ex + lx}" cy="${2 + ly}" r="18" fill="#140a24"/>`).join('')}</g>`;
const dots = (w, h, step, c) => {
  let s = '';
  for (let y = 0, j = 0; y < h + step; y += step * 0.866, j++) for (let x = (j % 2) * step * 0.5; x < w + step; x += step) s += `<circle cx="${x}" cy="${y}" r="${(step * (0.1 + 0.26 * (y / h))).toFixed(1)}"/>`;
  return `<g fill="${c}">${s}</g>`;
};
const CORAL = '#ff4d6d';
const LEMON = '#ffe14a';
const hero = `${burst(0, 0, 100, LEMON)}${orb(0, 0, 42, CORAL, 6, -8)}`;
const bg = (w, h, step) => `<rect width="${w}" height="${h}" fill="#241250"/>${dots(w, h, step, '#4a2f9e')}`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const title = (word, size, family) => `<text x="0" y="0" font-family="${family}" font-size="${size}" fill="${LEMON}" stroke="#140a24" stroke-width="${size * 0.16}" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${word}</text>`;
const feature = (word, sub, size, family, subSize = 46, subX = 512) => svg(1024, 500, `${bg(1024, 500, 34)}
  ${burst(70, 90, 130, '#29b8ff', 0.2)}${burst(960, 420, 170, CORAL, 0.1)}${burst(930, 70, 120, '#2fd98a')}${burst(90, 430, 150, '#ff8a1f', 0.3)}${burst(250, 480, 100, '#b46bff')}${burst(760, 30, 80, '#ff8a1f')}
  ${orb(215, 118, 34, CORAL, -4, 12)}${orb(812, 385, 38, '#2fd98a', 12, 4)}${orb(842, 180, 28, '#29b8ff', 8, -10)}${orb(166, 300, 30, '#b46bff', -10, 8)}
  <g transform="translate(512 292) rotate(-5)">${title(word, size, family)}</g>
  <text x="${subX}" y="408" font-family="${family},Blatin" font-size="${subSize}" fill="#fffaf0" stroke="#140a24" stroke-width="10" stroke-linejoin="round" paint-order="stroke" text-anchor="middle">${sub}</text>`);

const res = 'android/app/src/main/res';
const jobs = [
  ['store/icon-512.png', 512, 512, svg(512, 512, `${bg(512, 512, 44)}<g transform="translate(256 256) scale(2.15)">${hero}</g>`)],
  ['store/feature-ko.png', 1024, 500, feature('팡노바', '터뜨리고, 이어서, 싹쓸이', 230, 'Bkorean')],
  ['store/feature-en.png', 1024, 500, feature('PANGNOVA', 'Blast. Keep it alive. Clear it all.', 150, 'Blatin', 34, 485)],
];
// Adaptive layers are 108dp with the visible safe zone in the middle 66dp.
for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const s = 108 * k;
  const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 432 432">${body}</svg>`;
  jobs.push([`${res}/mipmap-${d}/ic_launcher_foreground.png`, s, s, wrap(`<g transform="translate(216 216) scale(1.3)">${hero}</g>`)]);
  jobs.push([`${res}/mipmap-${d}/ic_launcher_background.png`, s, s, wrap(bg(432, 432, 36))]);
  jobs.push([`${res}/mipmap-${d}/ic_launcher_monochrome.png`, s, s, wrap(`<g transform="translate(216 216) scale(1.3)"><path fill-rule="evenodd" d="M${spikes(13, 100, 74).replaceAll(' ', 'L')}ZM-42 0a42 42 0 1 0 84 0a42 42 0 1 0-84 0Z"/><circle cx="-15" r="13"/><circle cx="15" r="13"/></g>`)]);
}

// Template icons and full-screen splash bitmaps are replaced by the layers above.
for (const dir of readdirSync(res)) {
  if (/^drawable-(land|port)-/.test(dir)) rmSync(`${res}/${dir}`, { recursive: true });
  for (const f of ['ic_launcher.png', 'ic_launcher_round.png']) if (dir.startsWith('mipmap-') && !dir.includes('anydpi')) rmSync(`${res}/${dir}/${f}`, { force: true });
}
for (const f of ['drawable/splash.png', 'drawable/ic_launcher_background.xml', 'drawable-v24/ic_launcher_foreground.xml', 'values/ic_launcher_background.xml']) rmSync(`${res}/${f}`, { force: true });

mkdirSync('store', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [path, width, height, body] of jobs) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>${fontCss}body{margin:0;background:transparent}svg{display:block}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path, omitBackground: !path.startsWith('store/') });
}
await browser.close();
console.log(`${jobs.length} images written`);
