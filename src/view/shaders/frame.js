import { HEAD, LIB } from './common.js';

// The rail round the playfield is a glass tube; fever fills it from the bottom up both sides.
export const FRAME_VS = `${HEAD}
layout(location=0) in vec2 corner;
uniform vec4 uFrame;
out vec2 vW;
void main(){
  const float T=15.;
  vec2 c=(uFrame.xy+uFrame.zw)*.5, h=(uFrame.zw-uFrame.xy)*.5;
  vec2 m, e;
  if(gl_InstanceID==0){ m=vec2(c.x,uFrame.y); e=vec2(h.x+T,T); }
  else if(gl_InstanceID==1){ m=vec2(c.x,uFrame.w); e=vec2(h.x+T,T); }
  else if(gl_InstanceID==2){ m=vec2(uFrame.x,c.y); e=vec2(T,h.y-T); }
  else { m=vec2(uFrame.z,c.y); e=vec2(T,h.y-T); }
  vW=m+corner*e;
  gl_Position=vec4(vW*uView.xy+uView.zw,0,1);
}`;

export const FRAME_FS = `${HEAD}
in vec2 vW;
uniform vec4 uFrame;
uniform vec4 uGauge;  // filled 0..1, burning 0..1, tube radius, corner radius
uniform vec3 uGaugeCol;
uniform vec3 uPinA;
${LIB}
out vec4 o;
void main(){
  vec2 c=(uFrame.xy+uFrame.zw)*.5, h=(uFrame.zw-uFrame.xy)*.5-uGauge.z-.6;
  float R=uGauge.w, rho=uGauge.z;
  vec2 p=vW-c, q=abs(p)-h+R;
  float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-R;
  vec2 g=q.x>0.&&q.y>0.?normalize(q)*sign(p):(q.x>q.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y)));
  float x=sd/rho, aa=fwidth(x);
  float a=1.-smoothstep(1.-aa,1.,abs(x));
  // how far along the tube: 0 at the bottom middle, 1 at the top middle
  float total=h.x*2.+h.y*2.;
  float s=q.y>q.x?(p.y>0.?abs(p.x):total-abs(p.x)):h.x+(h.y-p.y);
  s/=total;
  float on=max(1.-smoothstep(uGauge.x-.002,uGauge.x+.002,s),uGauge.y)*step(.001,uGauge.x+uGauge.y);
  float tipd=(s-uGauge.x)*total;
  vec3 n=vec3(g*x,sqrt(max(0.,1.-x*x)));
  vec3 L=texture(uLight,lightUv(vW)).rgb;
  float flow=.5+.5*sin(s*60.-uTime*(4.+uGauge.y*9.));
  vec3 hot=mix(uGaugeCol,vec3(1.,.92,.62),uGauge.y*.75+.18*flow*on);
  vec3 glass=uPinA*(uAmb*.55+uKey*.20*max(0.,dot(n,KEY)))+L*.45;
  glass+=vec3(.9)*pow(max(0.,dot(n,normalize(KEY+vec3(0,0,1)))),34.)*(.25+uKey);
  vec3 lit=hot*(.95+.5*n.z)+vec3(1.,.95,.9)*pow(n.z,7.)*.75;
  vec3 col=mix(glass,lit,on)*a;
  float al=a*.96;
  float halo=exp(-max(0.,abs(x)-1.)*.55)*(1.-a)*on*(.34+.25*uGauge.y);
  halo+=exp(-length(vec2(tipd,sd))*.18)*step(.004,uGauge.x)*(1.-uGauge.y)*.8;
  col+=hot*halo;
  if(al+halo<.004) discard;
  o=vec4(tone(col),al);
}`;
