import { HEAD } from './common.js';

// Each blast is one quad: colour adds up, edge distance keeps the largest (union of discs).
export const LIGHT_VS = `${HEAD}
layout(location=0) in vec2 corner;
layout(location=1) in vec4 aBox;   // x y radius reach
layout(location=2) in vec4 aCol;   // rgb, 1 when it has an edge
out vec2 vP; flat out vec4 vBox; flat out vec4 vCol;
void main(){
  vP=corner*aBox.w; vBox=aBox; vCol=aCol;
  vec2 w=aBox.xy+vP;
  gl_Position=vec4(w*uView.xy+uView.zw,0,1);
}`;

export const LIGHT_FS = `${HEAD}
in vec2 vP; flat in vec4 vBox; flat in vec4 vCol;
out vec4 o;
void main(){
  float d=length(vP);
  float q=clamp(1.-d/vBox.w,0.,1.);
  float core=smoothstep(vBox.z*1.08+1.,vBox.z*.55,d);
  float f=q*q*q*.95+core*.55*vCol.a;
  float edge=vCol.a>.5?clamp(.5+(vBox.z-d)/(2.*RANGE),0.,1.):0.;
  o=vec4(vCol.rgb*f,edge);
}`;
