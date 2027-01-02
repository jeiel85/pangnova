// Draws the launcher icon, the splash icon, the Play graphics and the page banner with the
// game's own renderer. Usage: node scripts/render-assets.mjs [part of a file name]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { withGame } from './browser.mjs';

const only = process.argv[2] ?? '';
const res = 'android/app/src/main/res';

// ---- icon: an orb that has just seen the blast, and five blasts that joined into one skin ----
const petals = (d, r, colors) => colors.map((color, i) => {
  const a = ((i * 360) / colors.length - 90) * (Math.PI / 180);
  return { x: d * Math.cos(a), y: d * Math.sin(a), r, color, t: 0.14 };
});
const ORB = { x: 0, y: 1, r: 29, color: 0, body: { gx: 0, gy: -0.15, fear: 0.75 } };
const icon = (span, orbs) => ({ span, orbs, blasts: petals(27, 25, [1, 2, 3, 4, 2]), kicks: [{ x: 0, y: 0, r: 56, power: 330 }], settle: 36 });
// Adaptive layers are 108 dp with the middle 72 dp on show; the whole flower has to fit there.
const LAYER = 162;
const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

// ---- banner: the name in lit pins with a chain going off round it ----
const orb = (x, y, r, color, gx, gy, fear = 0, more = {}) => ({ x, y, r, color, body: { gx, gy, fear, s: 0.06, angle: Math.atan2(gy, gx) }, ...more });
const scrap = (shape, x, y, size, hue, rot, aspect = 1, z = 12) => ({ shape, x, y, size, hue, rot, aspect, z });
const banner = (lines) => ({
  span: 640,
  lines,
  blasts: [
    { x: 262, y: 92, r: 62, color: 3 }, { x: 196, y: 138, r: 46, color: 4 }, { x: 318, y: 30, r: 48, color: 2 }, { x: 288, y: 150, r: 50, color: 1 },
    { x: -276, y: -104, r: 54, color: 0 }, { x: -216, y: -146, r: 42, color: 1 }, { x: -322, y: -44, r: 42, color: 4 },
  ],
  kicks: [{ x: 282, y: 100, r: 72, power: 190 }, { x: -296, y: -110, r: 68, power: 190 }],
  settle: 1,
  orbs: [
    orb(-262, 96, 24, 3, -0.1, -0.9, 0.5), orb(-196, 128, 20, 2, -0.3, -0.8, 0.2), orb(-300, 138, 19, 0, 0.2, -0.9, 0.2),
    orb(118, 130, 24, 0, 0.95, -0.1, 0.8), orb(66, 142, 18, 1, 0.9, -0.1, 0.4), orb(-96, 142, 19, 4, 0.6, 0, 0),
    orb(262, -118, 24, 4, 0.1, 0.95, 0.6), orb(208, -138, 18, 2, 0.3, 0.9, 0.3), orb(310, -92, 17, 1, 0, 0.9, 0.6),
    orb(-130, -142, 19, 3, -0.95, 0.1, 0.8), orb(-20, 130, 17, 0, 0.8, 0, 0, { kind: 'gold' }), orb(-68, -140, 15, 2, -0.9, 0.1, 0.4),
    orb(130, -128, 17, 0, 0.5, 0.8, 0, { kind: 'bomb' }),
  ],
  parts: [
    scrap('shred', 190, 92, 15, 3, 0.6, 0.5), scrap('shred', 214, 62, 12, 4, 2.2, 0.5), scrap('drop', 204, 40, 6, 3, 0), scrap('drop', 142, 108, 5, 4, 0),
    scrap('shred', 240, 20, 13, 2, 1.1, 0.5), scrap('drop', 226, -4, 6, 2, 0), scrap('drop', 278, -34, 5, 2, 0), scrap('shred', 302, -42, 11, 1, 2.9, 0.5),
    scrap('shred', -168, -84, 14, 0, 0.3, 0.5), scrap('drop', -232, -62, 6, 0, 0), scrap('drop', -146, -104, 5, 1, 0), scrap('shred', -244, -22, 12, 4, 1.9, 0.5),
    scrap('drop', -222, 6, 5, 4, 0), scrap('drop', -290, 22, 6, 4, 0), scrap('shred', -300, 52, 10, 0, 2.5, 0.5),
  ],
});
const KO = [{ text: '팡노바', x: 0, y: -4, width: 440, height: 158 }];
const EN = [{ text: 'PANG', x: 0, y: -48, width: 330, height: 84 }, { text: 'NOVA', x: 0, y: 52, width: 330, height: 84 }];

