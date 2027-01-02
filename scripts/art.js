// Runs in the page: sets up a still of the game with its own renderer, for icons and banners.
import { Renderer } from '../src/view/renderer.js';
import { SHAPE } from '../src/view/shaders/fx.js';
import { Stage } from '../src/view/stage.js';
import { THEME_LOOK } from '../src/view/themes.js';

let renderer;
const LIFT = 3.5; // how far Stage.orb() draws an orb above its spot, and how much larger
const SWELL = 1.08;

// o: { w, h (pixels), span (world units across), theme, stuff, lines, orbs, blasts, kicks, parts, settle }
// Coordinates are world units from the middle of the picture.
export function still(o) {
  const canvas = document.createElement('canvas');
  renderer ??= new Renderer(canvas);
  const R = renderer;
  R.resize(o.w, o.h);
  const W = o.span;
  const H = (o.span * o.h) / o.w;
  const at = (p) => ({ ...p, x: p.x + W / 2, y: p.y + H / 2 });
  const stage = new Stage();
  stage.look = THEME_LOOK[o.theme ?? 'night'];
  stage.stuff = o.stuff ?? 'jelly';
  stage.time = o.time ?? 3;
  stage.wave.cover(0, 0, W, H);
  const orbs = (o.orbs ?? []).map((p) => ({ kind: 'normal', vx: 0, vy: 0, hp: 1, maxHp: 1, birth: -1, ...at(p) }));
  const blasts = (o.blasts ?? []).map((p) => ({ t: 0.3, hold: 0.7, R: p.r, from: { link: 1 }, ...at(p) }));
  // Behind the front icon layer the orb leaves only its shadow.
  if (o.behind) for (const p of orbs) p.r *= 0.9;
  const sim = { w: W, h: H, orbs, blasts: [], shards: [], boss: null, fever: 0, phase: 'rest', spec: { twists: [] } };
  stage.say((o.lines ?? []).map(at));
  for (let i = 0; i < 90; i++) stage.update(1 / 90, sim);
  for (const k of o.kicks ?? []) { const p = at(k); stage.wave.kick(p.x, p.y, k.r, k.power); }
  for (let i = 0; i < (o.settle ?? 8); i++) stage.wave.step(1 / 90, false);
  sim.blasts = blasts;
  for (let i = 0; i < 6; i++) { for (const b of blasts) stage.wave.hold(b.x, b.y, b.r, 6); stage.wave.step(1 / 90, false); }
  orbs.forEach((orb, i) => Object.assign(stage.bodies.of(orb), { ox: 0, oy: 0, blink: 1, phase: 0.3, s: 0, gx: 0, gy: 0, fear: 0, ...o.orbs[i].body }));
  for (const p of o.parts ?? []) stage.parts.push({ z: 6, life: 1, max: 1.6, aspect: 1, rot: 0, seed: 0.4, color: stage.look.candy[p.hue], ...at(p), shape: SHAPE[p.shape] });
  const out = 60; // the rail stays out of the picture
  const frame = stage.compose(R, sim, { world: [0, 0, W, H], frame: [-out, -out, W + out, H + out], gauge: null });
  if (o.behind) R.orbs.count = 0;
  R.draw({ x: 0, y: 0, w: o.w, h: o.h }, frame);
  const c = document.createElement('canvas');
  c.width = o.w;
  c.height = o.h;
  c.getContext('2d').drawImage(R.canvas, 0, 0);
  return c;
}

// Leaves only the first orb of a still() picture: the splash icon and the front icon layer.
export function cutOrb(canvas, { span, orbs: [o] }) {
  const k = canvas.width / span;
  const g = canvas.getContext('2d');
  g.globalCompositeOperation = 'destination-in';
  g.beginPath();
  g.arc(canvas.width / 2 + o.x * k, canvas.height / 2 + (o.y - LIFT) * k, o.r * SWELL * k - 1, 0, 7);
  g.fill();
}

// The icon in one colour, for themed launchers.
export function emblem(size, span) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const k = size / span;
  g.setTransform(k, 0, 0, k, size / 2, size / 2);
  const disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const flower = (r) => { for (let i = 0; i < 5; i++) { const a = ((i * 72 - 90) * Math.PI) / 180; disc(27 * Math.cos(a), 27 * Math.sin(a), r); } disc(0, 0, 28); };
  flower(25);
  g.globalCompositeOperation = 'destination-out';
  flower(20.5);
  g.globalCompositeOperation = 'source-over';
  disc(0, -2, 30);
  g.globalCompositeOperation = 'destination-out';
  for (const x of [-9.5, 9.5]) { g.beginPath(); g.ellipse(x, -4, 4.6, 6.8, 0, 0, 7); g.fill(); }
  g.beginPath();
  g.ellipse(0, 6.5, 2.9, 3.9, 0, 0, 7);
  g.fill();
  return c;
}
