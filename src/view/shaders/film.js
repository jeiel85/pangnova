import { HEAD, LIB } from './common.js';

// The joined blasts as one clear dome of gel: nothing inside, one bright lip around it.
// However many blasts overlap, there is a single edge.
export const FILM_VS = `${HEAD}
layout(location=0) in vec2 corner;
out vec2 vUv;
void main(){
  vec2 t=((corner-uView.zw)/uView.xy-uRect.xy)*uRect.zw;
  vUv=vec2(t.x,1.-t.y); gl_Position=vec4(corner,0,1);
}`;

export const FILM_FS = `${HEAD}
in vec2 vUv;
uniform vec2 uTexel;
uniform float uHaze;
uniform float uLip;
${LIB}
out vec4 o;
float dist(vec2 uv){ return (texture(uLight,uv).a-.5)*2.*RANGE; }
void main(){
  vec2 t=uTexel;
  float c0=dist(vUv);
  float l=dist(vUv-vec2(t.x,0)), r=dist(vUv+vec2(t.x,0)), b=dist(vUv-vec2(0,t.y)), u=dist(vUv+vec2(0,t.y));
  // smoothing the distance rounds the notches where two blasts meet
  float d=(c0*2.+l+r+b+u)/6.;
  vec3 L=texture(uLight,vUv).rgb;
  float m=max(L.r,max(L.g,L.b));
  vec3 hue=L/max(m,1e-3);
  vec3 col=L*uHaze; float a=0.;
  if(d>-7.){
    vec2 g=vec2(r-l,-(u-b)); float gl=length(g); g=gl>1e-4?g/gl:vec2(0);
    float w=fwidth(d);
    float in_=smoothstep(-w,w,d);
    float x=clamp(d/17.,0.,1.);              // across the lip
    float rise=1.-x;
    vec3 n=normalize(vec3(-g*rise*rise*1.35,1.-.72*rise));
    float fres=pow(max(0.,1.-n.z),1.6);
    float spec=pow(max(0.,dot(n,normalize(KEY+vec3(0,0,1)))),90.);
    float back=pow(max(0.,dot(n,normalize(vec3(-KEY.xy*1.1,.8)+vec3(0,0,1)))),22.);
    float line=exp(-pow((d-2.1)/1.25,2.));
    vec3 gel=hue*(.55*fres+.42*back)+mix(hue,vec3(1.),.55)*line*.95+vec3(1.)*spec*1.2;
    a=in_*(fres*.52+line*.62+.02)*uLip;
    col+=gel*in_*uLip;
    col+=hue*exp(min(0.,d)*.42)*(1.-in_)*.30*uLip;   // light leaking just outside
  }
  o=vec4(tone(col)*(a<.999?1.:1.),clamp(a,0.,.9));
}`;
