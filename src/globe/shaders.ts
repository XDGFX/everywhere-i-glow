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

export const FULL = `#version 300 es
in vec2 corner;
out vec2 uv;
void main(){
  uv=corner*.5+.5;
  gl_Position=vec4(corner,0,1);
}
`;

const H = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
const float PI=3.14159265;
`;

/** Where a direction is on a map of the whole Earth, and back. */
const MAP = `
vec2 world(vec3 w){
  return vec2(atan(w.y,w.x)/(2.*PI)+.5, asin(clamp(w.z,-1.,1.))/PI+.5);
}
vec3 toDir(vec2 t){
  float o=(t.x-.5)*2.*PI, l=(t.y-.5)*PI;
  return vec3(cos(l)*cos(o),cos(l)*sin(o),sin(l));
}
`;

const blur = H + `
uniform sampler2D src;
uniform vec2 dir;
uniform float km;
out vec4 o;
void main(){
  vec2 s=km*dir*vec2(1./40030./max(cos((uv.y-.5)*PI),.04),1./20015.);
  float t=0.,w=0.;
  for(int i=-10;i<=10;i++){
    float x=float(i)*.27, g=exp(-x*x*.5);
    t+=g*min(texture(src,uv+s*x).r,1.);
    w+=g;
  }
  o=vec4(t/w,0,0,1);
}
`;

const lampV = `#version 300 es
in vec2 corner;
uniform vec3 at;
uniform vec2 box;
out vec2 uv;
void main(){
  vec2 c=at.xy+corner*box;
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

/** How high the land and the sea's surface are, as shares of a cliff. */
const LEVEL = `
const float DEEP=.42,WATER=.52;
`;

/** Lights the globe, from what `mesh.ts` left at each spot: how it leans, how high it is, what is painted there, and shadows. */
const lit = H + MAP + RING + LEVEL + POOL + `
uniform float blend,step_,peak,rad,share;
uniform vec4 morning,flood;
uniform sampler2D ring,area,near_,leans,tones,shadow,hollows;
uniform vec3 filling;
uniform vec2 dawn,px,mid;
uniform mat3 turn;
// Where in each pixel to look, and how much this look counts towards the picture.
uniform vec2 nudge;
out vec4 o;
// How much sun reaches the sea is kept beside the colour, for the glitter to be laid on afterwards.
float glint;
// Reads a map between its spots without corners.
vec4 smoothTex(sampler2D s,vec2 t){
  vec2 z=vec2(textureSize(s,0)),p=t*z-.5,f=fract(p);
  p-=f;
  vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, k=c+d;
  vec2 l=(p-.5+b/g)/z, h=(p+1.5+d/k)/z;
  return g.y*(g.x*textureLod(s,l,0.)+k.x*textureLod(s,vec2(h.x,l.y),0.))+k.y*(g.x*textureLod(s,vec2(l.x,h.y),0.)+k.x*textureLod(s,h,0.));
}
vec3 tint(float v){ int i=int(v*255.+.5); return vec3(i/36,(i/6)%6,i%6)/5.; }
vec3 shade(vec2 f){
  vec2 p=(f-mid)/rad;
  float q=length(p);
  glint=0.;
  float t=pow(f.y/px.y,.78)*2.;
  vec3 col=t<1.?mix(C(0xf7b9a4),C(0xa9648f),t):mix(C(0xa9648f),C(0x2b2262),t-1.);
  // The whole sky lifts evenly from black to a dim plum before its own colours arrive, and amber spills in from the sun's side.
  if(morning.w<1.){
    col=mix(C(0x2a1a4e)*.55,col*mix(vec3(.8,.45,1.),vec3(1),morning.w*morning.w),smoothstep(.35,1.,morning.w))*smoothstep(0.,.55,morning.w);
    vec2 g=p-vec2(-.7541,.6568)*.95;
    col+=C(0xff9a5e)*.42*exp(-dot(g,g)*1.3)*morning.z*morning.z*(1.-morning.z)*6.75*(1.-morning.w*.5);
  }
  if(q<1.+(2.2+peak)*step_){
    float RW=1.+WATER*step_;
    ivec2 at=ivec2(gl_FragCoord.xy);
    vec4 N=texelFetch(leans,at,0), T=texelFetch(tones,at,0);
    float l=N.b*6., own_l=T.r*3.2;
    // Past the edge of the sea, land that has nothing under it is only a sliver of what lies over the horizon.
    if(q<RW||(l>0.&&textureLod(leans,(mid-nudge+p*mix(1.,RW/q,.5)*rad)/px,0.).b>0.)){
      float R=1.+l*step_;
      vec3 m=tint(T.b), vw=normalize(vec3(p,sqrt(max(R*R-q*q,0.))));
      // How far the ground leans is kept squeezed, as cliffs lean a great deal.
      vec2 lean=l>0.?N.rg*2.-1.:vec2(0);
      lean/=max(1.-length(lean),.02);
      vec3 vn=normalize(vw+vec3(lean,-dot(lean,vw.xy)/max(vw.z,.15)));
      vec3 w=turn*vw, n=turn*vn;
      float under=clamp(WATER-l,0.,WATER);
      vec3 top_=turn*vec3(p,sqrt(max(RW*RW-q*q,0.)))/RW;
      vec4 lit_=textureLod(area,world(w),0.);
      float depth=inside(lit_.a,blend), been=smoothstep(-1.2/rad,1.2/rad,depth), faint=smoothstep(-1.2/rad,1.2/rad,inside(lit_.g,blend)), warm=lit_.b/max(lit_.a,1e-3)*smoothstep(0.,blend*1.4,depth), is=smoothstep(DEEP+.03,DEEP+.2,own_l);
      float a0=1.-.85*clamp((textureLod(hollows,gl_FragCoord.xy/px,0.).r-l)*.62,0.,.6);
      // One hard sun, low over the shoulder.
      vec3 SUN=vec3(vec2(-.7541,.6568)*sin(morning.x),cos(morning.x)), L=turn*SUN;
      float sun=smoothstep(-.01,.03,dot(w,L))*(1.-smoothstep(0.,.05,texelFetch(shadow,at,0).r-l))*smoothstep(0.,.15,morning.z);
      float key=max(dot(n,L),0.)*sun;
      float own=0., allowed=0., whole=0., veil=0.;
      if(is>0.){
        float new_=smoothstep(.3,.6,m.y-m.x), reached=smoothstep(0.,-.004,acos(clamp(dot(w,flood.xyz),-1.,1.))-flood.w);
        own=max(smoothstep(.3,.6,m.x),new_*max(filling.x,reached))*is;
        whole=max(smoothstep(.3,.6,min(m.x,m.y)),new_*filling.y*reached);
        veil=new_*filling.z*(1.-reached);
        allowed=max(smoothstep(.3,.6,m.z),new_);
      }
      float woken=dawn.y>=1.?1.:step(fract((atan(w.y,w.x)-dawn.x)/(2.*PI)),dawn.y);
      own*=woken;
      been=max(been*(1.-veil),whole)*woken*is*allowed;
      faint*=woken*is*(1.-been);
      // Lit ground stands a step above the rest, and its shadow falls away from the sun.
      if(is>0.&&been<1.&&dawn.y>=1.){
        vec3 k3=normalize(w+normalize(L-w*dot(w,L))*.55*step_);
        vec2 k=(mid-nudge+(k3*turn).xy*(1.+l*step_)*rad)/px;
        key*=1.-.85*(1.-been)*(1.-veil)*smoothstep(-1.2/rad,1.2/rad,inside(textureLod(area,world(k3),0.).a,blend))*smoothstep(.3,.6,tint(textureLod(tones,k,0.).b).b)*smoothstep(DEEP+.03,DEEP+.2,textureLod(leans,k,0.).b*6.);
      }
      vec3 clay=mix(mix(C(0xc3b6d3),C(0xdccfe2),smoothstep(DEEP+1.05,DEEP+1.28,own_l)),C(0xfdf4f4),smoothstep(DEEP+1.3,DEEP+1.62,own_l));
      vec3 base=mix(mix(C(0x5d528f),C(0x7a5f98),clamp(.5-.5*vw.y,0.,1.)),clay,is);
      // Each shelf is paler than the one below. The ones by lit land turn teal, with a clean edge at any zoom.
      float nr=is<1.?textureLod(near_,world(w),0.).r*woken:0., aa=max(9./rad,.0004), rise=clamp(own_l/DEEP,0.,1.);
      if(abs(nr-.08)<.05) nr=smoothTex(near_,world(w)).r*woken;
      vec3 bed=mix(C(0x453a80),C(0xa79be0),rise*rise*.6+rise*.4);
      bed=mix(bed,C(0x7fb8bd),smoothstep(.08-aa,.08+aa,nr)*smoothstep(.72,.9,rise)*.85+smoothstep(.08-aa,.08+aa,nr)*smoothstep(.4,.55,rise)*(1.-smoothstep(.72,.9,rise))*.4);
      base=mix(bed,base,is);
      base*=1.-.2*T.g*is;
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
  q/=1.+WATER*step_;
  if(q<R1&&q>R0){
    vec4 a=texture(ring,vec2(atan(p.y,p.x)/(2.*PI)+1.,(q-R0)/(R1-R0)));
    a.a*=smoothstep(R0,R0+.12,q)*smoothstep(1.-3.2*morning.z,2.2-3.2*morning.z,dot(p/max(length(p),.01),vec2(-.7541,.6568)));
    col=mix(col,a.rgb,a.a);
    glint*=1.-a.a;
  }
  return col;
}
void main(){
  vec3 c=shade(gl_FragCoord.xy+nudge);
  o=vec4(c,glint)*share;
}
`;
const area = H + MAP + POOL + `
uniform sampler2D mine,land;
uniform vec3 pos;
uniform float reach,blend,heat;
uniform int faint;
out vec4 o;
void main(){
  vec3 w=toDir(uv);
  float d=acos(clamp(dot(w,pos),-1.,1.)), bright=pool(d,reach,blend);
  if(bright<=0.) discard;
  float in_=step(d,reach)*smoothstep(.3,.45,texture(land,uv).r);
  o=faint==1?vec4(0,bright,0,0):vec4(in_*smoothstep(.3,.6,texture(mine,uv).b),0,bright*heat,bright);
}
`;

// Adds the land of every wholly lit country to what is in reach.
const wholly = H + `
uniform sampler2D mine;
out vec4 o;
void main(){
  vec2 m=texture(mine,uv).rg;
  o=vec4(min(m.x,m.y),0,0,0);
}
`;

const starV = `#version 300 es
in vec2 corner;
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
  u=corner;
  c=(.05+.5*star.w*star.w*star.w)*mix(1.6,smoothstep(1.02,1.14,q)*smoothstep(.42,.85,at.y/px.y),day);
  gl_Position=v.z>0.||q<1.009?vec4(9,9,9,1):vec4((at+corner*r*2.)/px*2.-1.,0,1);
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
in vec2 corner;
uniform vec2 px,at;
uniform float r;
out vec2 u;
void main(){
  u=corner;
  gl_Position=vec4((at+corner*r)/px*2.-1.,0,1);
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
uniform sampler2D src,glow,was;
// How much of the last moving picture still shows.
uniform float stale;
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
  if(stale>0.) c.rgb=mix(c.rgb,texture(was,uv).rgb,stale);
  vec2 s=(uv*px-mid)/rad/1.0104;
  if(c.a>.01&&dot(s,s)<1.) c.rgb+=vec3(1.,.823,.716)*c.a*glitter(turn*vec3(s,sqrt(1.-dot(s,s))),s);
  // The tightest of the glow is so near to the picture itself that it may as well be.
  vec3 rgb=tone(c.rgb+(min(c.rgb,vec3(24.))+texture(glow,uv).rgb*.85)*amount);
  if(rough>0.){
    float q=length(s), off=smoothstep(.86,.98,q), t=off>0.?tooth(vec3(gl_FragCoord.xy,9.)/px.x,px.x/dot_)*.5:0.;
    if(off<1.) t=mix(tooth(turn*vec3(s,sqrt(1.-q*q)),rad/dot_),t,off);
    rgb*=1.+rough*t;
  }
  o=vec4(rgb+(hash(gl_FragCoord.xy)-.5)/200.*step(.004,rgb.b),1);
}
`;

/**
 * Merges a small, fresh picture into the last full-size one, turned to where the globe is now. Each small one looks at
 * slightly different spots, so between them they fill in everything a full-size one would have, with smooth edges too.
 */
const merge = H + RING + `
uniform sampler2D now_,past,hollows;
uniform vec2 px,few,nudge,mid,mid0;
uniform float rad,rad0,fresh,size;
uniform mat3 turn,turn0;
out vec4 o;
// Bright spots would otherwise swamp what is beside them.
vec4 squash(vec4 c){ return vec4(c.rgb/(1.+max(c.r,max(c.g,c.b))),c.a); }
vec4 unsquash(vec4 c){ return vec4(c.rgb/max(1.-max(c.r,max(c.g,c.b)),.02),c.a); }
// Reads a picture between its pixels without blurring it.
vec4 crisp(vec2 at){
  vec2 c=floor(at-.5)+.5, f=at-c, a=f*(-.5+f*(1.-.5*f)), b=1.+f*f*(-2.5+1.5*f), d=f*(.5+f*(2.-1.5*f)), e=f*f*(-.5+.5*f), m=b+d;
  vec2 t0=(c-1.)/px, t1=(c+d/m)/px, t2=(c+2.)/px;
  vec4 s=textureLod(past,vec2(t1.x,t0.y),0.)*m.x*a.y+textureLod(past,vec2(t0.x,t1.y),0.)*a.x*m.y+textureLod(past,t1,0.)*m.x*m.y+textureLod(past,vec2(t2.x,t1.y),0.)*e.x*m.y+textureLod(past,vec2(t1.x,t2.y),0.)*m.x*e.y;
  return max(s/(m.x*a.y+a.x*m.y+m.x*m.y+e.x*m.y+m.x*e.y),0.);
}
void main(){
  vec2 f=gl_FragCoord.xy, p=(f-mid)/rad, k=f*size-nudge;
  // Most of the picture is plain, where the new one is as good as any.
  vec2 t1=.5/few, t=k/few;
  vec4 a=textureLod(now_,t-t1*vec2(1,1),0.), b=textureLod(now_,t+t1*vec2(1,1),0.), c0=textureLod(now_,t+t1*vec2(1,-1),0.), d0=textureLod(now_,t+t1*vec2(-1,1),0.);
  vec4 least=min(min(a,b),min(c0,d0)), most=max(max(a,b),max(c0,d0));
  if(all(lessThan(most-least,vec4(.012)+least*.0204))){
    o=(a+b+c0+d0)*.25;
    return;
  }
  ivec2 at=ivec2(floor(k)), end=ivec2(few)-1;
  vec4 sum=vec4(0), mean=vec4(0), sq=vec4(0), lo=vec4(1e3), hi=vec4(-1e3);
  float all=0., best=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    ivec2 i=at+ivec2(x,y);
    vec4 c=squash(texelFetch(now_,clamp(i,ivec2(0),end),0));
    vec2 d=vec2(i)+.5-k;
    float w=exp(-9.*dot(d,d));
    sum+=c*w;
    all+=w;
    mean+=c;
    sq+=c*c;
    lo=min(lo,c);
    hi=max(hi,c);
    d/=size;
    best=max(best,exp(-1.4*dot(d,d)));
  }
  vec4 now=sum/all;
  mean/=9.;
  sq=sqrt(max(sq/9.-mean*mean,0.));
  // Where this spot was in the last picture.
  float q=dot(p,p), h=textureLod(hollows,uv,0.).g, R=1.+(h>-.5?max(h,0.):0.);
  vec2 was;
  bool lost=false;
  if(q<R*R*.9998){
    vec3 v=(turn*vec3(p,sqrt(R*R-q)))*turn0;
    was=mid0+v.xy*rad0;
    lost=v.z<0.;
  }
  else if(q<R1*R1) was=mid0+p*rad0;
  else {
    // Stars hang further away than the globe, and turn with it.
    float K=px.x*1.15;
    vec2 a=(f-mid)/K;
    float m=dot(a,a)*.25;
    vec3 v=(turn*vec3(a/(1.+m),(m-1.)/(1.+m)))*turn0;
    was=mid0+v.xy*2./(1.-v.z)*K;
  }
  if(fresh>=1.||lost||was.x<0.||was.y<0.||was.x>px.x||was.y>px.y){
    o=unsquash(now);
    return;
  }
  vec4 old=clamp(squash(crisp(was)),max(lo,mean-1.8*sq),min(hi,mean+1.8*sq));
  o=unsquash(mix(old,now,max(fresh,mix(0.,.35,best))));
}
`;

const slabV = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_p;
layout(location=1) in float a_z;
layout(location=2) in vec2 a_n;
uniform float yaw,unit;
uniform vec2 px,mid;
uniform int sunward;
out vec3 v_w;
out vec2 v_p;
out vec2 v_n;
const float TH=${TILT};
void main(){
  float cy=cos(yaw),sy=sin(yaw),cs=cos(TH),sn=sin(TH);
  mat2 Y=mat2(cy,sy,-sy,cy);
  vec3 w=vec3(a_p*Y,HEIGHT), up=vec3(0,cs,sn), n_=vec3(0,-sn,cs);
  v_w=w;
  v_p=a_p;
  v_n=a_n*Y;
  if(sunward==1){
    vec3 L=normalize(vec3(-.62,0,0)+up*.54+n_*.56), U=normalize(vec3(-L.y,L.x,0)), V=cross(L,U);
    gl_Position=vec4(vec3(dot(w,U),dot(w,V),-dot(w,L))/1.95,1);
  }
  else gl_Position=vec4((mid+vec2(w.x,dot(w,up))*unit)/px*2.-1.,-dot(w,n_)*.4,1);
}
`;
const slabWindV = slabV.replace("HEIGHT", "z").replace("uniform float yaw,unit;", "uniform float yaw,unit,z;"), slabSolidV = slabV.replace("HEIGHT", "a_z");
const nowhere = `#version 300 es
precision mediump float;
out vec4 o;
void main(){ o=vec4(0); }
`;
/** Uplands stop at the coast, though their rings run on past it. */
const slabShadeF = H.replace("in vec2 uv;", "") + `
in vec2 v_p;
uniform sampler2D land;
uniform int part,high;
out vec4 o;
void main(){
  if(high==1&&texture(land,v_p/${2 * WIDE}+.5).r<.5) discard;
  o=vec4(0);
}
`;
const slabF = H.replace("in vec2 uv;", "") + TONE + GRAIN + POOL + `
in vec3 v_w;
in vec2 v_p,v_n;
uniform float dot_;
uniform sampler2D land,wide;
uniform highp sampler2DShadow shade_;
uniform vec2 px,mid;
uniform float unit,yaw,blend;
uniform int count,visited,whole,part,high;
uniform vec3 flood;
uniform vec4 lamp[${LAMPS}];
uniform vec4 bead_[${LAMPS}];
out vec4 o;
const float TH=${TILT},WIDE=${WIDE};
float wave(vec2 p){
  return (sin(p.x*1.7+p.y*2.3)+sin(p.y*1.9-p.x*2.7+1.3)+sin(p.y*2.1+p.x*2.9+4.1))/3.;
}
float cutAt(vec2 p){
  return texture(land,p/(2.*WIDE)+.5).r;
}
void main(){
  vec2 s=(gl_FragCoord.xy-mid)/unit, p=v_p;
  vec3 w=v_w;
  bool side=part>0;
  if(part==2&&texture(wide,p/(2.*WIDE)+.5).r<.315) discard;
  if((part==0&&high==1||part==1&&w.z>.051)&&cutAt(p)<.5) discard;
  float sn=sin(TH),cs=cos(TH),cy=cos(yaw),sy=sin(yaw);
  mat2 Y=mat2(cy,sy,-sy,cy);
  vec3 up=vec3(0,cs,sn), n_=vec3(0,-sn,cs), n=part==1?vec3(normalize(v_n),0):vec3(0,0,1);
  vec3 L=normalize(vec3(-.62,0,0)+up*.54+n_*.56), U=normalize(vec3(-L.y,L.x,0)), V=cross(L,U);
  float cosw=dot(n,L), sun=0.;
  if(part<2&&cosw>0.){
    vec3 q=w+n*.004+L*.006, k=vec3(dot(q,U),dot(q,V),-dot(q,L))/1.95*.5+.5;
    for(int i=0;i<4;i++) sun+=texture(shade_,k+vec3(vec2(i&1,i>>1)-.5,0)/2048.)*.25;
  }
  float key=max(cosw,0.)*sun, isLand=w.z>-.0599?1.:0., sum=0., cold=0., over=0., heat=0., bead=0.;
  vec2 sunward=p+Y*vec2(-.75,.65)*.03;
  if(isLand>0.) for(int i=0;i<count;i++){
    vec4 l=lamp[i];
    float d=length(p-l.xy);
    if(l.w>.5) cold+=pool(d,l.z,blend);
    else {
      float adds=pool(d,l.z,blend);
      sum+=adds;
      heat+=adds*bead_[i].y;
      over+=pool(length(sunward-l.xy),l.z,blend);
    }
    bead=max(bead,smoothstep(.013*bead_[i].x+1.5/unit,.013*bead_[i].x-1.5/unit,d)*(l.w>.5?.5:1.));
  }
  float aa=1.2/unit, depth=inside(sum,blend), warm=heat/max(sum,1e-3)*smoothstep(0.,blend*1.4,depth), reached=smoothstep(.006,-.006,length(p-flood.xy)*(1.+.05*wave(p*6.))-flood.z), own=max(float(visited),reached)*isLand;
  float been=max(smoothstep(-aa,aa,depth),whole==1?1.:whole==2?reached:0.)*isLand, cool=smoothstep(-aa,aa,inside(cold,blend))*isLand*(1.-been);
  // Lit ground stands a step above the rest, and its shadow falls away from the sun.
  if(!side) key*=1.-.85*(1.-been)*smoothstep(-aa,aa,inside(over,blend))*smoothstep(.45,.55,cutAt(sunward));
  float lev=max(0.,ceil((w.z-.051)/.04));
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
  if(!side) c=mix(c,C(0xfff0cf)*2.2,bead*isLand);
  o=vec4(tone(c)*(1.+rough*tooth(vec3(p,w.z),unit/dot_)),1.);
}
`;

const shader = (name: string, fs: string, vs = FULL): Shader => ({ name, vs, fs: coloured(fs) });
export const SHADERS = {
  blur: shader("blur", blur),
  air: shader("air", air),
  ink: shader("ink", ink),
  lit: shader("lit", lit),
  final: shader("final", final),
  down: shader("down", down),
  up: shader("up", up),
  merge: shader("merge", merge),
  area: shader("area", area, lampV),
  wholly: shader("wholly", wholly),
  bead: shader("bead", beadF, beadV),
  star: shader("star", starF, starV),
  slab: shader("slab", slabF, slabSolidV),
  slabShade: shader("slabShade", slabShadeF, slabSolidV),
  slabWind: shader("slabWind", nowhere, slabWindV),
};
