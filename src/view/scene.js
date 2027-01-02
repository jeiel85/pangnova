// View facade: fits the playfield to the window, feeds the Stage that is on it to the
// Renderer, and draws the small scenes that live inside menus.
import { Renderer } from './renderer.js';
import { SHAPE } from './shaders/fx.js';
import { MADE_OF, Stage } from './stage.js';
import { THEME_LOOK } from './themes.js';

const LAMP = [1, 0.62, 0.16];
const CLOCK = [0.62, 0.72, 1];
const LATE = [1, 0.16, 0.26];

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.stage = new Stage();
    this.stage.look = THEME_LOOK.night;
    this.view = { scale: 1, x: 0, y: 0, dpr: 1 };
    this.quality = 1;
    this.windows = []; // [{ demo, el }]: menu elements with a live scene behind them
    this.knock = 0;
  }

  get heat() { return this.stage.heat; }

  get chain() { return this.stage.chain; }

  get stuff() { return this.stage.stuff; }

  set calm(v) { this.stage.calm = v; }

  set dim(v) { this.stage.dimTo = v; }

  setTheme(id) { this.stage.look = THEME_LOOK[id]; }

  // `field` is the CSS-pixel rectangle the world must fit into.
  layout(field, world) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1) * this.quality;
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    this.renderer.resize(w, h);
    const scale = Math.min(field.w / world.w, field.h / world.h) * dpr;
    const x = field.x * dpr + (field.w * dpr - world.w * scale) / 2;
    const y = field.y * dpr + (field.h * dpr - world.h * scale) / 2;
    this.view = { dpr, scale, x, y };
    this.world = [-x / scale, -y / scale, w / scale, h / scale];
    this.frame = [0, 0, world.w, world.h];
    const [wx, wy, ww, wh] = this.world;
    this.stage.wave.cover(wx, wy, wx + ww, wy + wh);
  }

  toWorld(cx, cy) {
    const { dpr, scale, x, y } = this.view;
    return { x: (cx * dpr - x) / scale, y: (cy * dpr - y) / scale };
  }

  reset(sim) {
    this.stage.reset();
    this.stage.stuff = MADE_OF[sim.spec.twists.find((t) => MADE_OF[t])] ?? 'jelly';
  }

  say(lines) { this.stage.say(lines); }

  // Something unseen runs under the pins; keeps a waiting screen alive.
  ripple(sim) {
    if (!this.stage.calm) this.stage.wave.kick(Math.random() * sim.w, Math.random() * sim.h, 90 + Math.random() * 50, 150);
  }

  consume(e, sim) { this.stage.consume(e, sim); }

  update(dt, sim) { this.stage.update(dt, sim); }

  // Runs on real time, so menus and a paused game still fade and play.
  tick(real) {
    const { stage } = this;
    stage.dim += (stage.dimTo - stage.dim) * (1 - Math.exp(-9 * real));
    this.knock = Math.max(0, this.knock - real * 3.6);
    for (const w of this.windows) w.demo.update(real);
  }

  // ui: { dial: { x, y, r, part, hot, late }, lamps: { x, y, r, n, full, part, hot } } in CSS pixels
  drawUi(ui) {
    const { dpr, scale } = this.view;
    const k = dpr / scale;
    const { top } = this.renderer;
    const { fx } = this.stage;
    if (ui.dial) {
      const { dial } = ui;
      const p = this.toWorld(dial.x, dial.y);
      const beat = dial.late ? 1 + 0.045 * Math.max(0, Math.sin(this.stage.time * 12)) : 1;
      const r = dial.r * k * 1.25 * beat;
      fx(top, SHAPE.dial, p.x, p.y, r, r, 0, dial.hot ? LAMP : dial.late ? LATE : CLOCK, 1, dial.part, 0);
    }
    if (ui.lamps) {
      const { lamps } = ui;
      const gap = lamps.r * 2.5;
      const shake = Math.sin(this.knock * 30) * this.knock * lamps.r * 0.5;
      for (let i = 0; i < lamps.n; i++) {
        const p = this.toWorld(lamps.x + (i - (lamps.n - 1) / 2) * gap + shake, lamps.y);
        const fill = lamps.hot || i < lamps.full ? 1 : i === lamps.full ? lamps.part : 0;
        const r = lamps.r * k * (i < lamps.full || lamps.hot ? 1.06 : 0.96);
        if (fill === 1) fx(top, SHAPE.glow, p.x, p.y, r * 2.5, r * 2.5, 0, LAMP, 0.85, 0, 0);
        fx(top, SHAPE.lamp, p.x, p.y, r, r, 0, LAMP, 1, fill, lamps.hot ? 0.5 + 0.5 * Math.sin(this.stage.time * 22 + i * 2) : 0);
      }
    }
  }

  render(sim, ui = {}) {
    const { renderer: R, world, frame } = this;
    if (R.lost || !sim || !world) return;
    const gauge = [sim.fever > 0 ? 1 : Math.min(1, sim.charge / sim.chargeNeed), sim.fever > 0 ? 1 : 0, 3.2, 16];
    this.drawUi(ui);
    const s = this.stage.compose(R, sim, { world, frame, gauge });
    R.draw({ x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }, s);
    for (const { demo, el } of this.windows) {
      const b = el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > window.innerHeight) continue;
      const { dpr } = this.view;
      this.small(demo, { x: Math.round(b.left * dpr), y: Math.round(b.top * dpr), w: Math.round(b.width * dpr), h: Math.round(b.height * dpr) });
    }
  }

  small(demo, box) {
    demo.stage.calm = this.stage.calm;
    const { w, h } = demo.sim;
    const out = 40; // the rail stays out of the picture
    const s = demo.stage.compose(this.renderer, demo.sim, { world: [0, 0, w, h], frame: [-out, -out, w + out, h + out], gauge: null });
    this.renderer.draw(box, s);
  }

  // One small scene as a picture, for menus that scroll.
  picture(demo, size) {
    const px = Math.min(size, this.canvas.width, this.canvas.height);
    this.small(demo, { x: 0, y: 0, w: px, h: px });
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    c.getContext('2d').drawImage(this.canvas, 0, 0, px, px, 0, 0, px, px);
    return c;
  }
}
