import { HEAD, LIB } from './common.js';

// Everything that flies, spreads or flashes for a moment.
export const SHAPE = { shadow: 0, glow: 1, ring: 2, drop: 3, shred: 4, shard: 5, chip: 6, puff: 7, skin: 8, line: 9, glint: 10, lamp: 11, dial: 12 };
export const FX_FLOATS = 13;

export const FX_VS = `${HEAD}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 aBox;   // x y half-width half-height
layout(location=2) in vec4 aInfo;  // rotation, shape, param, seed
layout(location=3) in vec4 aCol;
layout(location=4) in float aLift;
${LIB}
out vec2 vP;
flat out vec4 vInfo; flat out vec4 vCol; flat out vec3 vLight; flat out vec2 vHalf;
void main(){
  vP=corner; vInfo=aInfo; vCol=aCol; vHalf=aBox.zw;
  float c=cos(aInfo.x), s=sin(aInfo.x);
  vec2 q=corner*aBox.zw;
  vec2 w=aBox.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c)-vec2(0.,aLift);
  vLight=texture(uLight,lightUv(aBox.xy)).rgb;
  gl_Position=vec4(w*uView.xy+uView.zw,0,1);
}`;

export const FX_FS = `${HEAD}
in vec2 vP;
flat in vec4 vInfo; flat in vec4 vCol; flat in vec3 vLight; flat in vec2 vHalf;
${LIB}
out vec4 o;
void main(){
  int s=int(vInfo.y+.5);
  float k=vInfo.z, seed=vInfo.w, rot=vInfo.x;
  vec2 p=vP; vec3 c=vCol.rgb;
  float d=length(p), aa=fwidth(d)+1e-4, a=0., add=0.;
  vec3 col=c;
  float cr=cos(rot), sr=sin(rot);
  vec2 kl=vec2(KEY.x*cr+KEY.y*sr,-KEY.x*sr+KEY.y*cr);   // key light in the sprite's own frame
  if(s==0){ float f=max(0.,1.-d); a=f*f*(3.-2.*f); col=vec3(0.); }
  else if(s==1){ float f=max(0.,1.-d); add=f*f*f; }
  else if(s==2){
    // crisp at the front, fading behind it
    float x=(d-(1.-k))/k;
    float f=smoothstep(0.,1.,x)*(1.-smoothstep(1.-aa*1.5,1.,d));
    add=f*f*f; col=mix(c,vec3(1.),smoothstep(.75,1.,x)*.6);
  }
  else if(s==3){
    a=1.-smoothstep(1.-aa*1.4,1.,d);
    vec3 n=normalize(vec3(p,sqrt(max(0.,1.-d*d))+.05));
    float kd=max(0.,dot(n,vec3(kl,KEY.z)));
    float g=smoothstep(.1,.9,dot(p,-normalize(kl)))*smoothstep(1.,.7,d);
    col=c*(uAmb+.14+uKey*(.3+.8*kd)+vLight*.75)+c*g*(.55+.4*lum(vLight));
    col+=pow(max(0.,dot(n,normalize(vec3(kl,KEY.z)+vec3(0,0,1)))),40.)*1.1;
  }
  else if(s==4){
    // a torn scrap of skin, curling along its length
    float w=.62+.30*sin(p.x*3.+seed*6.)*.5+.16*(noise(vec2(p.x*3.+seed*17.,seed*5.))-.5);
    float e=max(abs(p.y)-w*(1.-p.x*p.x*.75),abs(p.x)-1.);
    float af=fwidth(e)+1e-4;
    a=1.-smoothstep(-af,af,e);
    float curl=sin(p.y*2.1+k*3.+p.x*.8);
    vec3 n=normalize(vec3(p.x*.3,curl*.95,.55));
    float kd=max(0.,dot(n,vec3(kl,KEY.z)));
    float back=step(curl,-.25);
    col=c*mix(1.,.62,back)*(uAmb+.16+uKey*(.3+kd)+vLight*.8);
    col+=pow(max(0.,dot(n,normalize(vec3(kl,KEY.z)+vec3(0,0,1)))),26.)*.95;
    col+=c*.55*(1.-smoothstep(.0,.16,abs(e+.07)));
  }
  else if(s==5){
    vec2 q=p; q.y+=.25;
    float e=max(q.y-.62,max(dot(q,normalize(vec2(1.,-.52+seed*.3)))-.52,dot(q,normalize(vec2(-1.,-.44-seed*.22)))-.50));
    float af=fwidth(e)+1e-4;
    a=(1.-smoothstep(-af,af,e));
    float facet=step(.0,q.x*.7+q.y*.4-.02+.2*seed);
    vec3 n=normalize(vec3(mix(vec2(-.5,.2),vec2(.45,-.35),facet),.75));
    float kd=max(0.,dot(n,vec3(kl,KEY.z)));
    float tw=pow(abs(sin(k*3.+seed*9.)),14.);
    col=c*(uAmb+.2+uKey*(.3+kd)+vLight*.9)+vec3(1.)*tw*1.4+mix(c,vec3(1.),.6)*(1.-smoothstep(.0,.13,abs(e+.05)))*.8;
    a*=.55+.45*max(tw,1.-smoothstep(.0,.16,abs(e+.05)));
  }
  else if(s==6){
    float flip=cos(k*4.+seed*6.);
    vec2 q=vec2(p.x,p.y/max(.16,abs(flip)));
    float e=max(abs(q.x),abs(q.y))-.72;
    float af=fwidth(e)+1e-4;
    a=1.-smoothstep(-af,af,e);
    float sh=pow(abs(flip),10.);
    col=c*(uAmb*1.2+.18+uKey*(.35+.75*abs(flip))+vLight*.8)+mix(c,vec3(1.),.7)*sh*1.3;
  }
  else if(s==7){
    float t=k;
    float n=noise(p*2.3+seed*31.)*.6+noise(p*5.1-seed*17.)*.4;
    float f=1.-smoothstep(.25,1.,d+(n-.5)*.75);
    a=f*(1.-t)*.72;
    float lit=.55+.45*dot(p,kl)+.4*(n-.5);
    col=c*(uAmb+.20+uKey*max(0.,lit)*1.2+vLight*.9);
  }
  else if(s==8){
    // skin stretched thin from inside; holes open and the edges run back
    float an=atan(p.y,p.x);
    float n=noise(vec2(an*2.6+seed*40.,d*2.2-k*.6))*.58+noise(p*4.3+seed*23.)*.42;
    float hole=smoothstep(-.35,.88,k)*1.12;
    float body=1.-smoothstep(1.-aa*1.5,1.,d);
    float e=n-hole*(.52+.55*d);
    float keep=smoothstep(.0,.05,e);
    float lip=keep*(1.-smoothstep(.05,.17,e));
    vec3 nn=vec3(p*.96,sqrt(max(0.,1.-d*d*.92)));
    float fres=pow(max(0.,1.-nn.z),1.7);
    float thin=mix(.34,.03,smoothstep(0.,.34,k));
    a=body*keep*clamp(thin+fres*.75+lip*.6,0.,1.)*(1.-smoothstep(.72,1.,k));
    col=c*(.45+uAmb+uKey*.8+vLight*.5)*(1.+fres*.7)+mix(c,vec3(1.),.55)*lip*.95;
    col+=vec3(1.)*pow(max(0.,dot(nn,normalize(KEY+vec3(0,0,1)))),60.)*1.2;
  }
  else if(s==9){
    float y=abs(p.y), f=exp(-y*y*26.);
    float fade=1.-smoothstep(.86,1.,abs(p.x));
    add=(f*1.5+max(0.,1.-y)*max(0.,1.-y)*.45)*fade; col=mix(c,vec3(1.),f);
  }
  else if(s==11){
    // a bomb in waiting: a glass ball that fills with light from the bottom up
    a=1.-smoothstep(1.-aa*1.4,1.,d);
    vec3 n=normalize(vec3(p,sqrt(max(0.,1.-d*d))+.04));
    float kd=max(0.,dot(n,KEY)), fres=pow(max(0.,1.-n.z),1.6);
    float level=1.-2.*k+.05*sin(p.x*5.+uTime*5.)*step(k,.995);
    float al_=fwidth(p.y)*1.5;
    float in_=k>.995?1.:k<.005?0.:smoothstep(level-al_,level+al_,p.y);
    vec3 glass=vec3(.16,.13,.30)*(.35+.9*kd)+vec3(.55,.5,.85)*fres*.55;
    float core=max(0.,1.-length(p-vec2(.16,.20))*.95);
    vec3 lit=c*(.55+.55*core)+vec3(1.,.93,.75)*pow(core,2.2)*(1.05+seed*.5)+c*fres*.5;
    col=mix(glass,lit,in_);
    if(k<.995) col+=c*1.1*(1.-smoothstep(0.,.10,abs(p.y-level)))*step(.005,k)*step(d,.94);
    col+=vec3(1.)*(pow(max(0.,dot(n,normalize(KEY+vec3(0,0,1)))),70.)*1.5+.30*smoothstep(.62,.70,dot(n,KEY))*smoothstep(.97,.90,d)*(.4+.6*in_));
  }
  else if(s==12){
    // the clock: a glass ring round a dark disc, emptying clockwise from the top
    p*=1.25; d*=1.25; aa*=1.25;   // room for the glow outside the ring
    float T=.085, x=(d-(1.-T))/T, ax=fwidth(x);
    float ring=1.-smoothstep(1.-ax,1.,abs(x));
    float disc=1.-smoothstep(1.-T,1.-T+aa,d);
    float an=atan(p.x,-p.y)/TAU; an=an<0.?an+1.:an;
    float w=fwidth(d)*.5/max(d,.1);
    float on=k>=.999?1.:smoothstep(-w,w,k-an)*step(.001,k);
    vec2 g=p/max(d,1e-3);
    vec3 n=vec3(g*x,sqrt(max(0.,1.-x*x)));
    vec3 glass=vec3(.20,.17,.36)*(.4+.9*max(0.,dot(n,KEY)))+vec3(.9)*pow(max(0.,dot(n,normalize(KEY+vec3(0,0,1)))),30.)*.5;
    vec3 lit=c*(.8+.45*n.z)+vec3(1.)*pow(n.z,8.)*.7;
    vec2 tp=vec2(sin(k*TAU),-cos(k*TAU))*(1.-T);
    float tip=exp(-pow(length(p-tp)/.10,2.))*step(.004,k)*step(k,.996);
    col=mix(vec3(.018,.012,.050)+c*.05*(1.-d),mix(glass,lit,on),ring);
    a=max(ring,disc*.86); add=0.;
    float halo=(exp(-abs(x)*.55)*(1.-ring)*on*.30+tip*1.3)*smoothstep(1.25,1.05,d);
    col=col*a+c*halo;
    o=vec4(tone(col)*vCol.a,a*vCol.a); return;
  }
  else {
    vec2 q=abs(p);
    float r=exp(-q.y*34.)*pow(max(0.,1.-q.x),2.)+exp(-q.x*34.)*pow(max(0.,1.-q.y),2.)+exp(-d*d*60.)*1.3;
    add=r; col=mix(c,vec3(1.),.6);
  }
  float al=vCol.a;
  if(add>0.) o=vec4(tone(col*add*al),0.);
  else { if(a<.003) discard; o=vec4(tone(col)*a*al,a*al); }
}`;
