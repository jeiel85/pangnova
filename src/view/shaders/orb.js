import { GATHER, HEAD, LIB } from './common.js';

// Every orb is one quad; the fragment shader works out a solid, lit body for it.
export const KIND = { normal: 0, gold: 1, bomb: 2, bolt: 3, shard: 4, split: 5, crown: 6, giant: 7, water: 8, boss: 9 };
export const STUFF = { jelly: 0, metal: 1, marble: 2, rubber: 3, night: 4, powder: 5 };
export const ORB_FLOATS = 20;

export const ORB_VS = `${HEAD}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 aBody;   // x y radius lift
layout(location=2) in vec4 aShape;  // stretch angle, stretch, phase, size
layout(location=3) in vec4 aCol;    // rgb, kind + 16*stuff
layout(location=4) in vec4 aFace;   // gaze xy, fear, lid
layout(location=5) in vec4 aMore;   // per kind
${LIB}${GATHER}
out vec2 vQ;
flat out vec4 vShape; flat out vec4 vCol; flat out vec4 vFace; flat out vec4 vMore;
flat out vec3 vLight; flat out vec3 vDir; flat out mat2 vInv; flat out float vPx;
void main(){
  int kind=int(mod(aCol.a,16.));
  float pad=kind==9?2.5:kind==6?2.3:kind==0?1.25:1.75;
  float long_=1.+abs(aShape.y)*1.3;   // room for the stretched body
  vQ=corner*pad*long_; vShape=aShape; vCol=aCol; vFace=aFace; vMore=aMore;
  float R=aBody.z*aShape.w;
  float c=cos(aShape.x), s=sin(aShape.x), k=1.+aShape.y;
  mat2 rot=mat2(c,s,-s,c);
  vInv=rot*mat2(1./k,0,0,k)*transpose(rot);
  vec3 light; vec2 from;
  gather(aBody.xy,max(14.,aBody.z*1.1),light,from);
  vLight=soft(light)*1.25; vDir=vec3(from,sqrt(max(.05,1.-dot(from,from))));
  vec2 w=aBody.xy+vQ*R-vec2(0.,aBody.w);
  vPx=1./max(1.,R*abs(uView.x)*600.);
  gl_Position=vec4(w*uView.xy+uView.zw,0,1);
}`;

