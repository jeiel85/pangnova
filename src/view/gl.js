// Minimal WebGL2 sprite batch. Every sprite is one instance; shapes are computed in
// the fragment shader so they stay crisp at any size. Only words use a texture.
export const SHAPE = { disc: 0, glow: 1, ring: 2, orb: 3, burst: 4, line: 5, star: 6, glyph: 7, bolt: 8 };

const STRIDE = 13; // x y hw hh | rot shape param add | r g b a | extra
const MAX = 6000;

const VS = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 box;
layout(location=2) in vec4 info;
layout(location=3) in vec4 color;
layout(location=4) in float extra;
uniform vec2 view;
out vec2 p; out vec4 col;
flat out vec4 inf; flat out float ext;
void main(){
  p=corner; col=color; inf=info; ext=extra;
  float c=cos(info.x), s=sin(info.x);
  vec2 q=corner*box.zw;
  vec2 pos=box.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c);
  gl_Position=vec4(pos.x/view.x*2.-1.,1.-pos.y/view.y*2.,0,1);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 p; in vec4 col;
flat in vec4 inf; flat in float ext;
uniform sampler2D words;
uniform vec3 ink;
out vec4 o;
void main(){
  float d=length(p), aa=fwidth(d)+1e-4;
  vec2 uv=vec2((ext+p.x*.5+.5)/8.,p.y*.5+.5);
  vec4 tx=texture(words,uv);
  float s=inf.y, k=inf.z;
  vec3 c=col.rgb; float a=1.;
  if(s<.5) a=1.-smoothstep(1.-aa,1.,d);
  else if(s<1.5){ a=max(0.,1.-d); a*=a; }
  else if(s<2.5) a=(1.-smoothstep(1.-aa,1.,d))*smoothstep(1.-k-aa,1.-k,d);
  else if(s<3.5){
    a=1.-smoothstep(1.-aa,1.,d);
    float shade=smoothstep(.55,.62,length(p-vec2(-.12,-.16)));
    c=mix(c,c*.72+ink*.08,shade);
    c=mix(c,vec3(1.),.75*(1.-smoothstep(.13,.13+aa,length((p-vec2(-.36,-.46))*vec2(1.,1.35)))));
    c=mix(c,ink,smoothstep(k-aa,k,d));
  } else if(s<4.5){
    float an=atan(p.y,p.x), n=k;
    float t=abs(fract(an/6.2831853*n+.5)-.5)*2.;
    float edge=mix(1.,.74,t);
    a=1.-smoothstep(edge-aa*1.5,edge,d);
    c=mix(c,ink,smoothstep(edge-ext-aa,edge-ext,d));
    c=mix(c,mix(c,vec3(1.),.55),1.-smoothstep(edge*.52,edge*.52+aa,d));
  } else if(s<5.5){ a=1.-abs(p.y); a*=a*(1.-smoothstep(.8,1.,abs(p.x))); c=mix(c,vec3(1.),a*a); }
  else if(s<6.5){
    float an=atan(p.x,-p.y), t=abs(fract(an/6.2831853*5.+.5)-.5)*2.;
    float edge=mix(1.,.46,t);
    a=1.-smoothstep(edge-aa*1.5,edge,d);
  } else if(s<7.5){ a=tx.a; c=mix(ink,c,tx.r/max(tx.a,.001)); }
  else {
    vec2 q=p; float e=fwidth(p.x);
    float u=step(q.y,.1)*smoothstep(-e,e,q.x+.45+q.y*.45-.25)*smoothstep(-e,e,.42-q.x-q.y*.45);
    float l=step(-.1,q.y)*smoothstep(-e,e,q.x+.42+q.y*.45-.25)*smoothstep(-e,e,.5-q.x-q.y*.62);
    a=max(u,l)*step(abs(q.y),.95);
  }
  a*=col.a;
  o=vec4(c*a,a*(1.-inf.w));
}`;

const BG_VS = `#version 300 es
layout(location=0) in vec2 corner;
void main(){ gl_Position=vec4(corner,0,1); }`;

// Halftone paper. Dots swell around live blasts, so the whole page reacts to a chain.
const BG_FS = `#version 300 es
precision highp float;
uniform vec2 size; uniform float cell; uniform float time; uniform float heat;
uniform vec3 base; uniform vec3 base2; uniform vec3 dot1; uniform vec3 hot;
uniform vec4 waves[12]; uniform int waveCount;
out vec4 o;
void main(){
  vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
  vec2 g=mat2(.866,.5,-.5,.866)*(px+vec2(0.,-time*cell*.35))/cell;
  vec2 id=floor(g)+.5, f=g-id;
  vec2 center=(transpose(mat2(.866,.5,-.5,.866))*id)*cell-vec2(0.,-time*cell*.35);
  float y=center.y/size.y;
  float swell=0.;
  for(int i=0;i<waveCount;i++){
    float d=distance(center,waves[i].xy);
    swell+=waves[i].w*smoothstep(waves[i].z*2.1,0.,d);
  }
  swell=min(swell,1.4);
  float r=mix(.08,.27,y*y)+swell*.27+heat*.07;
  float d=length(f), aa=fwidth(d)+1e-4;
  vec3 bg=mix(base,base2,px.y/size.y);
  vec3 dc=mix(dot1,hot,clamp(swell*.75+heat*.35,0.,1.));
  o=vec4(mix(bg,dc,1.-smoothstep(r-aa,r,d)),1);
}`;

function program(gl, vs, fs) {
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
  const uniforms = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(prog, i);
    uniforms[name.replace('[0]', '')] = gl.getUniformLocation(prog, name);
  }
  return { prog, uniforms };
}

export class Batch {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.data = new Float32Array(MAX * STRIDE);
    this.count = 0;
    this.words = null;
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => {
      this.init();
      if (this.words) this.uploadWords(this.words);
      this.lost = false;
    });
    this.init();
  }

  init() {
    const { gl } = this;
    this.sprite = program(gl, VS, FS);
    this.bg = program(gl, BG_VS, BG_FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    [[1, 4, 0], [2, 4, 4], [3, 4, 8], [4, 1, 12]].forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, STRIDE * 4, off * 4);
      gl.vertexAttribDivisor(loc, 1);
    });
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  uploadWords(canvas) {
    const { gl } = this;
    this.words = canvas;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  }

  resize(w, h) {
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  background(u) {
    const { gl, bg } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(bg.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(bg.uniforms.size, this.canvas.width, this.canvas.height);
    gl.uniform1f(bg.uniforms.cell, u.cell);
    gl.uniform1f(bg.uniforms.time, u.time);
    gl.uniform1f(bg.uniforms.heat, u.heat);
    for (const k of ['base', 'base2', 'dot1', 'hot']) gl.uniform3fv(bg.uniforms[k], u[k]);
    gl.uniform4fv(bg.uniforms.waves, u.waves);
    gl.uniform1i(bg.uniforms.waveCount, u.waveCount);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
  }

  add(shape, x, y, hw, hh, rot, rgb, a, param = 0, additive = 0, extra = 0) {
    if (this.count >= MAX) return;
    const d = this.data;
    let i = this.count++ * STRIDE;
    d[i++] = x; d[i++] = y; d[i++] = hw; d[i++] = hh;
    d[i++] = rot; d[i++] = shape; d[i++] = param; d[i++] = additive;
    d[i++] = rgb[0]; d[i++] = rgb[1]; d[i++] = rgb[2]; d[i++] = a;
    d[i] = extra;
  }

  flush(ink) {
    const { gl, sprite } = this;
    if (!this.count) return;
    gl.useProgram(sprite.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(sprite.uniforms.view, this.canvas.width, this.canvas.height);
    gl.uniform3fv(sprite.uniforms.ink, ink);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * STRIDE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    this.count = 0;
  }
}
