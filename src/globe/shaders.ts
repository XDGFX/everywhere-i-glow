import { TAIL } from "../light";
import { lin } from "./vector";

/** The most lights an island can show. */
export const LAMPS = 96;
/** How far an island's picture reaches either side of its middle, where 1 is the edge of its land, and how far it leans back. */
export const WIDE = 1.32, TILT = 0.64;

export type Shader = { name: string; vs: string; fs: string };

/** Lets shaders name colours as C(0xrrggbb), worked out here rather than at every pixel. */
const coloured = (glsl: string) => glsl.replace(/C\((0x[0-9a-f]{6})\)/g, (_, hex) => `vec3(${lin(+hex).map((v) => v.toFixed(5))})`);

/** Lights are added up as metaballs: the ground is lit where the sum passes 1, so near ones flow together and a lone one keeps its reach. */
const POOL = `
float pool(float d,float reach,float blend){
  return max(exp(min((reach-d)/blend,4.))-exp(-${TAIL}.),0.);
}
// How far inside the edge of the lit ground a sum is.
float inside(float sum,float blend){
  return log(max(sum,1e-3))*blend;
}
`;
/** Lit ground, from its edge to deep inside. */
const GOLD = "mix(C(0xffbc58)*2.3,C(0xffe6a6)*3.2,warm)";

const FULL = `#version 300 es
in vec2 a;
out vec2 uv;
void main(){
  uv=a*.5+.5;
  gl_Position=vec4(a,0,1);
}
`;

