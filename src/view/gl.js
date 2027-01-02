// Thin WebGL2 layer: programs, instanced batches and the offscreen light target.
// Everything is created again in init(), so a lost context can be brought back.
export function program(gl, vs, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(sh));
    }
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
  const at = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(prog, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(prog, name);
  }
  return { prog, at };
}

// Instances collected on the CPU and drawn as one call.
export class Batch {
  constructor(sizes, max) {
    this.sizes = sizes;
    this.floats = sizes.reduce((a, b) => a + b, 0);
    this.max = max;
    this.data = new Float32Array(max * this.floats);
    this.count = 0;
  }

  init(gl, quad) {
    this.gl = gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    let off = 0;
    this.sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, this.floats * 4, off * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      off += n;
    });
    gl.bindVertexArray(null);
  }

  // Returns the offset to write one instance at, or -1 when full.
  next() { return this.count >= this.max ? -1 : this.count++ * this.floats; }

  draw() {
    const { gl } = this;
    if (!this.count) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * this.floats);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    this.count = 0;
  }
}

// Low-resolution colour target. Half floats when the device can draw to them; eight bits
// otherwise, which only makes the brightest light clip a little earlier.
export class Target {
  constructor(gl, half) {
    this.gl = gl;
    this.half = half;
    this.w = 0;
    this.h = 0;
    this.texture = gl.createTexture();
    this.frame = gl.createFramebuffer();
  }

  free() {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteFramebuffer(this.frame);
  }

  size(w, h) {
    if (w === this.w && h === this.h) return;
    const { gl } = this;
    this.w = w;
    this.h = h;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    smooth(gl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok && this.half) {
      this.half = false;
      this.w = 0;
      this.size(w, h);
    }
  }
}

export function smooth(gl) {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
