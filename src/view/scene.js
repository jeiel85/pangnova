// View facade for the main screen: fits the playfield to the window and feeds the Stage
// that is on it to the Renderer.
import { Renderer } from './renderer.js';
import { MADE_OF, Stage } from './stage.js';
import { THEME_LOOK } from './themes.js';

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.stage = new Stage();
    this.stage.look = THEME_LOOK.night;
    this.view = { scale: 1, x: 0, y: 0, dpr: 1 };
    this.quality = 1;
    this.rail = 1;
  }

  get heat() { return this.stage.heat; }

  set calm(v) { this.stage.calm = v; }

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
    this.stage.stuff = MADE_OF[sim?.spec?.twist] ?? 'jelly';
  }

  say(lines) { this.stage.say(lines); }

  consume(e, sim) { this.stage.consume(e, sim); }

  update(dt, sim) { this.stage.update(dt, sim); }

  render(sim) {
    const { renderer: R, world, frame } = this;
    if (R.lost || !sim || !world) return;
    const gauge = this.rail ? [sim.fever > 0 ? 1 : Math.min(1, sim.charge / sim.chargeNeed), sim.fever > 0 ? 1 : 0, 3.2, 16] : null;
    const s = this.stage.compose(R, sim, { world, frame, gauge });
    R.draw({ x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }, s);
  }
}
