// Shared GLSL. Everything is lit by one key light from the upper left plus the light the
// blasts throw, which a small offscreen pass collects (rgb) together with the distance to
// the edge of the joined blasts (alpha). Positions are in world units.
export const RANGE = 64; // world units either side of a blast edge that alpha can tell apart

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec4 uView;   // world -> clip: scale xy, offset xy
uniform vec4 uRect;   // visible world: left, top, 1/width, 1/height
uniform vec4 uGrid;   // wave grid: left, top, 1/width, 1/height
uniform sampler2D uLight;
uniform sampler2D uWave;
uniform float uTime;
uniform vec3 uAmb;    // room light
uniform vec3 uKey;    // key light
uniform vec2 uBody;   // room and key light again, for the orbs: they are lit like a product shot
uniform vec3 uGap;    // what lies between the pins
const float RANGE=${RANGE}.;
const float TAU=6.2831853;
const vec3 KEY=vec3(-.43,-.56,.708);
`;

export const LIB = `
vec2 lightUv(vec2 w){ vec2 t=(w-uRect.xy)*uRect.zw; return vec2(t.x,1.-t.y); }
vec2 waveUv(vec2 w){ return (w-uGrid.xy)*uGrid.zw; }
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
// Film-like shoulder: crowded lights turn white instead of clipping to a flat colour.
vec3 tone(vec3 c){
  float m=max(c.r,max(c.g,c.b));
  float k=1.-exp(-m*1.42);
  vec3 h=c/max(m,1e-4);
  return mix(h,vec3(1.),smoothstep(1.5,5.5,m)*.8)*k;
}
// Many blasts on one spot stay coloured instead of burning out.
vec3 soft(vec3 l){ return l/(1.+.42*max(l.r,max(l.g,l.b))); }
float hash(float n){ return fract(sin(n*78.233)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);
}
`;

// Light reaching a point, and the direction (in the floor plane) it comes from.
export const GATHER = `
void gather(vec2 w, float step_, out vec3 light, out vec2 from){
  light=texture(uLight,lightUv(w)).rgb;
  float l=lum(texture(uLight,lightUv(w-vec2(step_,0))).rgb), r=lum(texture(uLight,lightUv(w+vec2(step_,0))).rgb);
  float u=lum(texture(uLight,lightUv(w-vec2(0,step_))).rgb), d=lum(texture(uLight,lightUv(w+vec2(0,step_))).rgb);
  vec2 g=vec2(r-l,d-u);
  from=g/(lum(light)+.08);
  float m=length(from);
  if(m>1.) from/=m;
}
`;
