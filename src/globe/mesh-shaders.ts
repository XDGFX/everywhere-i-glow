import { FULL, type Shader } from "./shaders";

const V = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 px,mid;
uniform float rad,morph,wide,least,step_;
uniform mat3 turn;
uniform vec4 ups[64];
float up(int i){ return ups[i>>2][i&3]; }
// Directions as they are on screen: right, up and towards us.
vec3 at(vec3 fine,vec3 coarse){ return normalize(mix(coarse,fine,morph)+1e-9)*turn; }
vec2 screen(vec2 p){ return (mid+p*rad)/px*2.-1.; }
`;
const EDGE = V + `
layout(location=0) in vec3 f0;
layout(location=1) in vec3 c0;
layout(location=2) in vec3 f1;
layout(location=3) in vec3 c1;
layout(location=4) in vec3 f2;
layout(location=5) in vec3 c2;
layout(location=6) in vec3 f3;
layout(location=7) in vec3 c3;
layout(location=8) in float id;
uniform vec2 base;
// 0 for coasts and borders, 1 for shelves, 2 for uplands, 3 for studs.
uniform int kind;
const vec4 NONE=vec4(9,9,9,1);
// Which way is to the right of a line, on the ground. Corners are cut along the middle of the angle, so that strips meet.
vec3 aside(vec3 a,vec3 b,bool end){
  vec3 w=end?b:a, s=normalize(cross(b-a,w)), o=end?at(f3,c3)-b:a-at(f0,c0);
  if(dot(o,o)>1e-14){
    vec3 m=normalize(s+normalize(cross(o,w))+1e-6);
    s=m/max(dot(m,s),.5);
  }
  return s;
}
// How much higher the uplands stand here than the rest of the land.
float hill(int bits){ return kind==0||kind==2?float((bits>>18)&1)*.3+float((bits>>19)&1)*.22+float((bits>>20)&1)*.2:0.; }
// How far an island has grown out of the sea, or how much is left of a dot that gives way to an outline.
float grown(int bits){ return (bits&131072)!=0?morph:(bits&2097152)!=0?1.-morph:1.; }
// Half the width of an edge. Borders are never so thin that they come and go between pixels.
float broad(int l,int r,int bits){ return (kind==0&&l>0&&r>0?max(wide*1.12,least):wide)*min(1.,grown(bits)*2.); }
float tall(int i,float b){ return kind==0?(i==0?.42:1.42+hill(int(id))+up(i)):kind==1?b:b+hill(int(id))+up(i); }
`;

const windV = V + `
layout(location=0) in vec3 fine;
layout(location=1) in vec3 coarse;
layout(location=2) in float more;
uniform float height;
void main(){
  vec3 v=at(fine,coarse);
  float R=1.+(height+more)*step_;
  // Whatever is round the back is drawn in to the edge, and left out further on.
  vec2 p=v.z<0.?v.xy/max(length(v.xy),1e-6):v.xy;
  gl_Position=vec4(screen(p*R),v.z<0.?-4.*v.z:0.,1);
}
`;
const nothing = `#version 300 es
precision mediump float;
layout(location=0) out vec4 a;
layout(location=1) out vec4 b;
void main(){ a=b=vec4(0); }
`;
const coverV = `#version 300 es
in vec2 corner;
uniform float height;
void main(){ gl_Position=vec4(corner,1.-2.*height,1); }
`;
const coverF = `#version 300 es
precision highp float;
uniform vec4 lean,tone;
layout(location=0) out vec4 a;
layout(location=1) out vec4 b;
void main(){ a=lean; b=tone; }
`;

const edgeV = EDGE + `
uniform int back;
uniform sampler2D tones;
flat out vec3 one,two;
flat out vec4 rise; // heights either side, without and with countries raised
flat out float slope,border,steep;
out vec3 v;
out float across;
void main(){
  int bits=int(id), l=bits&255, r=(bits>>8)&255;
  gl_Position=NONE;
  if((bits&65536)!=0) return;
  float L=tall(l,base.x), R=tall(r,base.y);
  // Over the horizon only cliffs show, not the lines between level ground.
  if(back==1&&abs(L-R)<.05) return;
  vec3 a=at(f1,c1), b=at(f2,c2);
  vec3 t=b-a;
  if(dot(t,t)<1e-14||(back==1?min(a.z,b.z)>=0.||max(a.z,b.z)<-.33:min(a.z,b.z)<0.)) return;
  bool end=gl_VertexID>=2;
  vec3 w=end?b:a, s=aside(a,b,end);
  float k=float(gl_VertexID&1), h=mix(L,R,k), by=broad(l,r,bits);
  v=normalize(w+s*(k*2.-1.)*by)*(1.+h*step_);
  gl_Position=vec4(screen(v.xy),1.-2.*(back==1?0.:h+.004)/6.,1);
  across=k;
  float bl=kind==0?(l==0?.42:1.42+hill(bits)):base.x+hill(bits), br=kind==0?(r==0?.42:1.42+hill(bits)):base.y+hill(bits);
  rise=vec4(bl,br,L,R);
  steep=step_/(2.*by);
  slope=(R-L)*steep;
  border=kind==0&&l>0&&r>0?1.:0.;
  one=kind==0?(l>0?texelFetch(tones,ivec2(l,0),0).rgb:texelFetch(tones,ivec2(r,0),0).rgb):vec3(0);
  two=kind==0?(r>0?texelFetch(tones,ivec2(r,0),0).rgb:one):kind==3?texelFetch(tones,ivec2(r,0),0).rgb:vec3(0);
  if(kind==3) one=two;
}
`;
const edgeF = `#version 300 es
precision highp float;
precision highp int;
flat in vec3 one,two;
flat in vec4 rise;
flat in float slope,border,steep;
in vec3 v;
in float across;
uniform float rad;
uniform int back,kind;
layout(location=0) out vec4 a;
layout(location=1) out vec4 b;
void main(){
  if(back==1&&dot(v.xy,v.xy)<1.) discard;
  float u=clamp(across,0.,1.), k=u*u*(3.-2.*u), d=abs(u-.5)*2.;
  // Which way it runs uphill, along the ground.
  vec2 g=vec2(dFdx(across),dFdy(across));
  vec3 n=normalize(v);
  vec3 up_=vec3(g,0)-n*dot(vec3(g,0),n);
  up_/=max(length(up_),1e-9);
  float s=slope*6.*u*(1.-u);
  float line=border*(1.-smoothstep(.4,1.,d));
  // Borders are cut a little way into the land.
  float x=clamp((d-.4)/.6,0.,1.);
  s+=border*steep*.12*20.*x*(1.-x)*sign(u-.5);
  vec2 lean=-up_.xy*s;
  a=vec4(lean/(1.+length(lean))*.5+.5,(mix(rise.z,rise.w,k)-.12*line)/6.,1);
  // Uplands leave the colour of what they stand on.
  vec3 t=floor((u<.5?one:two)*5.+.5);
  b=kind==2?vec4(0):vec4((mix(rise.x,rise.y,k)-.12*line)/3.2,line,(t.r*36.+t.g*6.+t.b)/255.,1);
}
`;

const sweepV = EDGE + `
uniform vec3 sun;
out float height;
void main(){
  int bits=int(id), l=bits&255, r=(bits>>8)&255;
  gl_Position=NONE;
  if((bits&65536)!=0) return;
  float L=tall(l,kind==1?base.x:0.), R=tall(r,base.y), H=max(L,R);
  // An island casts more of a shadow as it grows.
  H=mix(min(L,R),H,smoothstep(.1,.8,grown(bits)));
  if(kind==0&&abs(L-R)<.01) return;
  vec3 a=at(f1,c1), b=at(f2,c2);
  if(max(a.z,b.z)<-.2) return;
  if(dot(b-a,b-a)<1e-14) return;
  // It hangs from the top of the slope.
  float by=broad(l,r,bits);
  vec3 w=normalize((gl_VertexID<2?a:b)+aside(a,b,gl_VertexID>=2)*(R>L?by:-by));
  float down=float(gl_VertexID&1), c=dot(w,sun);
  // Where the sun is too low there is no telling how far a shadow goes, nor any light for it to take away.
  float far=min(H*step_/max(c,.12),step_*12.);
  // A small island's shadow is only a few times as long as the island, or it would be a needle.
  int small=(bits>>22)&3;
  if(small>0) far=min(far,small==1?.004:small==2?.009:.018);
  float drop=min(H,far*c/step_);
  vec3 v=w*(1.+H*step_)-sun*far*down;
  // A border's groove goes into shadow bit by bit as one side rises above the other.
  height=H-drop*down-.05-(kind==0&&l>0&&r>0?.15*(1.-smoothstep(0.,.25,abs(L-R))):0.);
  gl_Position=vec4(screen(v.xy),c<-.1?9.:.98-1.8*v.z,1);
}
`;
const sweepF = `#version 300 es
precision highp float;
in float height;
out vec4 o;
void main(){ o=vec4(height,0,0,1); }
`;

const spread = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D src,shadow;
uniform int first;
uniform vec2 dir;
uniform float step_;
out vec4 o;
void main(){
  // Beside how tall the surroundings are goes how high the ground itself is, for telling where it was in the last picture.
  if(first==1){
    float t=0.,w=0.;
    for(int i=-6;i<=6;i++){ float x=float(i)*.45, g=exp(-x*x*.5); t+=g*texture(src,uv+dir*x).b; w+=g; }
    o=vec4(t/w*6.,texture(src,uv).b*6.*step_,0,1);
  }
  else {
    float t=0.,w=0.;
    for(int i=-6;i<=6;i++){ float x=float(i)*.45, g=exp(-x*x*.5); t+=g*texture(src,uv+dir*x).r; w+=g; }
    o=vec4(t/w,texture(src,uv).g,0,1);
  }
}
`;

export const MESH = {
  wind: { name: "wind", vs: windV, fs: nothing } as Shader,
  cover: { name: "cover", vs: coverV, fs: coverF } as Shader,
  edge: { name: "edge", vs: edgeV, fs: edgeF } as Shader,
  sweep: { name: "sweep", vs: sweepV, fs: sweepF } as Shader,
  spread: { name: "spread", vs: FULL, fs: spread } as Shader,
};