// The same banner pulled apart to fit another shape of picture.
const stretch = (o, kx, ky) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) && k !== 'lines' ? v.map((p) => ({ ...p, x: p.x * kx, y: p.y * ky })) : v]));
const tall = banner([{ ...KO[0], width: 372, height: 150 }]);
tall.parts = tall.parts.filter((p) => Math.abs(p.y) > 62); // nothing in front of the name
// One orb of each make, for the page.
const MAKES = ['jelly', 'metal', 'marble', 'rubber', 'night', 'powder'];
const make = (stuff, i) => ({
  span: 92, stuff, orbs: [orb(0, 1, 26, [0, 1, 3, 2, 4, 1][i], -0.1, -0.1, 0, stuff === 'metal' ? { vx: 130, vy: -60 } : {})],
  blasts: stuff === 'night' ? [{ x: 44, y: 38, r: 22, color: 3 }] : [], kicks: [{ x: 0, y: 0, r: 34, power: 220 }], settle: 14,
});

const jobs = [
  ['store/icon-512.png', 512, 512, icon(118, [ORB])],
  ['docs/icon.webp', 256, 256, icon(118, [ORB])],
  ['store/feature-ko.png', 1024, 500, banner(KO)],
  ['store/feature-en.png', 1024, 500, banner(EN)],
  ['docs/og.jpg', 1200, 630, { ...banner(KO), span: 620 }],
  ['docs/hero-wide.webp', 2400, 1000, { ...stretch(banner(KO), 1.42, 1.25), span: 900 }],
  ['docs/hero-tall.webp', 1080, 1180, { ...stretch(tall, 0.66, 1.42), span: 430 }],
  ...MAKES.map((stuff, i) => [`docs/orb-${stuff}.webp`, 320, 320, make(stuff, i)]),
];
for (const [d, k] of Object.entries(DENSITY)) {
  const size = 108 * k;
  jobs.push([`${res}/mipmap-${d}/ic_launcher_background.png`, size, size, icon(LAYER, [ORB]), 'behind']);
  jobs.push([`${res}/mipmap-${d}/ic_launcher_foreground.png`, size, size, icon(LAYER, [ORB]), 'orb']);
  jobs.push([`${res}/mipmap-${d}/ic_launcher_monochrome.png`, size, size, null, 'mono']);
}

await withGame({ width: 300, height: 300, port: 8361 }, async (page) => {
  for (const [path, w, h, scene, cut] of jobs) {
    if (!path.includes(only)) continue;
    const url = await page.evaluate(async ([path, w, h, scene, cut]) => {
      const { still, cutOrb, emblem } = await import('/scripts/art.js');
      // Drawn large and scaled down once, so edges come out clean at every size.
      const up = Math.max(1, Math.min(4, Math.round(1728 / w)));
      const big = cut === 'mono' ? emblem(w * up, 162) : still({ ...scene, w: w * up, h: h * up, behind: cut === 'behind' });
      if (cut === 'orb') cutOrb(big, scene);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(big, 0, 0, w, h);
      return c.toDataURL({ png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' }[path.split('.').pop()], 0.9);
    }, [path, w, h, scene, cut]);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
    console.log(path);
  }
});
