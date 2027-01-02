// How each orb is holding itself: wobble, shove, gaze, blinking. Looks only — the rules
// never read any of this.
const TAU = Math.PI * 2;

class Body {
  constructor() {
    this.phase = Math.random();
    this.ox = 0; this.oy = 0; this.vx = 0; this.vy = 0; // pushed off its spot
    this.s = 0; this.sv = 0; this.angle = Math.random() * TAU; // squash along `angle`
    this.gx = 0; this.gy = 0; this.fear = 0;
    this.blink = 1 + Math.random() * 4;
    this.hurt = 0;
  }
}

export class Bodies {
  constructor() { this.map = new WeakMap(); }

  of(o) {
    let b = this.map.get(o);
    if (!b) this.map.set(o, (b = new Body()));
    return b;
  }

  // Air from a blast: everything nearby is flattened and thrown a little way out.
  shove(orbs, x, y, r, power) {
    for (const o of orbs) {
      const dx = o.x - x;
      const dy = o.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > r) continue;
      const k = (1 - d / r) ** 1.5 * power;
      const b = this.of(o);
      b.vx += (dx / d) * k;
      b.vy += (dy / d) * k;
      b.angle = Math.atan2(dy, dx);
      b.sv -= k * 0.055;
    }
  }

  update(dt, sim, stiff) {
    const watch = sim.blasts[sim.blasts.length - 1];
    const spring = stiff ? 420 : 210;
    const loss = Math.exp(-(stiff ? 15 : 7.5) * dt);
    const t = Math.min(dt, 1 / 30);
    for (const o of sim.orbs) {
      const b = this.of(o);
      b.vx = (b.vx - b.ox * 150 * t) * Math.exp(-10 * t);
      b.vy = (b.vy - b.oy * 150 * t) * Math.exp(-10 * t);
      b.ox += b.vx * t;
      b.oy += b.vy * t;
      b.sv = (b.sv - b.s * spring * t) * loss;
      b.s = Math.max(-0.26, Math.min(0.34, b.s + b.sv * t));
      b.hurt = Math.max(0, b.hurt - dt * 5);
      let gx = o.vx * 0.012;
      let gy = o.vy * 0.012;
      let fear = 0;
      if (watch) {
        const dx = watch.x - o.x;
        const dy = watch.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        gx = dx / d;
        gy = dy / d;
        fear = Math.max(0, 1 - d / 190);
      }
      const m = Math.hypot(gx, gy);
      if (m > 1) { gx /= m; gy /= m; }
      const e = 1 - Math.exp(-12 * dt);
      b.gx += (gx - b.gx) * e;
      b.gy += (gy - b.gy) * e;
      b.fear += (fear - b.fear) * e;
      b.blink -= dt;
      if (b.blink < -0.13) b.blink = 1.5 + Math.random() * 5;
    }
  }
}