export const ORB_FS = `${HEAD}
in vec2 vQ;
flat in vec4 vShape; flat in vec4 vCol; flat in vec4 vFace; flat in vec4 vMore;
flat in vec3 vLight; flat in vec3 vDir; flat in mat2 vInv; flat in float vPx;
uniform vec3 uCandy[5];
uniform float uDark;
uniform vec3 uPinA;
${LIB}
out vec4 o;
float AA;
#define uAmb (uAmb*.55+uBody.x)
#define uKey (uKey*.45+uBody.y)
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
float cover(float d){ return 1.-smoothstep(-AA,AA,d); }

// Studio lights as they mirror in a surface: one big softbox, one strip, the lit floor below.
float softbox(vec3 n, float sharp){
  vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  vec2 u=r.xy/(r.z+.55);
  u=rot(.62)*(u-vec2(-.60,-.78));
  vec2 b=abs(u)-vec2(.40,.17);
  float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.13;
  return (1.-smoothstep(-.02,sharp,d))*step(-.3,r.z);
}
float strip(vec3 n){
  vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  float a=dot(r.xy,-KEY.xy/length(KEY.xy));
  return smoothstep(.72,.90,a)*smoothstep(1.02,.92,a)*smoothstep(-.35,.1,r.z);
}
vec3 mirror(vec3 n, vec3 tint){
  vec3 r=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  float up=r.z;
  vec3 room=mix(uAmb*.55,uAmb*1.9+.10,smoothstep(.15,.95,up));
  vec3 ground=uPinA*(uAmb*.9+uKey*.35)+vLight*(.55+.9*max(0.,dot(normalize(r.xy+1e-4),vDir.xy)));
  vec3 c=mix(ground,room,smoothstep(-.10,.06,up));
  c+=(.34+uAmb*.6)*exp(-pow((up-.03)/.16,2.));             // bright horizon
  c+=vec3(1.9)*softbox(n,.10)+vec3(.75)*strip(n)*(.4+uKey);
  return c*tint;
}
// Light that went through a clear body gathers on the far side of the lamp.
float caustic(vec2 p, vec2 from){
  float m=length(from);
  if(m<1e-3) return 0.;
  float s=dot(p,-from/m);
  return smoothstep(.10,.86,s)*smoothstep(1.04,.72,length(p))*min(1.,m*1.4);
}
vec3 jelly(vec3 n, vec2 p, vec3 c, float clear){
  float rim=pow(max(0.,1.-n.z),2.2);
  float kd=max(0.,dot(n,KEY));
  // Thick in the middle, so the colour is deepest there; the side away from the lamp glows
  // because the light has been through the body by then.
  vec3 deep=pow(c,vec3(2.1))*.62, thin=c*1.05+.04;
  float away=dot(p,-KEY.xy/length(KEY.xy))*.5+.5;
  vec3 body=mix(deep,thin,clamp(away*away*.95+rim*.55-.10*n.z,0.,1.));
  vec3 col=body*(uAmb*1.15+.10+uKey*(.42+.55*kd)*1.25);
  float k=caustic(p,KEY.xy);
  col+=(c*1.25+.16)*k*(.30+uKey*1.05)*clear;
  col+=body*vLight*(.55+.85*max(0.,dot(n,vDir)));
  col+=(c*1.1+.12)*caustic(p,vDir.xy)*lum(vLight)*1.25*clear;
  col+=mix(c,vec3(1.),.45)*rim*(.20+uAmb*.45+vLight*.35);
  return col;
}
vec3 glints(vec3 n, float soft){
  float lit=1.-uDark*.72;
  return vec3(1.,.99,.97)*(softbox(n,soft)*.92*lit+strip(n)*.16*lit)
    +vLight*pow(max(0.,dot(n,normalize(vDir+vec3(0,0,1)))),70.)*1.1*smoothstep(.1,.5,length(vDir.xy)); // no spot on the nose
}

// The face sits on the ball and turns with the gaze. Returns coverage; writes the colour.
float eyes(vec3 n, vec3 tint, float size, float mad, out vec3 col){
  vec2 gaze=vFace.xy; float fear=vFace.z, lid=vFace.w;
  vec3 f=normalize(vec3(gaze*.52+vec2(0.,.05),1.));
  vec3 X=normalize(vec3(f.z,0.,-f.x)), Y=cross(f,X);
  float a=0.; col=vec3(0.);
  if(dot(n,f)<=0.) return 0.;
  vec2 m=vec2(dot(n,X),dot(n,Y));
  float g=1.+fear*.22;
  for(int i=0;i<2;i++){
    float side=i==0?-1.:1.;
    vec2 r=vec2(.135,.205)*size*g;
    r.y=mix(.028,r.y,lid); r.x*=mix(1.25,1.,lid);
    vec2 e=m-vec2(side*.285*size*1.05,-.02);
    vec2 q=e/r;
    float d=(length(q)-1.)*min(r.x,r.y);
    float cut=mad>0.?smoothstep(-.02,.03,e.y+r.y*.42+side*e.x*.85):1.;
    float ball=cover(d)*cut;
    float ring=(1.-smoothstep(0.,.055,d))*(1.-ball)*.42*cut;
    vec3 ink=mad>0.?vec3(1.,.56,.10)*(1.25+.3*sin(uTime*7.)):tint*.07+vec3(.018,.010,.045);
    vec3 ec=ink;
    if(mad>0.) ec=mix(ec,vec3(.16,.02,.0),cover((length((e-vec2(0.,.03)-gaze*.03)/vec2(.05,.11))-1.)*.05));
    else {
      ec+=tint*.55*smoothstep(.15,1.,q.y)*smoothstep(1.05,.5,length(q));           // light pooling low in the eye
      ec=mix(ec,vec3(1.),cover(length((e-r*vec2(-.24,-.36))/vec2(1.,1.15))-r.x*.40)*lid);
      ec=mix(ec,vec3(1.),cover(length(e-r*vec2(.34,.42))-r.x*.17)*.8*lid);
    }
    col=mix(col,mix(tint,vec3(1.),.55),ring*(1.-a)); a=max(a,ring);
    col=mix(col,ec,ball); a=max(a,ball);
  }
  if(mad<=0.&&fear>.12){
    vec2 q=(m-vec2(0.,.30*size))/(vec2(.075,.10)*size*(.5+fear));
    float mo=cover((length(q)-1.)*.07);
    col=mix(col,tint*.10+vec3(.03,.0,.03),mo); a=max(a,mo*smoothstep(.12,.3,fear));
  }
  return a;
}
float star(vec2 p, float r, float inner){
  float an=TAU/10., a=mod(atan(p.x,-p.y)+an,an*2.)-an;
  vec2 q=length(p)*vec2(cos(a),abs(sin(a)));
  vec2 v=vec2(r,0.), w=vec2(cos(an),sin(an))*inner;
  vec2 e=w-v, k=q-v;
  float s=sign(e.x*k.y-e.y*k.x);
  return -s*length(k-e*clamp(dot(k,e)/dot(e,e),0.,1.));
}

void main(){
  int id=int(vCol.a+.5), kind=id-(id/16)*16, stuff=id/16;
  vec2 q=vQ, p=vInv*q;
  AA=fwidth(q.x)*.75;
  vec3 c=vCol.rgb;
  float d=length(p), t=vShape.z;
  vec3 n=vec3(p,sqrt(max(0.,1.-d*d)));
  n=normalize(vec3(vInv*n.xy,n.z));
  float a=cover(d-1.), add=0.;
  vec3 col=vec3(0.), ec=vec3(0.);
  float eyeSize=1., mad=0.; bool face=true;

  if(kind==0||kind==7){
    if(kind==7) stuff=0;
    if(stuff==0){
      col=jelly(n,p,c,1.);
      // a few bubbles hang inside
      for(int i=0;i<3;i++){
        float s=t*7.+float(i)*2.4;
        vec2 b=p-vec2(cos(s),sin(s))*(.34+.16*float(i))*vec2(1.,.9)-n.xy*.05;
        float r=.05+.028*float(i);
        float bd=length(b)-r;
        col+=(c*.5+.30)*(cover(abs(bd)-.008)*.55+cover(length(b+r*.35)-r*.30)*.9)*(.35+uKey);
      }
      col+=glints(n,.09);
      if(kind==7){
        // the hits it still takes are candies held inside
        float hp=vMore.x, mx=max(1.,vMore.y);
        for(int i=0;i<9;i++){
          if(float(i)>=hp) break;
          float an=float(i)/mx*TAU+uTime*.5; 
          vec2 b=p-vec2(cos(an),sin(an))*.63; float r=.135;
          float bd=length(b); vec3 cc=uCandy[i%5];
          vec3 bn=vec3(b/r,sqrt(max(0.,1.-dot(b,b)/(r*r))));
          float m=cover(bd-r);
          col=mix(col,cc*(.55+.75*max(0.,dot(bn,KEY)))+pow(max(0.,dot(bn,normalize(KEY+vec3(0,0,1)))),40.),m*.95);
        }
        col+=vec3(1.)*vMore.z*.55;
        eyeSize=.8;
      }
    } else if(stuff==1){
      col=mirror(n,mix(c*1.08+.04,vec3(1.),pow(max(0.,1.-n.z),4.)*.6));
      // brushed seam round the waist: rolls with the ball
      float seam=abs(dot(p,vec2(-sin(vShape.x),cos(vShape.x)))-.0);
      col*=1.-.45*(1.-smoothstep(.015,.05,seam))*step(.0,n.z);
    } else if(stuff==2){
      float rim=1.-n.z;
      vec2 v=rot(t*6.+uTime*.35)*(p*(1.-.18*n.z));
      float w=v.y+sin(v.x*3.3+t*9.)*.20;
      float vane=smoothstep(.30,.04,abs(w))*smoothstep(1.,.55,d);
      float vane2=smoothstep(.16,.02,abs(v.x*.8+sin(v.y*3.+t*5.)*.24))*smoothstep(.9,.4,d);
      vec3 glass=mix(uPinA*uAmb*.9+c*.16,c*.55+.05,smoothstep(.35,1.,rim));
      col=glass*(uAmb*1.2+.25+vLight*.8);
      col=mix(col,(c*1.1+.08)*(.55+uKey+uAmb+vLight*.8),vane);
      col=mix(col,mix(c,vec3(1.),.72)*(.5+uKey+uAmb+vLight*.7),vane2*.75);
      col+=(c*.8+.3)*caustic(p,KEY.xy)*(.45+uKey);
      col+=(c*.7+.3)*caustic(p,vDir.xy)*lum(vLight)*1.3;
      col*=1.-.55*smoothstep(.86,1.,d)*step(0.,dot(p,-KEY.xy)*-1.);
      col+=glints(n,.03)*1.15;
      face=false;
    } else if(stuff==3){
      float kd=max(0.,dot(n,KEY)*.6+.4);
      float rim=pow(max(0.,1.-n.z),2.);
      col=c*(uAmb*1.1+.12+uKey*kd*1.5)+c*c*rim*.35;
      col+=c*vLight*(.6+.8*max(0.,dot(n,vDir)*.6+.4));
      col+=(c*.8+.15)*caustic(p,KEY.xy)*.35;
      vec2 k=q-vec2(0.,1.06);
      float knot=max(abs(k.x)-.05-k.y*.55,abs(k.y-.03)-.09);
      float kn=cover(knot)*(1.-a);
      col=mix(col,c*(.35+uKey*.5+vLight*.5),step(a,.5)*kn); a=max(a,kn);
      if(kn<.5) col+=glints(n,.20)*.95;
      eyeSize=.92;
    } else if(stuff==4){
      float rim=pow(max(0.,1.-n.z),2.2);
      col=c*.035+mix(c,vec3(1.),.3)*rim*(.10+uAmb*.35);
      col+=jelly(n,p,c,1.)*min(1.,lum(vLight)*1.5)*.9;
      col+=mix(c,vec3(1.),.35)*rim*vLight*.9;
      col+=vec3(.75,.8,1.)*softbox(n,.05)*.20;
      col+=glints(n,.05)*.7;
    } else {
      float g=noise(p*9.+t*40.)*.6+noise(p*21.+t*9.)*.4;
      vec3 bn=normalize(n+vec3(g-.5,noise(p*9.+33.+t*40.)-.5,0.)*.42);
      float kd=max(0.,dot(bn,KEY)*.82+.18);
      col=c*(.16+uAmb*1.25+uKey*kd*1.45)*(.80+.36*g);
      col+=c*vLight*(.45+.95*max(0.,dot(bn,vDir)*.8+.2));
      col+=mix(c,vec3(1.),.5)*pow(max(0.,1.-n.z),3.)*.26;
    }
  } else if(kind==1){
    // a cast gold star: every arm has a ridge, so it flashes as it rocks
    float sw=sin(uTime*1.7+t*9.)*.30;
    vec2 s=rot(sw)*q;
    float sd=star(s,1.52,.76)-.09;
    a=cover(sd);
    float an=TAU/10., th=atan(s.x,-s.y)+an, k0=floor(th/(an*2.)), fa=th-k0*an*2.-an;
    float side=fa<0.?-1.:1.;
    float ca=k0*an*2.;                                   // direction of this arm
    vec2 arm=vec2(sin(ca),-cos(ca)), acr=vec2(cos(ca),sin(ca))*side;
    vec2 fn2=transpose(rot(sw))*normalize(acr*.86+arm*.30);
    float bev=smoothstep(-.13,-.02,sd);
    n=normalize(vec3(fn2*mix(.52,1.05,bev),.80));
    float kd=max(0.,dot(n,KEY));
    vec3 au=vec3(1.,.66,.13);
    col=au*(.20+uAmb*.55+uKey*(.12+1.05*kd))+vec3(1.,.86,.48)*pow(max(0.,dot(n,normalize(KEY+vec3(0,0,1)))),16.)*1.0;
    col+=au*vLight*(.35+.7*max(0.,dot(n,vDir)));
    col+=vec3(1.,.90,.6)*(1.-smoothstep(.0,.05,abs(sd+.045)))*.28;
    float sweep=fract(uTime*.3+t)*6.-1.8;
    col+=vec3(1.,.95,.75)*exp(-pow((dot(q,vec2(.7,.7))-sweep)/.15,2.))*.8;
    add=exp(-max(0.,sd)*3.4)*(1.-a)*.26;
    face=false;
  } else if(kind==2){
    // iron mine with a lit fuse seam
    float beat=.5+.5*sin(uTime*9.+t*9.);
    float an=atan(q.y,q.x)+t*3.+uTime*.25, k=abs(fract(an/TAU*8.+.5)-.5)*2.;
    float horn=1.06+.24*smoothstep(.62,1.,1.-k);
    float sd=length(q)-horn;
    a=cover(sd);
    vec2 pp=q/max(1.,horn*.985);
    n=normalize(vec3(pp,sqrt(max(.02,1.-dot(pp,pp)))));
    col=mirror(n,vec3(.34,.33,.42))+vec3(.02,.02,.05);
    float crack=abs(length(pp-vec2(0.,.05))-.72)-.03;
    float seam=exp(-max(0.,crack)*22.);
    col=mix(col,vec3(1.,.42,.06)*(1.2+beat*1.1),seam*.92);
    col+=vec3(1.,.35,.05)*smoothstep(.9,.0,length(pp))*.0;
    add=exp(-max(0.,sd)*4.)*(1.-a)*(.20+.22*beat);
    c=vec3(1.,.4,.08);
    mad=1.; eyeSize=1.1;
  } else if(kind==3){
    // plasma globe
    float rim=pow(max(0.,1.-n.z),1.8);
    col=vec3(.05,.05,.16)+vec3(.35,.6,1.)*rim*(.5+uAmb)+vLight*rim*.6;
    for(int i=0;i<4;i++){
      float an=t*9.+float(i)*1.571+uTime*(.7+.35*float(i))*(i%2==0?1.:-1.);
      vec2 b=rot(-an)*p;
      float w=(noise(vec2(b.x*5.-uTime*6.,float(i)*7.+uTime*2.))-.5)*.55*b.x;
      float f=exp(-abs(b.y-w)*26.)*step(0.,b.x)*smoothstep(1.,.85,d);
      col+=mix(vec3(.45,.75,1.),vec3(1.,.95,.6),f)*f*1.9;
    }
    col+=vec3(1.,.95,.75)*exp(-d*d*26.)*1.6;
    col+=glints(n,.03);
    add=exp(-max(0.,d-1.)*4.5)*(1.-a)*.30; c=vec3(.5,.75,1.);
    face=false;
  } else if(kind==4){
    // cut crystal
    float spin=t*6.+uTime*.5;
    float an=atan(q.y,q.x)-spin, seg=TAU/7.;
    float id2=floor(an/seg), ca=(id2+.5)*seg;
    vec2 fd=vec2(cos(ca+spin),sin(ca+spin));
    float e=dot(q,fd);
    float sd=e-1.16; a=cover(sd);
    float table=step(e,.56);
    vec3 fn=normalize(mix(vec3(fd*.80,.62),vec3(0,0,1),table));
    float tw=.5+.5*sin(uTime*3.+id2*2.3+t*20.);
    float kd=max(0.,dot(fn,KEY));
    vec3 dk=pow(c,vec3(1.8))*.7;
    col=mix(dk,c*1.1+.05,smoothstep(.15,.95,kd))*(.35+uAmb+uKey*kd*1.5)+c*vLight*(.5+max(0.,dot(fn,vDir)));
    col+=(c*.9+.2)*smoothstep(.2,1.,dot(q,-KEY.xy))*(1.-table)*.55;
    col+=vec3(1.)*pow(max(0.,dot(fn,normalize(KEY+vec3(0,0,1)))),10.)*(.25+.55*tw);
    float an2=fract(an/seg);
    float line=min(an2,1.-an2)*seg*length(q);
    col+=vec3(.55)*(1.-smoothstep(.0,.045,line))*(1.-table)+vec3(.5)*(1.-smoothstep(.0,.04,abs(e-.56)));
    col=mix(col,(c*.6+.4)*(.4+uAmb+uKey),table*.28);
    add=exp(-max(0.,sd)*5.)*(1.-a)*.16;
    face=false;
  } else if(kind==5){
    // three sharing one skin
    float best=-1.; vec2 bp=vec2(0.); vec3 bc=c; float near=9.;
    for(int i=0;i<3;i++){
      float an=uTime*1.1+t*6.+float(i)*2.0944;
      vec2 m=q-vec2(cos(an),sin(an))*.62;
      float r=.74, dd=length(m);
      near=min(near,dd-r);
      float z=sqrt(max(0.,r*r-dd*dd));
      if(z>best){ best=z; bp=m/r; bc=uCandy[(int(vMore.x)+i)%5]; }
    }
    a=cover(near);
    n=normalize(vec3(bp,sqrt(max(.0,1.-dot(bp,bp)))));
    col=jelly(n,bp,bc,1.)+glints(n,.10);
    p=bp; c=bc; eyeSize=1.1;
  } else if(kind==6){
    vec3 g=vec3(1.,.74,.20);
    col=mirror(n,g*1.08)*.75+jelly(n,p,g,.8)*.55;
    vec2 k=q-vec2(0.,-.92);
    k.y+=.10*k.x*k.x;
    float band=max(abs(k.x)-.66,abs(k.y+.02)-.15);
    float sp=1e3;
    for(int i=-1;i<2;i++){
      float cx=float(i)*.46, h=i==0?.80:.60;
      vec2 v=k-vec2(cx*1.18,-.12);
      float tri=max(abs(v.x-(-v.y)*float(i)*.20)*1.6+(-v.y)/h*.42-.42,v.y);
      sp=min(sp,tri*.7);
      sp=min(sp,length(k-vec2(cx*1.18+float(i)*h*.20,-.14-h))-.115);
    }
    float cd=min(band,sp);
    float ca=cover(cd);
    vec3 cn=normalize(vec3(k.x*.9,(k.y+.3)*.7,.75));
    vec3 cc=mirror(cn,vec3(1.,.78,.22))*.9+vec3(.60,.38,.04);
    for(int i=-1;i<2;i++) cc=mix(cc,mix(uCandy[i==0?0:3],vec3(1.),.15)*1.2,cover(length(k-vec2(float(i)*.40,-.01))-.085));
    col+=glints(n,.10);
    col=mix(col,vec3(.25,.12,.0),(1.-smoothstep(0.,.14,cd))*.45*a);
    col=mix(col,cc,ca); a=max(a,ca);
    face=ca<.5;
    float ray=.5+.5*cos(atan(q.y,q.x)*10.+uTime*1.3);
    add=exp(-max(0.,d-1.)*1.5)*(1.-a)*(.30+.22*ray)*smoothstep(2.3,1.6,d);
    c=vec3(1.,.72,.22);
  } else if(kind==8){
    // a drop of clear water: no face, a cold bright rim and a cross cut into it
    float w=1.+.035*sin(atan(p.y,p.x)*3.+uTime*2.6+t*9.)+.02*sin(atan(p.y,p.x)*5.-uTime*3.1);
    float dd=d/w; a=cover((dd-1.)*w);
    vec2 pn=p/w; n=vec3(pn,sqrt(max(0.,1.-dd*dd)));
    float rim=pow(max(0.,1.-n.z),1.5);
    vec3 cold=vec3(.30,.66,1.);
    col=cold*(.10+uAmb*.45+vLight*.4)+mix(cold,vec3(1.),.5)*rim*(1.15+uAmb*.6);
    col+=mix(cold,vec3(1.),.5)*caustic(pn,KEY.xy)*.75;
    vec2 x=abs(rot(.7854)*q);
    float cross_=min(max(x.x-.46,x.y-.085),max(x.y-.46,x.x-.085))-.03;
    col=mix(col,vec3(1.3),cover(cross_)*.96);
    col+=glints(n,.02)*1.1;
    float ring=abs(length(q)-1.30)-.045;
    float ra=cover(ring)*.85;
    col=mix(col,vec3(.72,.90,1.)*(1.05+.2*sin(uTime*3.)),ra*(1.-a));
    a=max(a*(.62+.38*max(rim,cover(cross_))),ra);
    face=false;
  } else {
    // the boss: a black heart with plates round it (0 a gap that turns, 1 plates that open and
    // shut, 2 no plates)
    int who=int(vCol.x+.5);
    float ang=vMore.x, gap=vMore.y, hp=vMore.z, hurt=vMore.w;
    float rim=pow(max(0.,1.-n.z),2.);
    float glow=.55+.45*sin(uTime*(3.+4.*(1.-hp)));
    vec3 hot=who==1?mix(vec3(.66,.22,1.),vec3(.35,.90,1.),1.-hp):who==2?mix(vec3(.10,.95,.42),vec3(.95,1.,.25),1.-hp):mix(vec3(1.,.22,.12),vec3(1.,.75,.25),1.-hp);
    col=mirror(n,who==1?vec3(.36,.22,.50):who==2?vec3(.18,.38,.32):vec3(.30,.26,.40))*.8;
    // cracks open as it weakens
    float cr=1.-abs(noise(p*3.1+7.)*2.-1.); cr=min(cr,1.02);
    float crack=smoothstep(.93-.10*(1.-hp),1.,cr)*smoothstep(1.,.7,d);
    col=mix(col,hot*(1.3+glow),crack*(.35+.65*(1.-hp)));
    col+=hot*rim*.55+vec3(1.)*hurt*.5;
    vec2 m=p-vec2(0.,.42); m.y-=m.x*m.x*.55;
    float mouth=max(abs(m.x)-.34,abs(m.y)-.055-hurt*.10);
    col=mix(col,hot*(1.5+glow*.5),cover(mouth)*.95);
    float teeth=step(.5,fract(m.x*9.))*cover(mouth);
    col=mix(col,vec3(.05,.02,.06),teeth*.75);
    col+=glints(n,.06)*.8;
    c=hot; mad=1.; eyeSize=1.15;
    vec3 ee; float ea=eyes(n,c,eyeSize,mad,ee);
    col=mix(col,ee,ea*a); face=false;
    add=exp(-max(0.,d-1.)*2.6)*(1.-a)*.34;
    // shield
    float rr=length(q), th=atan(q.y,q.x)-ang; th=atan(sin(th),cos(th));
    float half_=gap*.5;
    float edge=(abs(th)-half_)*rr;             // >0 on the plates
    float plates=max(abs(rr-1.47)-.15,-edge+.03);
    float arc=max(.05,TAU*.5-half_);
    float cell=abs(fract((abs(th)-half_)/arc*5.)-.5)*arc/5.*rr;
    plates=max(plates,cell-arc/10.*rr+.028);
    float pa=cover(plates);
    if(half_>3.05||who==2) pa=0.;
    if(pa>0.){
      vec2 rd=q/max(rr,1e-3);
      float across=(rr-1.47)/.17;
      vec3 pn=normalize(vec3(rd*across*.9,.72));
      vec3 steel=mirror(pn,vec3(.80,.86,1.))+vec3(.06,.07,.11);
      steel*=.72+.28*smoothstep(.0,-.05,plates);
      steel+=vec3(.9,.95,1.)*(1.-smoothstep(.0,.03,abs(plates+.035)))*.30;
      float rivet=length(vec2(cell-arc/10.*rr*.55,rr-1.47))-.035;
      steel*=1.-.5*cover(rivet);
      col=mix(col*a+hot*add,steel,pa); a=max(a,pa); add*=1.-pa;
    }
    // the way in
    if(who!=2&&pa<.5&&abs(th)<half_-.08&&rr>1.12&&rr<2.35){
      float f=fract((rr+abs(th)*.55)*2.1+uTime*1.5);
      float chev=smoothstep(.0,.12,f)*smoothstep(.42,.30,f)*smoothstep(2.35,1.7,rr)*smoothstep(1.12,1.3,rr)*(half_>3.05?1.:smoothstep(half_-.08,half_-.30,abs(th)));
      vec3 go=vec3(.25,1.,.72);
      col=mix(col*a,go*1.1,chev*.85); a=max(a,chev*.85);
    }
  }
  if(face){ vec3 e; float ea=eyes(n,c,eyeSize,mad,e); col=mix(col,e,ea); col+=glints(n,.09)*ea*.15; }
  // steel band over whatever it guards
  if(kind==0&&vMore.x>1.5){
    float rr=length(q), across=(rr-1.02)/.15;
    float ring=abs(rr-1.02)-.145;
    float ra=cover(ring);
    vec2 rd=q/max(rr,1e-3);
    vec3 rn=normalize(vec3(rd*across*.95,.62));
    float kd=max(0.,dot(rn,KEY)), ks=pow(max(0.,dot(rn,normalize(KEY+vec3(0,0,1)))),18.);
    vec3 steel=vec3(.62,.67,.80)*(.18+uAmb*.8+uKey*kd*1.35+vLight*.6)+vec3(1.)*ks*.75;
    steel*=mix(1.,.55,smoothstep(.55,1.,abs(across)));
    float an=atan(q.y,q.x)+t*3.;
    float bolt=length(vec2((fract(an/TAU*6.)-.5)*TAU/6.*rr,rr-1.02))-.05;
    steel=mix(steel,steel*.35,cover(bolt));
    col=mix(col,steel,ra); a=max(a,ra);
  }
  if(a<.004&&add<.004) discard;
  vec3 out_=tone(col)*a+c*add*mix(1.,.55,uDark);
  o=vec4(out_,a);
}`;
