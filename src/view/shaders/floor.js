import { GATHER, HEAD, LIB } from './common.js';

// A bed of soft pins. One instance per pin; the wave grid pushes them up and down, and raised
// pins lean up the screen so their shafts show. Rows are drawn far to near.
export const FLOOR_VS = `${HEAD}
layout(location=0) in vec2 corner;
uniform vec4 uPins;    // first pin x y, pitch, pins per row
uniform vec3 uPinA;    // pin colour
uniform vec3 uPinB;    // lettering colour
uniform vec4 uFrame;   // playfield: left top right bottom
uniform float uOpen;   // 0 dark room .. 1 lights on (fever)
${LIB}${GATHER}
out vec2 vQ;
flat out float vLen;
flat out vec3 vCol; flat out vec3 vLight; flat out vec3 vDir; flat out vec4 vMix;
void main(){
  float row=floor(float(gl_InstanceID)/uPins.w);
  float col=float(gl_InstanceID)-row*uPins.w;
  float pitch=uPins.z;
  vec2 base=uPins.xy+vec2(col+.5*mod(row,2.),row*.866)*pitch;
  vec4 wv=texture(uWave,waveUv(base));
  float e=pitch*1.5;
  float hx=texture(uWave,waveUv(base+vec2(e,0))).r-texture(uWave,waveUv(base-vec2(e,0))).r;
  float hy=texture(uWave,waveUv(base+vec2(0,e))).r-texture(uWave,waveUv(base-vec2(0,e))).r;
  float h=clamp(wv.r,-7.,26.);
  float ink=smoothstep(.30,.62,wv.g);                // a bulb is on or off, hardly ever in between
  // soft tips spread when they are pressed, so a flattened patch closes up
  float rho=pitch*(.475+max(0.,h)*.0035+max(smoothstep(0.,5.,-h)*.055,ink*.045));
  float lift=max(0.,h)*.62;
  vec2 tip=base-vec2(hx*.10,lift+hy*.10);
  vLen=(lift+max(0.,h)*.05)/rho;
  // quad: from the top of the tip down to the foot of the shaft
  vec2 q=vec2(corner.x*1.12, mix(-1.12, vLen+1.12, corner.y*.5+.5));
  vQ=q;
  vec3 light; vec2 from;
  gather(base,pitch*2.2,light,from);
  float inside=smoothstep(0.,pitch*1.6,min(min(base.x-uFrame.x,uFrame.z-base.x),min(base.y-uFrame.y,uFrame.w-base.y)));
  vCol=mix(uPinA,uPinB,ink);
  vLight=soft(light)*1.18;
  vDir=normalize(vec3(from*1.5,.62));
  float slope=clamp(dot(vec2(hx,hy),KEY.xy)*-.10,-.5,.9);
  // a gleam runs along the lettering now and then
  float gleam=pow(max(0.,sin(base.x*.011-base.y*.006-uTime*1.9)),24.);
  vMix=vec4(slope, h, mix(.10,1.,inside), ink*(1.+.9*gleam));
  // the lamp pools on the upper left of the bed and falls off towards the near corner
  vec2 f=(base-uFrame.xy)/(uFrame.zw-uFrame.xy);
  vMix.z*=mix(1.55,.55,smoothstep(.05,1.15,length((f-vec2(.26,.20))*vec2(.85,1.05))));
  gl_Position=vec4((tip+q*rho)*uView.xy+uView.zw,0,1);
  if(wv.a<-.5) gl_Position=vec4(2.,2.,2.,1.);
}`;

export const FLOOR_FS = `${HEAD}
in vec2 vQ;
flat in float vLen;
flat in vec3 vCol; flat in vec3 vLight; flat in vec3 vDir; flat in vec4 vMix;
uniform float uOpen;
uniform float uGlow;
uniform float uInk;
${LIB}
out vec4 o;
void main(){
  vec2 q=vQ;
  float d=length(q), aa=fwidth(q.x)*1.3;
  float tip=1.-smoothstep(1.-aa,1.,d);
  float y=q.y-vLen;
  float foot=length(vec2(q.x,max(0.,y)));
  float shaft=(1.-smoothstep(1.-aa,1.,abs(q.x)))*step(0.,q.y)*(1.-smoothstep(1.-aa,1.,foot));
  float a=max(tip,shaft);
  if(a<.01) discard;
  float slope=vMix.x, h=vMix.y, in_=vMix.z, ink=vMix.w;
  // dome, flattened on top like a silicone stud
  vec3 n=normalize(vec3(q*.95,sqrt(max(0.,1.-d*d))+.12));
  float kd=max(0.,dot(n,KEY));
  float ld=max(0.,dot(n,vDir));
  vec3 hv=normalize(KEY+vec3(0,0,1));
  float ks=pow(max(0.,dot(n,hv)),46.);
  vec3 lh=normalize(vDir+vec3(0,0,1));
  float ls=pow(max(0.,dot(n,lh)),30.);
  float amount=lum(vLight);
  float lit=clamp(amount*1.1,0.,1.);
  vec3 room=uAmb*(.62+.38*n.z)+uKey*kd*(1.+slope*1.6);
  room*=in_*(1.+clamp(h,-6.,14.)*.045);
  room*=1.-lit*.35*(1.-uOpen);
  vec3 c=vCol*(room+vLight*(.30+.95*ld)*uGlow);
  // lettering is made of lit bulbs: white in the middle, colour towards the rim
  float core=max(0.,1.-length(q+vec2(.10,.14))*.92);
  c+=(vCol*(.72+.5*kd+1.1*core)+mix(vCol,vec3(1.,.95,.84),.72)*core*core*4.6)*ink*uInk;
  c+=(uKey*ks*.9*in_+vLight*ls*.55);
  // rim darkening sells the gap between neighbours
  c*=mix(mix(.42,.80,lit),1.,smoothstep(1.02,.55,d));
  vec3 s=vCol*(uAmb*.5+uKey*max(0.,.55+.45*q.x*KEY.x)*.45+vLight*.45)*in_;
  s+=vCol*ink*.55*uInk;
  s*=(1.-.62*clamp(q.y/(vLen+.6),0.,1.))*(1.-.55*q.x*q.x);
  c=mix(s,c,tip);
  o=vec4(tone(c)*a,a);
}`;

// What is under the pins. Light from the blasts fills it, so lit ground never looks dirty.
export const BED_VS = `${HEAD}
layout(location=0) in vec2 corner;
out vec2 vW;
void main(){ vW=(corner-uView.zw)/uView.xy; gl_Position=vec4(corner,0,1); }`;
export const BED_FS = `${HEAD}
in vec2 vW;
uniform vec3 uPinA;
uniform float uGlow;
${LIB}
out vec4 o;
void main(){
  vec3 L=texture(uLight,lightUv(vW)).rgb;
  o=vec4(tone(uGap*(.25+uAmb*1.1)+uPinA*L*.55*uGlow),1.);
}`;