const H = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
in vec2 uv;
const float PI=3.14159265;
`;

const TERRAIN = `
uniform sampler2D high;
uniform float lod;
const float STEP=.02,DEEP=.42,WATER=.52;
// Countries near the middle of the view stand proud. Their heights are written into a copy of the map, so looking them up
// costs nothing extra; base_ is the map without them, and the peak is the most any of them is raised.
uniform float peak;
#define TALL (2.2+peak)
vec2 toUv(vec3 w){
  return vec2(atan(w.y,w.x)/(2.*PI)+.5, asin(clamp(w.z,-1.,1.))/PI+.5);
}
vec3 toDir(vec2 t){
  float o=(t.x-.5)*2.*PI, l=(t.y-.5)*PI;
  return vec3(cos(l)*cos(o),cos(l)*sin(o),sin(l));
}
vec4 smoothAt(sampler2D s,vec2 t,float L){
  vec2 z=vec2(textureSize(s,int(L+.5))),p=t*z-.5,f=fract(p);
  p-=f;
  vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, k=c+d;
  vec2 l=(p-.5+b/g)/z, h=(p+1.5+d/k)/z;
  return g.y*(g.x*textureLod(s,l,L)+k.x*textureLod(s,vec2(h.x,l.y),L))+k.y*(g.x*textureLod(s,vec2(l.x,h.y),L)+k.x*textureLod(s,h,L));
}
vec4 smoothTex(sampler2D s,vec2 t){
  return smoothAt(s,t,0.);
}
float level(vec2 t){
  return textureLod(high,t,lod).r;
}
bool flat_(vec2 t){
  vec2 e=1.5/vec2(textureSize(high,int(lod+.5)));
  return abs(level(t+e)-level(t-e))+abs(level(t+vec2(e.x,-e.y))-level(t+vec2(-e.x,e.y)))<.004;
}
float fine(vec2 t){
  return smoothAt(high,t,lod).r;
}
void frame(vec3 w,out vec3 e,out vec3 n){
  e=normalize(vec3(-w.y,w.x,1e-6));
  n=cross(w,e);
}
vec3 normalAt(vec3 w,vec2 u,float eps){
  vec3 e,n;
  frame(w,e,n);
  vec2 dx_=vec2(eps/(2.*PI*max(sqrt(1.-w.z*w.z),.02)),0.), dy_=vec2(0.,eps/PI);
  float dx=fine(u+dx_)-fine(u-dx_), dy=fine(u+dy_)-fine(u-dy_);
  return normalize(w-(e*dx+n*dy)*STEP/(2.*eps));
}
// The way from one map point to another, the short way round. Rays look positions up once a stretch and slide between.
vec2 way(vec2 a,vec2 b){
  vec2 d=b-a;
  d.x-=floor(d.x+.5);
  return d;
}
`;

const blur = H + `
uniform sampler2D src;
uniform vec2 dir;
uniform float km;
out vec4 o;
void main(){
  float c=max(cos((uv.y-.5)*PI),.04);
  vec2 s=dir.x>0.?vec2(km/40030./c,0.):vec2(0.,km/20015.);
  float t=0.,w=0.;
  for(int i=-10;i<=10;i++){
    float x=float(i)*.27, g=exp(-x*x*.5);
    t+=g*min(texture(src,uv+s*x).r,1.);
    w+=g;
  }
  o=vec4(t/w,0,0,1);
}
`;

const build = H + `
uniform sampler2D shore,in1,in2,in3,shelf,line,stud;
out vec4 o;
float k(sampler2D s){
  return smoothstep(.2,.8,texture(s,uv).r);
}
void main(){
  float c=k(shore), s=texture(shelf,uv).r*3., h=.42*max((floor(s)+smoothstep(.2,.8,fract(s)))/3.,c)+c+c*(.3*k(in1)+.22*k(in2)+.2*k(in3));
  o=vec4(mix(h-.12*c*smoothstep(.12,.55,texture(line,uv).r),max(h,1.42)+.4,smoothstep(.3,.7,texture(stud,uv).r)),0,0,1);
}
`;

const ambient = H + TERRAIN + `
uniform sampler2D line;
out vec4 o;
void main(){
  vec3 w=toDir(uv),e,n;
  frame(w,e,n);
  float h0=level(uv)*STEP, a=0.;
  for(int i=0;i<14;i++){
    float t=float(i)*PI/7.;
    vec3 d=cos(t)*e+sin(t)*n;
    float m=0.;
    for(int j=1;j<=8;j++){
      float x=.0022*pow(1.55,float(j-1));
      m=max(m,(level(toUv(normalize(w+d*x)))*STEP-h0-x*x*.5)/x);
    }
    a+=m/sqrt(1.+m*m);
  }
  o=vec4(1.-.85*a/14.,smoothstep(.12,.6,texture(line,uv).r),0,1);
}
`;

const tallest = H + `
uniform sampler2D src;
uniform vec2 dir;
out vec4 o;
void main(){
  float c=max(cos((uv.y-.5)*PI),.04), m=0.;
  vec2 s=dir.x>0.?vec2(min(65./40030./c,.4),0.):vec2(0.,65./20015.);
  for(int i=-20;i<=20;i++) m=max(m,textureLod(src,uv+s*float(i)/20.,0.).r);
  o=vec4(m,0,0,1);
}
`;

const sort = H + `
uniform sampler2D src;
out vec4 o;
int who(ivec2 p){
  ivec3 c=ivec3(texelFetch(src,clamp(p,ivec2(0),textureSize(src,0)-1),0).rgb*255.+.5);
  return c.g==(c.r*89)%256&&c.b==(c.r*157)%256?c.r:0;
}
void main(){
  ivec2 p=ivec2(uv*vec2(textureSize(src,0)));
  int w=who(p), best=99;
  if(w==0) for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    int d=x*x+y*y;
    if(d<best){
      int n=who(p+ivec2(x,y));
      if(n>0){
        w=n;
        best=d;
      }
    }
  }
  o=vec4(float(w)/255.,0,0,1);
}
`;

const pair = H + `
uniform sampler2D src;
out vec4 o;
int who(ivec2 p){
  ivec2 z=textureSize(src,0);
  return int(texelFetch(src,ivec2((p.x+z.x)%z.x,clamp(p.y,0,z.y-1)),0).r*255.+.5);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int c=who(p);
  bool same=true;
  for(int i=0;i<16&&same;i++){
    float a=float(i)*PI/4.;
    same=who(p+ivec2(round((i<8?4.:2.)*vec2(cos(a),sin(a)))))==c;
  }
  if(same){
    o=vec4(vec2(c)/255.,1,1);
    return;
  }
  int k[4]=int[4](0,0,0,0);
  float v[4]=float[4](0.,0.,0.,0.);
  for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){
    int n=who(p+ivec2(x,y));
    if(n==0) continue;
    float w=exp(-float(x*x+y*y)/7.);
    for(int i=0;i<4;i++){
      if(k[i]==0) k[i]=n;
      if(k[i]==n){
        v[i]+=w;
        break;
      }
    }
  }
  int a=0;
  for(int i=1;i<4;i++) if(v[i]>v[a]) a=i;
  int b=a==0?1:0;
  for(int i=0;i<4;i++) if(i!=a&&v[i]>v[b]) b=i;
  if(v[b]==0.){
    k[b]=k[a];
  }
  o=vec4(float(k[a])/255.,float(k[b])/255.,v[a]/max(v[a]+v[b],1e-6),1);
}
`;

const LOOK = `
uniform sampler2D src,ids;
uniform vec4 ups[64];
uniform vec2 by;
out vec4 o;
float up(float v){
  int i=int(v*255.+.5);
  return ups[i>>2][i&3];
}
`;

const tileV = `#version 300 es
in vec2 a;
layout(location=3) in vec2 tile;
uniform vec2 grid;
out vec2 uv;
void main(){
  uv=(tile+a*.5+.5)/grid;
  gl_Position=vec4(uv*2.-1.,0,1);
}
`;

const stage = H + LOOK + `
void main(){
  float h=texelFetch(src,ivec2(gl_FragCoord.xy),0).r;
  if(h>.72){
    vec3 q=textureLod(ids,uv,0.).rgb;
    h+=mix(up(q.g),up(q.r),smoothstep(.22,.78,q.b))*smoothstep(.72,1.32,h);
  }
  o=vec4(h,0,0,1);
}
`;

const stageTall = H + LOOK + `
void main(){
  float m=0.;
  vec2 s=vec2(min(by.x/max(cos((uv.y-.5)*PI),.04),.2),by.y);
  for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++) {
    vec2 q=textureLod(ids,uv+s*vec2(x,y)/3.,0.).rg;
    m=max(m,max(up(q.r),up(q.g)));
  }
  ivec2 f=ivec2(gl_FragCoord.xy)*2;
  o=vec4(max(max(texelFetch(src,f,0).r,texelFetch(src,f+ivec2(1,0),0).r),max(texelFetch(src,f+ivec2(0,1),0).r,texelFetch(src,f+1,0).r))+m,0,0,1);
}
`;

const lampV = `#version 300 es
in vec2 a;
uniform vec3 at;
uniform vec2 box;
out vec2 uv;
void main(){
  vec2 c=at.xy+a*box;
  uv=c+vec2(at.z,0);
  gl_Position=vec4(uv*2.-1.,0,1);
}
`;

const RING = `
const float R0=.55,R1=1.42;
`;

const air = H + RING + `
uniform vec3 sun;
out vec4 o;
const float KM=318.55,TOP=1.408,DENS=7.;
const vec3 BR=vec3(5.802,13.558,33.1)*1e-3,BO=vec3(.65,1.881,.085)*1e-3;
vec3 rho(float r){
  float h=max(r-1.,0.)*KM;
  return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));
}
vec3 ext(vec3 d){
  return DENS*(BR*d.x+.5*4.44e-3*d.y)+BO*d.z;
}
void main(){
  float th=uv.x*2.*PI,q=mix(R0,R1,uv.y);
  vec2 p=q*vec2(cos(th),sin(th));
  float zt=sqrt(max(TOP*TOP-q*q,0.)),zb=q<1.?sqrt(1.-q*q):-zt,ds=(zt-zb)/72.;
  vec3 acc=vec3(0),col=vec3(0);
  float c=-sun.z,g=.78;
  float pr=3./(16.*PI)*(1.+c*c),pm=3./(8.*PI)*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));
  for(int i=0;i<72;i++){
    vec3 x=vec3(p,zt-ds*(float(i)+.5));
    float r=length(x),b=dot(x,sun),D=-b+sqrt(max(b*b-r*r+TOP*TOP,0.));
    float clear=b<0.?(sqrt(max(r*r-b*b,0.))-1.)*KM:99.;
    float v=clamp(clear/1.5+.5,0.,1.);
    vec3 od=vec3(0);
    if(v>0.) for(int j=0;j<40;j++) od+=ext(rho(length(x+sun*D*(float(j)+.5)/40.)))*D/40.*KM;
    vec3 d=rho(r),k=ext(d)*ds*KM;
    acc+=k*.5;
    col+=exp(-acc-od)*v*ds*KM*DENS*(BR*pr*d.x+.5*3.996e-3*pm*d.y);
    acc+=k*.5;
  }
  o=vec4(1.-exp(-1.2*7.*col),1);
}
`;

const ink = H + RING + `
uniform sampler2D src;
out vec4 o;
vec3 C(float r,float g,float b){
  return pow(vec3(r,g,b)/255.,vec3(2.2));
}
vec3 tint(vec3 r){
  vec4 w=vec4(max(r.r-r.g,0.)*1.5,max(r.g-r.b,0.)*1.7,max(r.b-r.r,0.)*1.9,min(r.r,min(r.g,r.b))*.55);
  return (w.x*C(255.,127.,122.)+w.y*C(255.,196.,140.)+w.z*C(127.,140.,245.)+w.w*C(219.,166.,230.))/(w.x+w.y+w.z+w.w+1e-6);
}
float al(vec3 r){
  return clamp(max(r.r,max(r.g,r.b))*1.25,0.,1.)*.92;
}
void main(){
  float q=mix(R0,R1,uv.y),b=max(q,1.),m=0.;
  for(int i=0;i<40;i++) m=max(m,al(textureLod(src,vec2(uv.x,(b+.16*float(i)/40.-R0)/(R1-R0)),0.).rgb));
  vec3 r=texture(src,uv).rgb;
  float a=q<1.?max(m*exp(-(1.-q)/.05)*.75,al(r)):m;
  vec3 c=tint(r);
  if(q<1.002) c=mix(c,tint(textureLod(src,vec2(uv.x,(1.004-R0)/(R1-R0)),0.).rgb)*.6+C(255.,138.,124.)*.4,clamp((1.002-q)/.002,0.,1.));
  o=vec4(c,a);
}
`;

/** Fine paper grain. It is laid on the surface, so it turns with it, and stays the same size on screen by trading one
 *  scale for the next as you zoom. */
const GRAIN = `
uniform highp sampler3D grain;
uniform float rough;
float tooth(vec3 w,float fine_){
  float l=log2(fine_), a=floor(l), t=smoothstep(.2,.8,l-a);
  vec3 q=w*exp2(a)/64.;
  return (mix(texture(grain,q).r,texture(grain,q*2.+.37).r,t)-.5)*2./sqrt(1.-2.*t+2.*t*t);
}
`;

const TONE = `
vec3 tone(vec3 c){
  float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;
  c-=f;
  float p=max(c.r,max(c.g,c.b));
  if(p>=.76){
    float n=1.-.0576/(p-.52);
    c*=n/p;
    c=mix(vec3(n),c,1./(.15*(p-n)+1.));
  }
  c=max(c,0.);
  return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}
