// The pin bed: a coarse grid of springs joined to their neighbours. Blasts push it, the
// push travels, and the renderer reads heights from it. No DOM, no GL.
const CHANNELS = 4; // height, lettering, warmth, unused

export class Wave {
  constructor(cell = 7) {
    this.cell = cell;
    this.w = 0;
    this.h = 0;
  }

  // Covers a rectangle of the world plus one cell all round.
  cover(x0, y0, x1, y1) {
    const { cell } = this;
    const w = Math.ceil((x1 - x0) / cell) + 3;
    const h = Math.ceil((y1 - y0) / cell) + 3;
    this.x = x0 - cell;
    this.y = y0 - cell;
    if (w === this.w && h === this.h) return false;
    this.w = w;
    this.h = h;
    const n = w * h;
    this.height = new Float32Array(n);
    this.speed = new Float32Array(n);
    this.force = new Float32Array(n);
    this.press = new Float32Array(n);
    this.letter = new Float32Array(n); // wanted lettering, 0..1
    this.ink = new Float32Array(n); // lettering as shown, eased
    this.out = new Float32Array(n * CHANNELS);
    return true;
  }

  clear() {
    for (const a of ['height', 'speed', 'press', 'letter', 'ink']) this[a].fill(0);
  }

  // Calls fn(index, distance) for every cell centre within r.
  each(x, y, r, fn) {
    const { cell, w, h } = this;
    const cx = (x - this.x) / cell;
    const cy = (y - this.y) / cell;
    const cr = r / cell;
    const i1 = Math.min(w - 1, Math.ceil(cx + cr));
    const j1 = Math.min(h - 1, Math.ceil(cy + cr));
    for (let j = Math.max(0, Math.floor(cy - cr)); j <= j1; j++) {
      for (let i = Math.max(0, Math.floor(cx - cr)); i <= i1; i++) {
        const d = Math.hypot(i - cx, j - cy);
        if (d <= cr) fn(j * w + i, d * cell);
      }
    }
  }

  // A sudden shove: down in the middle, up around the rim.
  kick(x, y, r, power) {
    this.each(x, y, r * 1.5, (k, d) => {
      const q = d / r;
      this.speed[k] += power * (q < 0.75 ? -1 : Math.sin(((q - 0.75) / 0.75) * Math.PI) * 1.5);
    });
  }

  // Held down for this step only.
  hold(x, y, r, depth) {
    this.each(x, y, r, (k, d) => {
      const q = 1 - d / r;
      const p = depth * Math.min(1, q * 3.2);
      if (p > this.press[k]) this.press[k] = p;
    });
  }

  step(dt, calm = false) {
    const { w, h, height: H, speed: V, press, letter, ink, force } = this;
    // Enough sub-steps to keep the travelling wave stable however long the frame was.
    const n = Math.max(2, Math.ceil(Math.min(dt, 0.05) * 130));
    const t = Math.min(dt, 0.05) / n;
    const spread = ((calm ? 190 : 330) / this.cell) ** 2;
    const damp = Math.exp(-(calm ? 5.2 : 2.9) * t);
    for (let s = 0; s < n; s++) {
      for (let j = 0; j < h; j++) {
        const up = j > 0 ? -w : 0;
        const down = j < h - 1 ? w : 0;
        for (let i = 0, k = j * w; i < w; i++, k++) {
          const c = H[k];
          const around = H[k + up] + H[k + down] + H[i > 0 ? k - 1 : k] + H[i < w - 1 ? k + 1 : k] - 4 * c;
          const rest = ink[k] * 8 - press[k];
          force[k] = around * spread - (c - rest) * (press[k] > 0 ? 620 : 46);
        }
      }
      for (let k = 0; k < V.length; k++) {
        V[k] = (V[k] + force[k] * t) * (press[k] > 0 ? 0.9 : damp);
        H[k] = Math.max(-9, Math.min(30, H[k] + V[k] * t));
      }
    }
    const ease = 1 - Math.exp(-13 * dt);
    const { out } = this;
    for (let k = 0, o = 0; k < V.length; k++, o += CHANNELS) {
      ink[k] += (letter[k] - ink[k]) * ease;
      if (ink[k] < 0.002) ink[k] = 0;
      out[o] = H[k];
      out[o + 1] = ink[k];
      press[k] = 0;
    }
  }
}
