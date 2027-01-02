// Owns the GL objects and turns one Stage into pixels. Passes, in order: blast light into a
// small target, pins, shadows, the blast film, orbs, debris, the rail.
import { Batch, Target, program, smooth } from './gl.js';
import { RANGE } from './shaders/common.js';
import { LIGHT_FS, LIGHT_VS } from './shaders/light.js';
import { BED_FS, BED_VS, FLOOR_FS, FLOOR_VS } from './shaders/floor.js';
import { FILM_FS, FILM_VS } from './shaders/film.js';
import { ORB_FS, ORB_VS } from './shaders/orb.js';
import { FX_FS, FX_VS } from './shaders/fx.js';
import { FRAME_FS, FRAME_VS } from './shaders/frame.js';

export const PITCH = 7;
const LIGHT_STEP = 5; // screen pixels per light texel

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.lights = new Batch([4, 4], 320);
    this.under = new Batch([4, 4, 4, 1], 900);
    this.orbs = new Batch([4, 4, 4, 4, 4], 420);
    this.over = new Batch([4, 4, 4, 1], 1500);
    this.top = new Batch([4, 4, 4, 1], 16);
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.init(); this.lost = false; });
    this.init();
  }

  init() {
    const { gl } = this;
    const half = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.plain = gl.createVertexArray();
    gl.bindVertexArray(this.plain);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const b of [this.lights, this.under, this.orbs, this.over, this.top]) b.init(gl, this.quad);
    this.p = {
      light: program(gl, LIGHT_VS, LIGHT_FS),
      bed: program(gl, BED_VS, BED_FS),
      floor: program(gl, FLOOR_VS, FLOOR_FS),
      film: program(gl, FILM_VS, FILM_FS),
      orb: program(gl, ORB_VS, ORB_FS),
      fx: program(gl, FX_VS, FX_FS),
      frame: program(gl, FRAME_VS, FRAME_FS),
    };
    this.targets = new Map(); // one light target per size: the main view and the card windows
    this.half = half;
    this.waves = new Map(); // one height texture per grid size
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  }

  resize(w, h) {
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  waveTexture(wave) {
    const { gl } = this;
    const key = `${wave.w}x${wave.h}`;
    let tex = this.waves.get(key);
    if (!tex) {
      if (this.waves.size > 5) { for (const old of this.waves.values()) gl.deleteTexture(old); this.waves.clear(); }
      tex = gl.createTexture();
      this.waves.set(key, tex);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, wave.w, wave.h);
      smooth(gl);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wave.w, wave.h, gl.RGBA, gl.FLOAT, wave.out);
    return tex;
  }

  lightTarget(w, h) {
    const key = `${w}x${h}`;
    let t = this.targets.get(key);
    if (!t) {
      // Sizes only change with the window or the quality; drop what is left from before.
      if (this.targets.size > 5) { for (const old of this.targets.values()) old.free(); this.targets.clear(); }
      this.targets.set(key, (t = new Target(this.gl, this.half)));
      t.size(w, h);
    }
    return t;
  }

  use(p, s, view) {
    const { gl } = this;
    const { at } = p;
    gl.useProgram(p.prog);
    gl.uniform4f(at.uView, ...view);
    gl.uniform4f(at.uRect, ...s.rect);
    gl.uniform4f(at.uGrid, ...s.grid);
    gl.uniform1i(at.uLight, 0);
    gl.uniform1i(at.uWave, 1);
    gl.uniform1f(at.uTime, s.time);
    gl.uniform3f(at.uAmb, ...s.amb);
    gl.uniform3f(at.uKey, ...s.key);
    gl.uniform2f(at.uBody, ...s.body);
    gl.uniform3f(at.uGap, ...s.gap);
    gl.uniform3f(at.uPinA, ...s.pin);
    gl.uniform4f(at.uFrame, ...s.frame);
    return at;
  }

  // `box`: the part of the canvas to fill, in pixels from the top left.
  // `s`: everything the Stage worked out for this frame.
  draw(box, s) {
    const { gl, p } = this;
    if (this.lost) return;
    const [vx, vy, vw, vh] = s.world; // visible world rectangle
    const flat = [2 / vw, -2 / vh, -1 - (vx * 2) / vw, 1 + (vy * 2) / vh];
    const z = s.zoom;
    const cx = vx + vw / 2 - s.shake[0];
    const cy = vy + vh / 2 - s.shake[1];
    const view = [(2 * z) / vw, (-2 * z) / vh, (-2 * z * cx) / vw, (2 * z * cy) / vh];

    gl.activeTexture(gl.TEXTURE1);
    this.waveTexture(s.wave);
    gl.activeTexture(gl.TEXTURE0);

    // 1. light
    const target = this.lightTarget(Math.ceil(box.w / LIGHT_STEP), Math.ceil(box.h / LIGHT_STEP));
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.viewport(0, 0, target.w, target.h);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (this.lights.count) {
      gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.use(p.light, s, flat);
      this.lights.draw();
      gl.blendEquation(gl.FUNC_ADD);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const y = this.canvas.height - box.y - box.h;
    gl.viewport(box.x, y, box.w, box.h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(box.x, y, box.w, box.h);

    // 2. what lies under the pins, then the pins
    let at = this.use(p.bed, s, view);
    gl.uniform1f(at.uGlow, s.glow);
    gl.bindVertexArray(this.plain);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
    const cols = Math.ceil(vw / PITCH) + 4;
    const rows = Math.ceil(vh / (PITCH * 0.866)) + 8;
    const px = Math.floor(vx / PITCH - 1.5) * PITCH;
    const py = Math.floor(vy / (PITCH * 1.732) - 1) * PITCH * 1.732;
    at = this.use(p.floor, s, view);
    gl.uniform4f(at.uPins, px, py, PITCH, cols);
    gl.uniform3f(at.uPinB, ...s.letter);
    gl.uniform1f(at.uOpen, s.open);
    gl.uniform1f(at.uInk, s.ink);
    gl.uniform1f(at.uGlow, s.glow);
    gl.bindVertexArray(this.plain);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cols * rows);

    // 3. shadows and what lies on the floor
    if (this.under.count) { this.use(p.fx, s, view); this.under.draw(); }

    // 4. film over the joined blasts
    if (s.film) {
      at = this.use(p.film, s, view);
      gl.uniform2f(at.uTexel, 1 / target.w, 1 / target.h);
      gl.uniform1f(at.uHaze, s.haze);
      gl.uniform1f(at.uLip, s.lip);
      gl.bindVertexArray(this.plain);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
    }

    // 5. orbs, 6. debris
    if (this.orbs.count) {
      at = this.use(p.orb, s, view);
      gl.uniform3fv(at.uCandy, s.candy);
      gl.uniform1f(at.uDark, s.dark);
      this.orbs.draw();
    }
    if (this.over.count) { this.use(p.fx, s, view); this.over.draw(); }

    // 7. the rail
    if (s.gauge) {
      at = this.use(p.frame, s, view);
      gl.uniform4f(at.uGauge, ...s.gauge);
      gl.uniform3f(at.uGaugeCol, ...s.gaugeCol);
      gl.bindVertexArray(this.plain);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4);
    }
    // 8. gauges that belong to the HUD text, so they stay put when the field shakes
    if (this.top.count) { this.use(p.fx, s, flat); this.top.draw(); }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }
}
export { RANGE };