`;

const main = H + TERRAIN + RING + TONE + POOL + `
uniform float blend;
uniform vec4 morning;
uniform sampler2D ao,ring,area,mine,near_,tall,base_;
float tallAt(vec2 t){
  return textureLod(tall,t,0.).r;
}
uniform vec4 flood;
uniform vec2 filling;
uniform vec2 dawn;
uniform vec2 px,mid;
uniform float rad;
uniform mat3 turn;
uniform int still;
out vec4 o;
vec3 C(int h){
  vec3 c=vec3(h>>16&255,h>>8&255,h&255)/255.;
  return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));
}
float glint;
// A quarter-size pass goes first and notes each point's shadow and height. Where its neighbours all agree the answer is
// reused; only pixels near an edge, of land or of shadow, are worked out in full.
uniform sampler2D scout;
uniform int scouted;
vec2 found,span;
vec2 ask(vec2 f){
  vec2 d=.85/vec2(textureSize(scout,0)), t=f/px;
  vec2 a=textureLod(scout,t+d,0.).rg, b=textureLod(scout,t-d,0.).rg, c=textureLod(scout,t+vec2(d.x,-d.y),0.).rg, e=textureLod(scout,t+vec2(-d.x,d.y),0.).rg;
  vec2 lo=min(min(a,b),min(c,e)), hi=max(max(a,b),max(c,e));
  span=vec2(lo.y,hi.y);
  return vec2(lo.x>.999?1.:hi.x<.001?0.:.5, hi.y-lo.y<4e-4?(hi.y+lo.y)*.5:-9.);
}
vec3 shade(vec2 f){
  vec2 p=(f-mid)/rad;
  float q=length(p);
  glint=0.;
  found=vec2(.5,-9.);
  float t=pow(f.y/px.y,.78)*2.;
  vec3 col=t<1.?mix(C(0xf7b9a4),C(0xa9648f),t):mix(C(0xa9648f),C(0x2b2262),t-1.);
  float O=1.+TALL*STEP;
  // The whole sky lifts evenly from black to a dim plum before its own colours arrive, and amber spills in from the sun's side.
  if(morning.w<1.){
    col=mix(C(0x2a1a4e)*.55,col*mix(vec3(.8,.45,1.),vec3(1),morning.w*morning.w),smoothstep(.35,1.,morning.w))*smoothstep(0.,.55,morning.w);
    vec2 g=p-vec2(-.7541,.6568)*.95;
    col+=C(0xff9a5e)*.42*exp(-dot(g,g)*1.3)*morning.z*morning.z*(1.-morning.z)*6.75*(1.-morning.w*.5);
  }
  if(q<O){
    float zt=sqrt(O*O-q*q), zb=q<1.?sqrt(1.-q*q):-zt;
    // past the edge, look on over the horizon, so land rises smoothly instead of popping up
    float z=zt,last=zt;
    bool hit=false;
    vec3 w;
    vec2 told=scouted==1?ask(f):vec2(.5,-9.);
    bool easy=told.y>-1.&&1.+told.y>q;
    int N=q<.95?int(mix(8.,24.,smoothstep(.45,.95,q))):140;
    // looking straight down needs few steps
    // Even where neighbours disagree, their lowest and highest say how far to look.
    bool near=!easy&&q<.95&&span.x>-1.&&scouted==1;
    if(near){
      float top=1.0008+max(span.y,tallAt(toUv(turn*vec3(p,sqrt(1.-q*q))))*STEP);
      zt=min(zt,sqrt(top*top-q*q));
      zb=sqrt(max((.997+span.x)*(.997+span.x)-q*q,0.));
      z=last=zt;
      N=8;
    }
    vec2 kl=toUv(turn*normalize(vec3(p,zt))), kh=kl;
    if(easy) hit=true;
    else if(q<.95){
      int M=(N+3)/4;
      vec2 ka=kl;
      for(int i=0;i<M&&!hit;i++){
        float za=mix(zt,zb,float(i)/float(M)), ze=mix(zt,zb,float(i+1)/float(M));
        vec2 d=way(ka,toUv(turn*normalize(vec3(p,ze))));
        for(int j=1;j<=4;j++){
          float t=float(j)*.25;
          z=mix(za,ze,t);
          kh=ka+d*t;
          if(sqrt(q*q+z*z)-1.<=level(kh)*STEP+1e-5){
            hit=true;
            break;
          }
          last=z;
          kl=kh;
        }
        ka+=d;
      }
    }
    // Near the edge the view skims the ground: stride over what is empty and tread finely where anything stands.
    else for(int i=0;i<N&&z>zb;i++){
      vec3 v=vec3(p,z);
      float R=length(v);
      vec2 k=toUv(turn*(v/R));
      bool clear=tallAt(k)*STEP<R-1.;
      kh=kl+way(kl,k);
      if(!clear&&R-1.<=level(k)*STEP+1e-5){
        hit=true;
        break;
      }
      last=z;
      kl=kh;
      z=max(z-(clear?.008:.003),zb);
    }
    const float RW=1.+WATER*STEP;
    if(hit||q<RW){
      float a=last,b=z;
      bool even=false;
      if(easy) b=sqrt((1.+told.y)*(1.+told.y)-q*q);
      else for(int i=0;i<5;i++){
        float m=(a+b)*.5;
        vec2 k=mix(kl,kh,last==z?1.:(m-last)/(z-last));
        if(sqrt(q*q+m*m)-1.<=level(k)*STEP) b=m;
        else a=m;
      }
      vec3 v=vec3(p,b);
      w=turn*normalize(v);
      float under=clamp(WATER-(length(v)-1.)/STEP,0.,WATER);
      vec3 top_=turn*vec3(p,sqrt(max(RW*RW-q*q,0.)))/RW;
      vec2 u=toUv(w);
#ifdef SCOUT
      even=true;
      float l=level(u), own_l=l;
      vec3 n=w;
#else
      even=flat_(u);
      float l=even?level(u):fine(u), own_l=peak>0.?(even?textureLod(base_,u,lod).r:smoothAt(base_,u,lod).r):l;
      vec3 n=!even?normalAt(w,u,max(.0005,.7/rad)):w;
#endif
      vec3 vn=n*turn, vw=w*turn;
      vec2 ao_=textureLod(ao,u,0.).rg;
      vec4 lit_=textureLod(area,u,0.);
      float depth=inside(lit_.a,blend), been=smoothstep(-1.2/rad,1.2/rad,depth), faint=smoothstep(-1.2/rad,1.2/rad,inside(lit_.g,blend)), warm=lit_.b/max(lit_.a,1e-3)*smoothstep(0.,blend*1.4,depth), a0=ao_.r, is=smoothstep(DEEP+.03,DEEP+.2,own_l);
      // One hard sun, low over the shoulder. Follow it back out of the shell; anything in the way is a crisp shadow.
      vec3 SUN=vec3(vec2(-.7541,.6568)*sin(morning.x),cos(morning.x)), L=turn*SUN, g0=w*(1.+l*STEP+.0006);
      float cosw=dot(n,L), sun=smoothstep(-.01,.03,dot(w,L)), R1_=1.+TALL*STEP, bb=dot(g0,L);
      float run=min(-bb+sqrt(max(bb*bb-dot(g0,g0)+R1_*R1_,0.)),.2);
      found.y=length(v)-1.;
      float own_=sun;
      if(run<=.001) found.x=1.;
      if(cosw>0.&&sun>0.&&run>.001&&told.x!=.5) sun*=told.x;
      else if(cosw>0.&&sun>0.&&run>.001){
        sun=1.;
        float n=clamp(ceil(run/.012),4.,16.), hp=l*STEP, xp=0., zp=hp;
        bool known=true;
        vec2 ka=u;
        for(float i=0.;i<n&&sun>0.;i++){
          float xa=run*i/n, za=length(g0+L*xa)-1.;
          vec2 k0=ka, d=way(ka,toUv(normalize(g0+L*(xa+run/n))));
          ka+=d;
          // Nothing near this stretch is tall enough to matter, so step right over it.
          if(tallAt(k0+d*.5)*STEP<za){
            known=false;
            continue;
          }
          if(!known){
            hp=level(k0)*STEP;
            xp=xa;
            zp=za;
            known=true;
          }
          for(float q=1.;q<=5.;q++){
            float x=xa+run/n*q/5., R=length(g0+L*x), h=level(k0+d*q/5.)*STEP, gap=R-1.-h;
            // Ground that rose through the ray since the last look: find the cliff itself and measure there, so the shadow's edge doesn't step.
            if(h>zp&&h>hp+.0015){
              float a=xp,b=x;
              for(int j=0;j<4;j++){
                float m=(a+b)*.5;
                if(level(k0+d*(m-xa)*n/run)*STEP>(hp+h)*.5) b=m;
                else a=m;
              }
              gap=min(gap,length(g0+L*b)-1.-h);
            }
            sun=min(sun,smoothstep(-.0009,.0006,gap));
            if(sun<=0.) break;
            zp=R-1.;
            hp=h;
            xp=x;
          }
        }
        found.x=sun;
        sun*=own_;
      }
#ifdef SCOUT
      return vec3(0);
#endif
      sun*=smoothstep(0.,.15,morning.z);
      float key=max(cosw,0.)*sun;
      float own=0., allowed=0., whole=0.;
      if(is>0.){
        vec2 m=textureLod(mine,u,0.).rg;
        if(m.x>.01&&m.x<.99||m.y>.01&&m.y<.99) m=smoothTex(mine,u).rg;
        float new_=smoothstep(.3,.6,m.y-m.x), reached=smoothstep(0.,-.004,acos(clamp(dot(w,flood.xyz),-1.,1.))-flood.w);
        own=max(smoothstep(.3,.6,m.x),new_*max(filling.x,reached))*is;
        whole=max(smoothstep(.3,.6,min(m.x,m.y)),new_*filling.y*reached);
        allowed=max(smoothstep(.06,.15,m.x),new_);
      }
      float woken=dawn.y>=1.?1.:step(fract((atan(w.y,w.x)-dawn.x)/(2.*PI)),dawn.y);
      own*=woken;
      been=max(been,whole)*woken*is*allowed;
      faint*=woken*is*(1.-been);
      // Lit ground stands a step above the rest, and its shadow falls away from the sun.
      if(is>0.&&been<1.&&dawn.y>=1.){
        vec2 k=toUv(normalize(w+normalize(L-w*dot(w,L))*.011));
        vec2 m=textureLod(mine,k,0.).rg;
        key*=1.-.85*(1.-been)*smoothstep(-1.2/rad,1.2/rad,inside(textureLod(area,k,0.).a,blend))*smoothstep(.06,.15,max(m.x,m.y))*smoothstep(DEEP+.03,DEEP+.2,level(k));
      }
      vec3 clay=mix(mix(C(0xc3b6d3),C(0xdccfe2),smoothstep(DEEP+1.05,DEEP+1.28,own_l)),C(0xfdf4f4),smoothstep(DEEP+1.3,DEEP+1.62,own_l));
      vec3 base=mix(mix(C(0x5d528f),C(0x7a5f98),clamp(.5-.5*vw.y,0.,1.)),clay,is);
      // Each shelf is paler than the one below. The ones by lit land turn teal, with a clean edge at any zoom.
      float nr=is<1.?textureLod(near_,u,0.).r*woken:0., aa=max(9./rad,.0004), rise=clamp(own_l/DEEP,0.,1.);
      if(abs(nr-.08)<.05) nr=smoothTex(near_,u).r*woken;
      vec3 bed=mix(C(0x453a80),C(0xa79be0),rise*rise*.6+rise*.4);
      bed=mix(bed,C(0x7fb8bd),smoothstep(.08-aa,.08+aa,nr)*smoothstep(.72,.9,rise)*.85+smoothstep(.08-aa,.08+aa,nr)*smoothstep(.4,.55,rise)*(1.-smoothstep(.72,.9,rise))*.4);
      base=mix(bed,base,is);
      base*=1.-mix(.2,.07,smoothstep(.8,2.2,lod))*ao_.g*is;
      float night=1.-smoothstep(-.05,.4,dot(w,L));
      vec3 lightc=mix(mix(C(0xb4aee2)*.92,C(0xc6dcff)*1.3,faint),${GOLD},been);
      lightc=mix(lightc,C(0xf4dcc8)*.8,own*(1.-been)*.8);
      vec3 shade_=mix(C(0x5a4c9c)*.6,C(0x8d6a9e)*.62,max(been,own*.6))*morning.y;
      base*=1.+.25*max(l-own_l,0.);
      col=base*(lightc*max(key,been*.42*night*morning.y)+shade_*(.35+.65*a0)*(.75+.25*vw.y));
      // Unlit land runs from rosy near the sun to blue away from it.
      if(is>0.){
        float s=clamp(.5+.62*dot(f-px*vec2(.5,.55),vec2(-.45,.89))/px.y*1.25,0.,1.);
        col*=mix(vec3(1),mix(mix(vec3(.52,.62,1.12),vec3(1.38,.98,1.02),s),mix(vec3(.98,.80,.92),vec3(1.05,1.02,.98),s),max(been,own*.6)),is);
      }
      // The sea is a clear sheet over the shelves: deeper is hazier, and the sun catches its surface.
      if(under>0.&&own_l<DEEP+.5){
        vec3 vt=top_*turn;
        float day=max(dot(top_,L),0.)*sun, rim=pow(1.-clamp(vt.z,0.,1.),3.);
        float haze=1.-exp(-under*2.);
        vec3 body=C(0x8078c0);
        col=mix(col,body*(C(0xb4aee2)*day+shade_*.5),haze);
        glint=sun*morning.y*morning.y;
        col+=C(0xc58ac0)*rim*.12*morning.y;
      }
      col+=C(0x0a0a18)*(1.-morning.y);
    }
  }
  q/=1.+WATER*STEP;
  if(q<R1&&q>R0){
    vec4 a=texture(ring,vec2(atan(p.y,p.x)/(2.*PI)+1.,(q-R0)/(R1-R0)));
    a.a*=smoothstep(R0,R0+.12,q)*smoothstep(1.-3.2*morning.z,2.2-3.2*morning.z,dot(p/max(length(p),.01),vec2(-.7541,.6568)));
    col=mix(col,a.rgb,a.a);
    glint*=1.-a.a;
  }
  return col;
}
#ifdef SCOUT
void main(){
  shade(gl_FragCoord.xy);
  o=vec4(found,0,1);
}
#else
// How much sun reaches the sea here is kept beside the colour, for the glitter to be laid on afterwards.
void main(){
  vec2 f=gl_FragCoord.xy;
  vec3 c=vec3(0);
  float g=0.;
  if(still==1){
    for(int i=0;i<4;i++){
      c+=shade(f+(i==0?vec2(-.375,-.125):i==1?vec2(.125,-.375):i==2?vec2(.375,.125):vec2(-.125,.375)))*.25;
      g+=glint*.25;
    }
  } else {
    c=shade(f);
    g=glint;
  }
  o=vec4(c,g);
}
#endif
`;

const area = H + TERRAIN + POOL + `
uniform sampler2D mine;
uniform vec3 pos;
uniform float reach,blend,heat;
uniform int faint;
out vec4 o;
void main(){
  vec3 w=toDir(uv);
  float d=acos(clamp(dot(w,pos),-1.,1.)), bright=pool(d,reach,blend);
  if(bright<=0.) discard;
  float in_=step(d,reach)*smoothstep(.5,.8,textureLod(high,uv,1.).r);
  vec2 m=smoothstep(.06,.15,texture(mine,uv).rg);
  o=faint==1?vec4(0,bright,0,0):vec4(in_*max(m.r,m.g),0,bright*heat,bright);
}
`;

// Adds the land of every wholly lit country to what is in reach.
const wholly = H + TERRAIN + `
uniform sampler2D mine;
out vec4 o;
void main(){
  vec2 m=texture(mine,uv).rg;
  o=vec4(min(m.x,m.y),0,0,0);
}
`;

const starV = `#version 300 es
in vec2 a;
layout(location=3) in vec4 star;
uniform mat3 turn;
uniform vec2 px,mid;
uniform float rad,day;
out vec2 u;
out float c;
void main(){
  vec3 v=star.xyz*turn;
  vec2 at=mid+v.xy*2./(1.-v.z)*px.x*1.15;
  float r=max(px.x*.0013*(.7+.6*star.w),1.), q=length(at-mid)/rad;
  u=a;
  c=(.05+.5*star.w*star.w*star.w)*mix(1.6,smoothstep(1.02,1.14,q)*smoothstep(.42,.85,at.y/px.y),day);
  gl_Position=v.z>0.||q<1.009?vec4(9,9,9,1):vec4((at+a*r*2.)/px*2.-1.,0,1);
}
`;

const starF = `#version 300 es
precision highp float;
in vec2 u;
in float c;
out vec4 o;
void main(){
  o=vec4(vec3(.82,.87,1.)*c*max(exp(-dot(u,u)*4.)-.018,0.),0);
}
`;

const beadV = `#version 300 es
in vec2 a;
uniform vec2 px,at;
uniform float r;
out vec2 u;
void main(){
  u=a;
  gl_Position=vec4((at+a*r)/px*2.-1.,0,1);
}
`;

const beadF = `#version 300 es
precision highp float;
in vec2 u;
uniform vec3 rgb;
uniform float dim;
out vec4 o;
void main(){
  float k=smoothstep(1.,.55,length(u))*dim;
  o=vec4(rgb*k,k);
}
`;

const down = H + `
uniform sampler2D src;
out vec4 o;
void main(){
  vec2 d=1./vec2(textureSize(src,0));
  vec3 c=texture(src,uv).rgb*.5;
  for(int i=0;i<4;i++) c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.125;
  o=vec4(min(c,vec3(24.)),1);
}
`;

const up = H + `
uniform sampler2D src;
uniform float w;
out vec4 o;
void main(){
  vec2 d=1./vec2(textureSize(src,0));
  vec3 c=texture(src,uv).rgb*.25;
  for(int i=0;i<4;i++){
    vec2 a=i%2==0?vec2(1,0):vec2(0,1);
    a*=i<2?1.:-1.;
    c+=texture(src,uv+d*a).rgb*.125;
    c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.0625;
  }
  o=vec4(c*w,1);
}
`;

const final = H + TONE + GRAIN + `
uniform float dot_;
uniform sampler2D src,glow;
uniform float amount,time,rad;
uniform vec2 px,mid;
uniform mat3 turn;
out vec4 o;
// The slope of smooth noise: the way a small patch of sea leans.
float hash3(vec3 p){
  p=fract(p*vec3(.1031,.1130,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 lean(vec3 x){
  vec3 i=floor(x), f=x-i, u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=hash3(i),b=hash3(i+vec3(1,0,0)),c=hash3(i+vec3(0,1,0)),d=hash3(i+vec3(1,1,0)),e=hash3(i+vec3(0,0,1)),g=hash3(i+vec3(1,0,1)),h=hash3(i+vec3(0,1,1)),k=hash3(i+vec3(1,1,1));
  return du*vec3(mix(mix(b-a,d-c,u.y),mix(g-e,k-h,u.y),u.z), mix(mix(c-a,d-b,u.x),mix(h-e,k-g,u.x),u.z), mix(mix(e-a,g-b,u.x),mix(h-c,k-d,u.x),u.y));
}
vec3 waves(vec3 w,float size){
  vec3 q=w*size*vec3(.3,.3,1.);
  q.z+=.5*sin(q.x*1.3+q.y*1.7);
  return lean(q+7.+time*vec3(.10,.07,.16))+.6*lean(q*vec3(1.9,1.9,2.1)+31.+time*vec3(-.13,.17,-.21));
}
// Sun glitter: each small wave that happens to lean the right way flashes. Waves are long and thin and fixed to the globe,
// and the sun's reflection has one place on it, so coming closer only magnifies them. They slide through slowly changing
// noise in two directions at once, so each one swells, drifts and fades like a real wave.
float glitter(vec3 w,vec2 s){
  vec2 off=s-normalize(vec2(-.62,.54))*.47;
  float far=dot(off,off);
  if(far>.3) return 0.;
  vec3 g=(waves(w,64.)*.76+waves(w,128.)*.24)/.8;
  float miss=length((g*turn).xy*.25-off), soft=.03*clamp(px.x/rad/2.57,.15,1.);
  // edges stay sharp up close
  return .55*smoothstep(.055+soft,.055-soft,miss)*exp(-far*9.)*smoothstep(.3,.15,far)+.05*exp(-far*16.);
}
float hash(vec2 p){
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
void main(){
  vec4 c=texture(src,uv);
  vec2 s=(uv*px-mid)/rad/1.0104;
  if(c.a>.01&&dot(s,s)<1.) c.rgb+=vec3(1.,.823,.716)*c.a*glitter(turn*vec3(s,sqrt(1.-dot(s,s))),s);
  vec3 rgb=tone(c.rgb+texture(glow,uv).rgb*amount);
  if(rough>0.){
    float q=length(s), off=smoothstep(.86,.98,q), t=off>0.?tooth(vec3(gl_FragCoord.xy,9.)/px.x,px.x/dot_)*.5:0.;
    if(off<1.) t=mix(tooth(turn*vec3(s,sqrt(1.-q*q)),rad/dot_),t,off);
    rgb*=1.+rough*t;
  }
  o=vec4(rgb+(hash(gl_FragCoord.xy)-.5)/200.*step(.004,rgb.b),1);
}
`;

const copy = H + `
uniform sampler2D src;
out vec4 o;
void main(){
  o=texture(src,uv);
}
`;
const island = H + TONE + GRAIN + POOL + `
uniform float dot_;
uniform sampler2D land,high,wide;
uniform vec2 px,mid;
uniform float unit,yaw,blend,day;
uniform int still,count,visited,whole;
uniform vec3 flood;
uniform vec4 lamp[${LAMPS}];
uniform vec4 bead_[${LAMPS}];
out vec4 o;
const float TH=${TILT},TOP=.2,LOW=-.62,WIDE=${WIDE};
vec2 at(vec2 p){
  return p/(2.*WIDE)+.5;
}
float hash(vec2 p){
  return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float wave(vec2 p){
  return (sin(p.x*1.7+p.y*2.3)+sin(p.y*1.9-p.x*2.7+1.3)+sin(p.y*2.1+p.x*2.9+4.1))/3.;
}
float cutAt(vec2 p){
  return texture(land,at(p)).r;
}
// The land with its high ground, standing on one wider step of the shelf it was cut from.
float top(vec2 p){
  float m=smoothstep(.42,.58,cutAt(p)), s=texture(high,at(p)).r*3.;
  return max(mix(LOW,-.06,smoothstep(.30,.33,texture(wide,at(p)).r)),mix(LOW,.05+.04*(floor(s)+smoothstep(.3,.7,fract(s))),m));
}
float under(vec2 p){
  float b=texture(wide,at(p)).r;
  vec2 c=p*5.5;
  return -.13-.30*smoothstep(.3,.95,b)*(.55+.9*noise(c))-.05*noise(c*2.7);
}
vec4 shade(vec2 f){
  vec2 s=(f-mid)/unit;
  float sn=sin(TH),cs=cos(TH),cy=cos(yaw),sy=sin(yaw);
  mat2 Y=mat2(cy,sy,-sy,cy);
  vec3 up=vec3(0,cs,sn), n_=vec3(0,-sn,cs);
  if(abs(s.x)>WIDE*1.42) return vec4(0);
  float t0=(TOP-s.y*sn)/cs, t1=(LOW-s.y*sn)/cs, last=t0, t=t0;
  bool hit=false;
  vec3 w;
  const int M=72;
  for(int i=0;i<=M;i++){
    t=mix(t0,t1,float(i)/float(M));
    w=vec3(s.x,0,0)+up*s.y+n_*t;
    vec2 p=Y*w.xy;
    if(w.z<=top(p)&&w.z>=under(p)){
      hit=true;
      break;
    }
    last=t;
  }
  if(!hit) return vec4(0);
  float a=last,b=t;
  for(int i=0;i<7;i++){
    float m=(a+b)*.5;
    w=vec3(s.x,0,0)+up*s.y+n_*m;
    vec2 p=Y*w.xy;
    if(w.z<=top(p)&&w.z>=under(p)) b=m;
    else a=m;
  }
  w=vec3(s.x,0,0)+up*s.y+n_*b;
  vec2 p=Y*w.xy;
  float h=top(p), e=.006;
  vec2 g=vec2(top(p+vec2(e,0))-top(p-vec2(e,0)),top(p+vec2(0,e))-top(p-vec2(0,e)))/(2.*e);
  bool side=w.z<h-.004||dot(g,g)>4.;
  g=g*Y;
  vec3 n=side?normalize(vec3(-g,1e-4)):normalize(vec3(-g,1.));
  vec3 L=normalize(vec3(-.62,0,0)+up*.54+n_*.56);
  float cosw=dot(n,L), sun=1.;
  if(cosw>0.) for(int i=1;i<=30;i++){
    vec3 q=w+n*(side?.02:.004)+L*(.012*float(i));
    if(q.z>TOP) break;
    sun=min(sun,smoothstep(-.003,.004,q.z-top(Y*q.xy)));
  }
  float key=max(cosw,0.)*sun, isLand=smoothstep(.45,.55,cutAt(p))*(side&&w.z<-.06?0.:1.), sum=0., cold=0., over=0., heat=0., ember=0., bead=0.;
  vec2 sunward=p+Y*vec2(-.75,.65)*.03;
  for(int i=0;i<count;i++){
    vec4 l=lamp[i];
    vec2 d2=p-l.xy;
    float d=length(d2);
    if(l.w>.5) cold+=pool(d,l.z,blend);
    else {
      float adds=pool(d,l.z,blend);
      sum+=adds;
      heat+=adds*bead_[i].y;
      over+=pool(length(sunward-l.xy),l.z,blend);
    }
    bead=max(bead,smoothstep(.013*bead_[i].x+1.5/unit,.013*bead_[i].x-1.5/unit,d)*(l.w>.5?.5:1.)*bead_[i].z);
    ember+=bead_[i].z*exp(-d*d/(.006*bead_[i].x));
  }
  float aa=1.2/unit, depth=inside(sum,blend), warm=heat/max(sum,1e-3)*smoothstep(0.,blend*1.4,depth), reached=smoothstep(.006,-.006,length(p-flood.xy)*(1.+.05*wave(p*6.))-flood.z), own=max(float(visited),reached)*isLand;
  float been=max(smoothstep(-aa,aa,depth),whole==1?1.:whole==2?reached:0.)*isLand, cool=smoothstep(-aa,aa,inside(cold,blend))*isLand*(1.-been);
  // Lit ground stands a step above the rest, and its shadow falls away from the sun.
  if(!side) key*=1.-.85*(1.-been)*smoothstep(-aa,aa,inside(over,blend))*smoothstep(.45,.55,cutAt(sunward));
  float lev=(h-.05)/.04;
  vec3 clay=mix(mix(C(0xc3b6d3),C(0xdccfe2),smoothstep(.3,.9,lev)),C(0xfdf4f4),smoothstep(1.2,2.6,lev)), base=mix(C(0x7d72bd),clay,isLand);
  if(side){
    float d=-w.z;
    base=d<.0?clay*.96:mix(base,mix(C(0x6f5fa8),C(0x4b3c86),smoothstep(.1,.42,d)),smoothstep(-.01,.03,d));
  }
  vec3 lightc=mix(mix(C(0xb4aee2)*.92,C(0xc6dcff)*1.3,cool),${GOLD},been);
  lightc=mix(lightc,C(0xf4dcc8)*.8,own*(1.-been)*.8);
  vec3 dim=mix(C(0x5a4c9c)*.6,C(0x8d6a9e)*.62,max(been,own*.6));
  vec3 c=base*(lightc*key+dim*(side?.8:1.));
  if(side) c+=base*C(0xe58a86)*.32*smoothstep(-.1,-.5,w.z);
  // the warm sky below lights the underside
  c*=mix(vec3(.90,.70,.95),vec3(1.05,1.02,.98),clamp(.5+.5*dot(s,vec2(-.45,.89)),0.,1.));
  // Before sunrise there is only what the lamps light, then the gold spreading from the last of them.
  if(day<1.) c=c*day*day+(1.-day)*base*(C(0x2a1a4e)*.1+C(0xffa24a)*(min(ember,1.2)*.9*isLand+(whole==2?reached*(side?.12:.62)*isLand+exp(-pow((length(p-flood.xy)-flood.z)*9.,2.))*isLand*1.4:0.)));
  if(!side) c=mix(c,C(0xfff0cf)*2.2,bead*isLand);
  return vec4(tone(c)*(1.+rough*tooth(vec3(p,w.z),unit/dot_)),1.);
}
void main(){
  vec2 f=gl_FragCoord.xy;
  vec4 c=vec4(0);
  if(still==1) for(int i=0;i<4;i++) c+=shade(f+(i==0?vec2(-.375,-.125):i==1?vec2(.125,-.375):i==2?vec2(.375,.125):vec2(-.125,.375)))*.25;
  else c=shade(f);
  o=c;
}
`;


const shader = (name: string, fs: string, vs = FULL): Shader => ({ name, vs, fs: coloured(fs) });
export const SHADERS = {
  blur: shader("blur", blur),
  build: shader("build", build),
  ambient: shader("ambient", ambient),
  tallest: shader("tallest", tallest),
  sort: shader("sort", sort),
  pair: shader("pair", pair),
  air: shader("air", air),
  ink: shader("ink", ink),
  main: shader("main", main),
  final: shader("final", final),
  down: shader("down", down),
  up: shader("up", up),
  copy: shader("copy", copy),
  area: shader("area", area, lampV),
  wholly: shader("wholly", wholly),
  bead: shader("bead", beadF, beadV),
  star: shader("star", starF, starV),
  stage: shader("stage", stage, tileV),
  stageTall: shader("stageTall", stageTall, tileV),
  island: shader("island", island),
  scout: shader("scout", main.replace("300 es", "300 es\n#define SCOUT")),
};
