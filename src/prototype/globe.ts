// PROTOTYPE, throwaway. The clay globe, live: slow light is worked out once into maps, then each frame just reads them.
import { geoBounds, geoCentroid, geoCircle, geoContains, geoEquirectangular, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import { Ball, handle } from "./ball";
import { LAYERS } from "./uplands";
import { S, STAYS, km as apart, shown, type Light } from "./kit";
import { MID, STARS, lin, size } from "./night";

declare const __COAST__: any;
const COAST = __COAST__;
/** Countries too small to see, drawn as a disc: code, lon, lat, and 1 if it borders another country. */
declare const __DOTS__: [string, number, number, 0 | 1][];
type Rings = [number, number][][];
declare const __STEPS__: Rings[];
const DOTS = __DOTS__, disc = ([, lon, lat, inside]: (typeof DOTS)[number]) => geoCircle().center([lon, lat]).radius((inside ? 27 : 22) / 111.2)(), all = (...geometries: any[]) => ({ type: "GeometryCollection", geometries });
export const V = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0,1); }`;
export const H = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; in vec2 uv; const float PI=3.14159265;
`;
const TERRAIN = `
uniform sampler2D high; uniform float lod;
const float STEP=.02,DEEP=.42,WATER=.52;
// Countries near the middle of the view stand proud. Their heights are written into a copy of the map, so looking them up
// costs nothing extra; base_ is the map without them, and the peak is the most any of them is raised.
uniform float peak;
#define TALL (2.2+peak)
vec2 toUv(vec3 w){ return vec2(atan(w.y,w.x)/(2.*PI)+.5, asin(clamp(w.z,-1.,1.))/PI+.5); }
vec3 toDir(vec2 t){ float o=(t.x-.5)*2.*PI, l=(t.y-.5)*PI; return vec3(cos(l)*cos(o),cos(l)*sin(o),sin(l)); }
vec4 smoothAt(sampler2D s,vec2 t,float L){ vec2 z=vec2(textureSize(s,int(L+.5))),p=t*z-.5,f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, k=c+d; vec2 l=(p-.5+b/g)/z, h=(p+1.5+d/k)/z;
  return g.y*(g.x*textureLod(s,l,L)+k.x*textureLod(s,vec2(h.x,l.y),L))+k.y*(g.x*textureLod(s,vec2(l.x,h.y),L)+k.x*textureLod(s,h,L)); }
vec4 smoothTex(sampler2D s,vec2 t){ return smoothAt(s,t,0.); }
/** A soft step through a map, smoothed only where its edge actually is. */
float edged(sampler2D s,vec2 t,float a,float b){ float v=textureLod(s,t,0.).r; return smoothstep(a,b,v>.01&&v<.99?smoothTex(s,t).r:v); }
float level(vec2 t){ return textureLod(high,t,lod).r; }
bool flat_(vec2 t){ vec2 e=1.5/vec2(textureSize(high,int(lod+.5))); return abs(level(t+e)-level(t-e))+abs(level(t+vec2(e.x,-e.y))-level(t+vec2(-e.x,e.y)))<.004; }
float fine(vec2 t){ return smoothAt(high,t,lod).r; }
void frame(vec3 w,out vec3 e,out vec3 n){ e=normalize(vec3(-w.y,w.x,1e-6)); n=cross(w,e); }
vec3 normalAt(vec3 w,vec2 u,float eps){ vec3 e,n; frame(w,e,n); vec2 dx_=vec2(eps/(2.*PI*max(sqrt(1.-w.z*w.z),.02)),0.), dy_=vec2(0.,eps/PI);
  float dx=fine(u+dx_)-fine(u-dx_), dy=fine(u+dy_)-fine(u-dy_);
  return normalize(w-(e*dx+n*dy)*STEP/(2.*eps)); }
// The way from one map point to another, the short way round. Rays look positions up once a stretch and slide between.
vec2 way(vec2 a,vec2 b){ vec2 d=b-a; d.x-=floor(d.x+.5); return d; }
`;
const blur = H + `uniform sampler2D src; uniform vec2 dir; uniform float km; uniform float cut; out vec4 o;
void main(){ float c=max(cos((uv.y-.5)*PI),.04); vec2 s=dir.x>0.?vec2(km/40030./c,0.):vec2(0.,km/20015.); float t=0.,w=0.;
  for(int i=-10;i<=10;i++){ float x=float(i)*.27, g=exp(-x*x*.5); t+=g*texture(src,uv+s*x).r; w+=g; } t/=w; o=vec4(cut>0.?step(cut,t):t,0,0,1); }`;
// One material, cut in crisp levels: deep sea, three shelves up to every coast, the land, then hand-drawn high ground.
const build = H + `uniform sampler2D shore,in1,in2,in3,shelf,line,stud; out vec4 o; float k(sampler2D s){ return smoothstep(.2,.8,texture(s,uv).r); }
void main(){ float c=k(shore), s=texture(shelf,uv).r*3., h=.42*max((floor(s)+smoothstep(.2,.8,fract(s)))/3.,c)+c+c*(.3*k(in1)+.22*k(in2)+.2*k(in3)); o=vec4(mix(h-.12*c*smoothstep(.12,.55,texture(line,uv).r),max(h,1.42)+.4,smoothstep(.3,.7,texture(stud,uv).r)),0,0,1); }`;
const ambient = H + TERRAIN + `uniform sampler2D line; out vec4 o; void main(){ vec3 w=toDir(uv),e,n; frame(w,e,n); float h0=level(uv)*STEP, a=0.;
  for(int i=0;i<14;i++){ float t=float(i)*PI/7.; vec3 d=cos(t)*e+sin(t)*n; float m=0.; for(int j=1;j<=8;j++){ float x=.0022*pow(1.55,float(j-1)); m=max(m,(level(toUv(normalize(w+d*x)))*STEP-h0-x*x*.5)/x); } a+=m/sqrt(1.+m*m); }
  o=vec4(1.-.85*a/14.,smoothstep(.12,.6,texture(line,uv).r),0,1); }`;
// The highest thing within about 65 km, so shadows can skip empty ground.
const tallest = H + `uniform sampler2D src; uniform vec2 dir; out vec4 o; void main(){ float c=max(cos((uv.y-.5)*PI),.04), m=0.; vec2 s=dir.x>0.?vec2(min(65./40030./c,.4),0.):vec2(0.,65./20015.); for(int i=-20;i<=20;i++) m=max(m,textureLod(src,uv+s*float(i)/20.,0.).r); o=vec4(m,0,0,1); }`;
// Which country each spot belongs to. The canvas blends colours along its edges, so a colour that is no country's takes
// its nearest neighbour's, and so does the sea right by the coast.
const sort = H + `uniform sampler2D src; out vec4 o; int who(ivec2 p){ ivec3 c=ivec3(texelFetch(src,clamp(p,ivec2(0),textureSize(src,0)-1),0).rgb*255.+.5); return c.g==(c.r*89)%256&&c.b==(c.r*157)%256?c.r:0; }
void main(){ ivec2 p=ivec2(uv*vec2(textureSize(src,0))); int w=who(p), best=99; if(w==0) for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ int d=x*x+y*y; if(d<best){ int n=who(p+ivec2(x,y)); if(n>0){ w=n; best=d; } } } o=vec4(float(w)/255.,0,0,1); }`;
// Beside a border, the two countries that meet there and how much of each, so the line between them runs smoothly through
// a map much coarser than the screen.
const pair = H + `uniform sampler2D src; out vec4 o; int who(ivec2 p){ ivec2 z=textureSize(src,0); return int(texelFetch(src,ivec2((p.x+z.x)%z.x,clamp(p.y,0,z.y-1)),0).r*255.+.5); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int c=who(p); bool same=true; for(int i=0;i<16&&same;i++){ float a=float(i)*PI/4.; same=who(p+ivec2(round((i<8?4.:2.)*vec2(cos(a),sin(a)))))==c; } if(same){ o=vec4(vec2(c)/255.,1,1); return; }
  int k[4]=int[4](0,0,0,0); float v[4]=float[4](0.,0.,0.,0.); for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){ int n=who(p+ivec2(x,y)); if(n==0) continue; float w=exp(-float(x*x+y*y)/7.); for(int i=0;i<4;i++){ if(k[i]==0) k[i]=n; if(k[i]==n){ v[i]+=w; break; } } }
  int a=0; for(int i=1;i<4;i++) if(v[i]>v[a]) a=i; int b=a==0?1:0; for(int i=0;i<4;i++) if(i!=a&&v[i]>v[b]) b=i; if(v[b]==0.){ k[b]=k[a]; } o=vec4(float(k[a])/255.,float(k[b])/255.,v[a]/max(v[a]+v[b],1e-6),1); }`;
const LOOK = `uniform sampler2D src,ids; uniform vec4 ups[64]; uniform vec2 by; out vec4 o; float up(float v){ int i=int(v*255.+.5); return ups[i>>2][i&3]; }`;
const tileV = `#version 300 es
in vec2 a; layout(location=3) in vec2 tile; uniform vec2 grid; out vec2 uv; void main(){ uv=(tile+a*.5+.5)/grid; gl_Position=vec4(uv*2.-1.,0,1); }`;
// The map with the raised countries in it, and the same for the tallest thing nearby.
const stage = H + LOOK + `void main(){ float h=texelFetch(src,ivec2(gl_FragCoord.xy),0).r; if(h>.72){ vec3 q=textureLod(ids,uv,0.).rgb; h+=mix(up(q.g),up(q.r),smoothstep(.22,.78,q.b))*smoothstep(.72,1.32,h); } o=vec4(h,0,0,1); }`;
const stageTall = H + LOOK + `void main(){ float m=0.; vec2 s=vec2(min(by.x/max(cos((uv.y-.5)*PI),.04),.2),by.y); for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++) { vec2 q=textureLod(ids,uv+s*vec2(x,y)/3.,0.).rg; m=max(m,max(up(q.r),up(q.g))); } ivec2 f=ivec2(gl_FragCoord.xy)*2; o=vec4(max(max(texelFetch(src,f,0).r,texelFetch(src,f+ivec2(1,0),0).r),max(texelFetch(src,f+ivec2(0,1),0).r,texelFetch(src,f+1,0).r))+m,0,0,1); }`;
const lampV = `#version 300 es
in vec2 a; uniform vec3 at; uniform vec2 box; out vec2 uv; void main(){ vec2 c=at.xy+a*box; uv=c+vec2(at.z,0); gl_Position=vec4(uv*2.-1.,0,1); }`;
// Scattering as in looks/atmos.py, on a ring: x is the angle, y the distance from the middle.
const RING = `const float R0=.55,R1=1.42;`;
const air = H + RING + `uniform vec3 sun; out vec4 o; const float KM=318.55,TOP=1.408,DENS=7.; const vec3 BR=vec3(5.802,13.558,33.1)*1e-3,BO=vec3(.65,1.881,.085)*1e-3;
vec3 rho(float r){ float h=max(r-1.,0.)*KM; return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 ext(vec3 d){ return DENS*(BR*d.x+.5*4.44e-3*d.y)+BO*d.z; }
void main(){ float th=uv.x*2.*PI,q=mix(R0,R1,uv.y); vec2 p=q*vec2(cos(th),sin(th)); float zt=sqrt(max(TOP*TOP-q*q,0.)),zb=q<1.?sqrt(1.-q*q):-zt,ds=(zt-zb)/72.; vec3 acc=vec3(0),col=vec3(0); float c=-sun.z,g=.78;
  float pr=3./(16.*PI)*(1.+c*c),pm=3./(8.*PI)*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));
  for(int i=0;i<72;i++){ vec3 x=vec3(p,zt-ds*(float(i)+.5)); float r=length(x),b=dot(x,sun),D=-b+sqrt(max(b*b-r*r+TOP*TOP,0.)); float clear=b<0.?(sqrt(max(r*r-b*b,0.))-1.)*KM:99.; float v=clamp(clear/1.5+.5,0.,1.);
    vec3 od=vec3(0); if(v>0.) for(int j=0;j<40;j++) od+=ext(rho(length(x+sun*D*(float(j)+.5)/40.)))*D/40.*KM; vec3 d=rho(r),k=ext(d)*ds*KM; acc+=k*.5; col+=exp(-acc-od)*v*ds*KM*DENS*(BR*pr*d.x+.5*3.996e-3*pm*d.y); acc+=k*.5; }
  o=vec4(1.-exp(-1.2*7.*col),1); }`;
const ink = H + RING + `uniform sampler2D src; out vec4 o; vec3 C(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
vec3 tint(vec3 r){ vec4 w=vec4(max(r.r-r.g,0.)*1.5,max(r.g-r.b,0.)*1.7,max(r.b-r.r,0.)*1.9,min(r.r,min(r.g,r.b))*.55); return (w.x*C(255.,127.,122.)+w.y*C(255.,196.,140.)+w.z*C(127.,140.,245.)+w.w*C(219.,166.,230.))/(w.x+w.y+w.z+w.w+1e-6); }
float al(vec3 r){ return clamp(max(r.r,max(r.g,r.b))*1.25,0.,1.)*.92; }
void main(){ float q=mix(R0,R1,uv.y),b=max(q,1.),m=0.; for(int i=0;i<40;i++) m=max(m,al(textureLod(src,vec2(uv.x,(b+.16*float(i)/40.-R0)/(R1-R0)),0.).rgb)); vec3 r=texture(src,uv).rgb;
  float a=q<1.?max(m*exp(-(1.-q)/.05)*.75,al(r)):m; vec3 c=tint(r); if(q<1.002) c=mix(c,tint(textureLod(src,vec2(uv.x,(1.004-R0)/(R1-R0)),0.).rgb)*.6+C(255.,138.,124.)*.4,clamp((1.002-q)/.002,0.,1.)); o=vec4(c,a); }`;
/** How strong the grain is, as a share of the brightness. */
export const GRAINS = { None: 0, Faint: 0.065, Soft: 0.12 };
/** Fine paper grain. It is laid on the surface, so it turns with it, and stays the same size on screen by trading one scale
 *  for the next as you zoom. */
export const GRAIN = `uniform highp sampler3D grain; uniform float rough; float tooth(vec3 w,float fine_){ float l=log2(fine_), a=floor(l), t=smoothstep(.2,.8,l-a); vec3 q=w*exp2(a)/64.; return (mix(texture(grain,q).r,texture(grain,q*2.+.37).r,t)-.5)*2./sqrt(1.-2.*t+2.*t*t); }
`;
export function grain(gl: WebGL2RenderingContext) { const t = gl.createTexture()!, px = new Uint8Array(64 ** 3); let n = 11; for (let i = 0; i < px.length; i++) px[i] = (n = (n * 16807) % 2147483647) % 256; gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, px); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); return t; }
export const TONE = `vec3 tone(vec3 c){ float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04; c-=f; float p=max(c.r,max(c.g,c.b)); if(p>=.76){ float n=1.-.0576/(p-.52); c*=n/p; c=mix(vec3(n),c,1./(.15*(p-n)+1.)); } c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }`;
const main = H + TERRAIN + RING + TONE + `uniform vec4 morning; uniform sampler2D ao,ring,area,mine,near_,tall,base_;
float tallAt(vec2 t){ return textureLod(tall,t,0.).r; }
 uniform vec4 flood; uniform vec3 dawn;
 uniform vec2 px,mid; uniform float rad; uniform mat3 turn; uniform int still; out vec4 o;
vec3 C(int h){ vec3 c=vec3(h>>16&255,h>>8&255,h&255)/255.; return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float glint;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
// A quarter-size pass goes first and notes each point's shadow and height. Where its neighbours all agree the answer is
// reused; only pixels near an edge, of land or of shadow, are worked out in full.
uniform sampler2D scout; uniform int scouted; vec2 found,span;
vec2 ask(vec2 f){ vec2 d=.85/vec2(textureSize(scout,0)), t=f/px; vec2 a=textureLod(scout,t+d,0.).rg, b=textureLod(scout,t-d,0.).rg, c=textureLod(scout,t+vec2(d.x,-d.y),0.).rg, e=textureLod(scout,t+vec2(-d.x,d.y),0.).rg;
  vec2 lo=min(min(a,b),min(c,e)), hi=max(max(a,b),max(c,e)); span=vec2(lo.y,hi.y); return vec2(lo.x>.999?1.:hi.x<.001?0.:.5, hi.y-lo.y<4e-4?(hi.y+lo.y)*.5:-9.); }
vec3 shade(vec2 f){ vec2 p=(f-mid)/rad; float q=length(p); glint=0.; found=vec2(.5,-9.); float t=pow(f.y/px.y,.78)*2.; vec3 col=t<1.?mix(C(0xf7b9a4),C(0xa9648f),t):mix(C(0xa9648f),C(0x2b2262),t-1.);
  float O=1.+TALL*STEP;
  // The whole sky lifts evenly from black to a dim plum before its own colours arrive, and amber spills in from the sun's side.
  if(morning.w<1.){ col=mix(C(0x2a1a4e)*.55,col*mix(vec3(.8,.45,1.),vec3(1),morning.w*morning.w),smoothstep(.35,1.,morning.w))*smoothstep(0.,.55,morning.w); vec2 g=p-vec2(-.7541,.6568)*.95; col+=C(0xff9a5e)*.42*exp(-dot(g,g)*1.3)*morning.z*morning.z*(1.-morning.z)*6.75*(1.-morning.w*.5); }
  if(q<O){ float zt=sqrt(O*O-q*q), zb=q<1.?sqrt(1.-q*q):-zt; // past the edge, look on over the horizon, so land rises smoothly instead of popping up
    float z=zt,last=zt; bool hit=false; vec3 w; vec2 told=scouted==1?ask(f):vec2(.5,-9.); bool easy=told.y>-1.&&1.+told.y>q; int N=q<.95?int(mix(8.,24.,smoothstep(.45,.95,q))):140; // looking straight down needs few steps
    // Even where neighbours disagree, their lowest and highest say how far to look.
    bool near=!easy&&q<.95&&span.x>-1.&&scouted==1; if(near){ float top=1.0008+max(span.y,tallAt(toUv(turn*vec3(p,sqrt(1.-q*q))))*STEP); zt=min(zt,sqrt(top*top-q*q)); zb=sqrt(max((.997+span.x)*(.997+span.x)-q*q,0.)); z=last=zt; N=8; }
    vec2 kl=toUv(turn*normalize(vec3(p,zt))), kh=kl;
    if(easy) hit=true; else if(q<.95){ int M=(N+3)/4; vec2 ka=kl; for(int i=0;i<M&&!hit;i++){ float za=mix(zt,zb,float(i)/float(M)), ze=mix(zt,zb,float(i+1)/float(M)); vec2 d=way(ka,toUv(turn*normalize(vec3(p,ze))));
      for(int j=1;j<=4;j++){ float t=float(j)*.25; z=mix(za,ze,t); kh=ka+d*t; if(sqrt(q*q+z*z)-1.<=level(kh)*STEP+1e-5){ hit=true; break; } last=z; kl=kh; } ka+=d; } }
    // Near the edge the view skims the ground: stride over what is empty and tread finely where anything stands.
    else for(int i=0;i<N&&z>zb;i++){ vec3 v=vec3(p,z); float R=length(v); vec2 k=toUv(turn*(v/R)); bool clear=tallAt(k)*STEP<R-1.; kh=kl+way(kl,k); if(!clear&&R-1.<=level(k)*STEP+1e-5){ hit=true; break; } last=z; kl=kh; z=max(z-(clear?.008:.003),zb); }
    const float RW=1.+WATER*STEP; if(hit||q<RW){ float a=last,b=z; bool even=false; if(easy) b=sqrt((1.+told.y)*(1.+told.y)-q*q); else for(int i=0;i<5;i++){ float m=(a+b)*.5; vec2 k=mix(kl,kh,last==z?1.:(m-last)/(z-last)); if(sqrt(q*q+m*m)-1.<=level(k)*STEP) b=m; else a=m; }
      vec3 v=vec3(p,b); w=turn*normalize(v); float under=clamp(WATER-(length(v)-1.)/STEP,0.,WATER); vec3 top_=turn*vec3(p,sqrt(max(RW*RW-q*q,0.)))/RW;
      vec2 u=toUv(w); 
#ifdef SCOUT
      even=true; float l=level(u), own_l=l; vec3 n=w;
#else
      even=flat_(u); float l=even?level(u):fine(u), own_l=peak>0.?(even?textureLod(base_,u,lod).r:smoothAt(base_,u,lod).r):l;
      vec3 n=!even?normalAt(w,u,max(.0005,.7/rad)):w; 
#endif
      vec3 vn=n*turn, vw=w*turn;
      vec2 ao_=textureLod(ao,u,0.).rg; float edge=.006+2./rad; vec4 lit_=textureLod(area,u,0.); float been=smoothstep(.53-edge*2.5,.53+edge*2.5,lit_.a), faint=smoothstep(.53-edge*2.5,.53+edge*2.5,lit_.g), warm=lit_.b, a0=ao_.r, is=smoothstep(DEEP+.03,DEEP+.2,own_l);
      // One hard sun, low over the shoulder. Follow it back out of the shell; anything in the way is a crisp shadow.
      vec3 SUN=vec3(vec2(-.7541,.6568)*sin(morning.x),cos(morning.x)), L=turn*SUN, g0=w*(1.+l*STEP+.0006); float cosw=dot(n,L), sun=smoothstep(-.01,.03,dot(w,L)), R1_=1.+TALL*STEP, bb=dot(g0,L); 
      float  run=min(-bb+sqrt(max(bb*bb-dot(g0,g0)+R1_*R1_,0.)),.2);
      found.y=length(v)-1.; float own_=sun; if(run<=.001) found.x=1.;
      if(cosw>0.&&sun>0.&&run>.001&&told.x!=.5) sun*=told.x; else if(cosw>0.&&sun>0.&&run>.001){ sun=1.; float n=clamp(ceil(run/.012),4.,16.), hp=l*STEP, xp=0., zp=hp; bool known=true; vec2 ka=u;
        for(float i=0.;i<n&&sun>0.;i++){ float xa=run*i/n, za=length(g0+L*xa)-1.; vec2 k0=ka, d=way(ka,toUv(normalize(g0+L*(xa+run/n)))); ka+=d;
          // Nothing near this stretch is tall enough to matter, so step right over it.
          if(tallAt(k0+d*.5)*STEP<za){ known=false; continue; }
          if(!known){ hp=level(k0)*STEP; xp=xa; zp=za; known=true; }
          for(float q=1.;q<=5.;q++){ float x=xa+run/n*q/5., R=length(g0+L*x), h=level(k0+d*q/5.)*STEP, gap=R-1.-h;
            // Ground that rose through the ray since the last look: find the cliff itself and measure there, so the shadow's edge doesn't step.
            if(h>zp&&h>hp+.0015){ float a=xp,b=x; for(int j=0;j<4;j++){ float m=(a+b)*.5; if(level(k0+d*(m-xa)*n/run)*STEP>(hp+h)*.5) b=m; else a=m; } gap=min(gap,length(g0+L*b)-1.-h); }
            sun=min(sun,smoothstep(-.0009,.0006,gap)); if(sun<=0.) break; zp=R-1.; hp=h; xp=x; } } found.x=sun; sun*=own_; }
#ifdef SCOUT
      return vec3(0);
#endif
      sun*=smoothstep(0.,.15,morning.z); float key=max(cosw,0.)*sun; float own=0., allowed=0.; if(is>0.){ vec2 m=textureLod(mine,u,0.).rg; if(m.x>.01&&m.x<.99||m.y>.01&&m.y<.99) m=smoothTex(mine,u).rg; float new_=smoothstep(.3,.6,m.y);
        own=max(smoothstep(.3,.6,m.x),new_*smoothstep(0.,-.004,acos(clamp(dot(w,flood.xyz),-1.,1.))-flood.w))*is; allowed=max(smoothstep(.06,.15,m.x),new_); }
      float woken=dawn.z>=1.?1.:step(fract((atan(w.y,w.x)-dawn.x)/(2.*PI)),dawn.z); own*=woken; been*=woken*is*allowed; faint*=woken*is*(1.-been);
      vec3 clay=mix(mix(C(0xc3b6d3),C(0xdccfe2),smoothstep(DEEP+1.05,DEEP+1.28,own_l)),C(0xfdf4f4),smoothstep(DEEP+1.3,DEEP+1.62,own_l));  vec3 base=mix(mix(C(0x5d528f),C(0x7a5f98),clamp(.5-.5*vw.y,0.,1.)),clay,is); // Each shelf is paler than the one below. The ones by lit land turn teal, with a clean edge at any zoom.
      float nr=is<1.?textureLod(near_,u,0.).r*woken:0., aa=max(9./rad,.0004), rise=clamp(own_l/DEEP,0.,1.); if(abs(nr-.08)<.05) nr=smoothTex(near_,u).r*woken; vec3 bed=mix(C(0x453a80),C(0xa79be0),rise*rise*.6+rise*.4); bed=mix(bed,C(0x7fb8bd),smoothstep(.08-aa,.08+aa,nr)*smoothstep(.72,.9,rise)*.85+smoothstep(.08-aa,.08+aa,nr)*smoothstep(.4,.55,rise)*(1.-smoothstep(.72,.9,rise))*.4); base=mix(bed,base,is);
      base*=1.-mix(.2,.07,smoothstep(.8,2.2,lod))*ao_.g*is; float night=1.-smoothstep(-.05,.4,dot(w,L)); vec3 lightc=mix(mix(C(0xb4aee2)*.92,C(0xc6dcff)*1.3,faint),mix(C(0xffb482)*1.45,C(0xffe3b4)*2.5,warm),been); lightc=mix(lightc,C(0xf4dcc8)*.8,own*(1.-been)*.8); vec3 shade_=mix(C(0x5a4c9c)*.6,C(0x8d6a9e)*.62,max(been,own*.6))*morning.y;
      base*=1.+.25*max(l-own_l,0.); col=base*(lightc*max(key,been*.42*night*morning.y)+shade_*(.35+.65*a0)*(.75+.25*vw.y));
      // Unlit land runs from rosy near the sun to blue away from it.
      if(is>0.){ float s=clamp(.5+.62*dot(f-px*vec2(.5,.55),vec2(-.45,.89))/px.y*1.25,0.,1.); col*=mix(vec3(1),mix(mix(vec3(.52,.62,1.12),vec3(1.38,.98,1.02),s),mix(vec3(.98,.80,.92),vec3(1.05,1.02,.98),s),max(been,own*.6)),is); }
      // The sea is a clear sheet over the shelves: deeper is hazier, and the sun catches its surface.
      if(under>0.&&own_l<DEEP+.5){ vec3 vt=top_*turn; float day=max(dot(top_,L),0.)*sun, rim=pow(1.-clamp(vt.z,0.,1.),3.);
        float haze=1.-exp(-under*2.); vec3 body=C(0x8078c0); col=mix(col,body*(C(0xb4aee2)*day+shade_*.5),haze);
        glint=sun*morning.y*morning.y; col+=C(0xc58ac0)*rim*.12*morning.y; }
      col+=C(0x0a0a18)*(1.-morning.y); } }
  q/=1.+WATER*STEP; if(q<R1&&q>R0){ vec4 a=texture(ring,vec2(atan(p.y,p.x)/(2.*PI)+1.,(q-R0)/(R1-R0))); a.a*=smoothstep(R0,R0+.12,q)*smoothstep(1.-3.2*morning.z,2.2-3.2*morning.z,dot(p/max(length(p),.01),vec2(-.7541,.6568))); col=mix(col,a.rgb,a.a); glint*=1.-a.a; }
  return col; }
#ifdef SCOUT
void main(){ shade(gl_FragCoord.xy); o=vec4(found,0,1); }
#else
// How much sun reaches the sea here is kept beside the colour, for the glitter to be laid on afterwards.
void main(){ vec2 f=gl_FragCoord.xy; vec3 c=vec3(0); float g=0.; if(still==1){ for(int i=0;i<4;i++){ c+=shade(f+(i==0?vec2(-.375,-.125):i==1?vec2(.125,-.375):i==2?vec2(.375,.125):vec2(-.125,.375)))*.25; g+=glint*.25; } } else { c=shade(f); g=glint; } o=vec4(c,g); }
#endif`;
// Where someone has been, at its full reach: red for remembered, green for not, blue for the warmth round the lamp.
const area = H + TERRAIN + `uniform sampler2D mine; uniform vec3 pos; uniform float reach; uniform int faint; out vec4 o;
float wave(vec3 p){ return (sin(p.x*1.7+p.y*2.3)+sin(p.y*1.9-p.z*2.7+1.3)+sin(p.z*2.1+p.x*2.9+4.1))/3.; }
void main(){ vec3 w=toDir(uv); float d=acos(clamp(dot(w,pos),-1.,1.)), x=d/reach; if(x>=1.15) discard; x/=1.+.075*wave(w*14.)+.035*wave(w*37.); // a hand-cut edge, not a compass one
  float all=smoothstep(1.,.975,x), in_=all*smoothstep(.5,.8,textureLod(high,uv,1.).r), lamp=(.72*sqrt(max(1.-x*x,0.))+.28*exp(-d*d/(.03*.03)))*all, ramp=clamp((1.2-x)/.4,0.,1.); vec2 m=smoothstep(.06,.15,texture(mine,uv).rg); // a slope, so the edge can be cut cleanly at any zoom
  o=faint==1?vec4(0,ramp,0,0):vec4(in_*max(m.r,m.g),0,lamp,ramp); }`;
// Stars are fixed in space. We look past the globe at the far side of the sky, so turning the globe carries us past them.
const starV = `#version 300 es
in vec2 a; layout(location=3) in vec4 star; uniform mat3 turn; uniform vec2 px,mid; uniform float rad,day; out vec2 u; out float c;
void main(){ vec3 v=star.xyz*turn; vec2 at=mid+v.xy*2./(1.-v.z)*px.x*1.15; float r=max(px.x*.0013*(.7+.6*star.w),1.), q=length(at-mid)/rad; u=a;
  c=(.05+.5*star.w*star.w*star.w)*mix(1.6,smoothstep(1.02,1.14,q)*smoothstep(.42,.85,at.y/px.y),day); gl_Position=v.z>0.||q<1.009?vec4(9,9,9,1):vec4((at+a*r*2.)/px*2.-1.,0,1); }`;
const starF = `#version 300 es
precision highp float; in vec2 u; in float c; out vec4 o; void main(){ o=vec4(vec3(.82,.87,1.)*c*max(exp(-dot(u,u)*4.)-.018,0.),0); }`;
const beadV = `#version 300 es
in vec2 a; uniform vec2 px,at; uniform float r; out vec2 u; void main(){ u=a; gl_Position=vec4((at+a*r)/px*2.-1.,0,1); }`;
const beadF = `#version 300 es
precision highp float; in vec2 u; uniform vec3 rgb; uniform float dim; out vec4 o; void main(){ float k=smoothstep(1.,.55,length(u))*dim; o=vec4(rgb*k,k); }`;
// Bloom: the bright picture spread through a stack of ever smaller copies, as a lens does.
const down = H + `uniform sampler2D src; out vec4 o; void main(){ vec2 d=1./vec2(textureSize(src,0)); vec3 c=texture(src,uv).rgb*.5; for(int i=0;i<4;i++) c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.125; o=vec4(min(c,vec3(24.)),1); }`;
const up = H + `uniform sampler2D src; uniform float w; out vec4 o; void main(){ vec2 d=1./vec2(textureSize(src,0)); vec3 c=texture(src,uv).rgb*.25; for(int i=0;i<4;i++){ vec2 a=i%2==0?vec2(1,0):vec2(0,1); a*=i<2?1.:-1.; c+=texture(src,uv+d*a).rgb*.125; c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.0625; } o=vec4(c*w,1); }`;
// The last step also lays the glitter on, so the sea can keep moving over a picture that is otherwise still.
const final = H + TONE + GRAIN + `uniform float dot_; uniform sampler2D src,glow; uniform float amount,time,rad; uniform vec2 px,mid; uniform mat3 turn; out vec4 o;
// The slope of smooth noise: the way a small patch of sea leans.
float hash3(vec3 p){ p=fract(p*vec3(.1031,.1130,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
vec3 lean(vec3 x){ vec3 i=floor(x), f=x-i, u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=hash3(i),b=hash3(i+vec3(1,0,0)),c=hash3(i+vec3(0,1,0)),d=hash3(i+vec3(1,1,0)),e=hash3(i+vec3(0,0,1)),g=hash3(i+vec3(1,0,1)),h=hash3(i+vec3(0,1,1)),k=hash3(i+vec3(1,1,1));
  return du*vec3(mix(mix(b-a,d-c,u.y),mix(g-e,k-h,u.y),u.z), mix(mix(c-a,d-b,u.x),mix(h-e,k-g,u.x),u.z), mix(mix(e-a,g-b,u.x),mix(h-c,k-d,u.x),u.y)); }
vec3 waves(vec3 w,float size){ vec3 q=w*size*vec3(.3,.3,1.); q.z+=.5*sin(q.x*1.3+q.y*1.7); return lean(q+7.+time*vec3(.10,.07,.16))+.6*lean(q*vec3(1.9,1.9,2.1)+31.+time*vec3(-.13,.17,-.21)); }
// Sun glitter: each small wave that happens to lean the right way flashes. Waves are long and thin and fixed to the globe,
// and the sun's reflection has one place on it, so coming closer only magnifies them. They slide through slowly changing
// noise in two directions at once, so each one swells, drifts and fades like a real wave.
float glitter(vec3 w,vec2 s){ vec2 off=s-normalize(vec2(-.62,.54))*.47; float far=dot(off,off); if(far>.3) return 0.;
  vec3 g=(waves(w,64.)*.76+waves(w,128.)*.24)/.8; float miss=length((g*turn).xy*.25-off), soft=.03*clamp(px.x/rad/2.57,.15,1.); // edges stay sharp up close
  return .55*smoothstep(.055+soft,.055-soft,miss)*exp(-far*9.)*smoothstep(.3,.15,far)+.05*exp(-far*16.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec4 c=texture(src,uv); vec2 s=(uv*px-mid)/rad/1.0104; if(c.a>.01&&dot(s,s)<1.) c.rgb+=vec3(1.,.823,.716)*c.a*glitter(turn*vec3(s,sqrt(1.-dot(s,s))),s);
  vec3 rgb=tone(c.rgb+texture(glow,uv).rgb*amount); if(rough>0.){ float q=length(s), off=smoothstep(.86,.98,q), t=off>0.?tooth(vec3(gl_FragCoord.xy,9.)/px.x,px.x/dot_)*.5:0.; if(off<1.) t=mix(tooth(turn*vec3(s,sqrt(1.-q*q)),rad/dot_),t,off); rgb*=1.+rough*t; }
  o=vec4(rgb+(hash(gl_FragCoord.xy)-.5)/200.*step(.004,rgb.b),1); }`;

type Tex = { t: WebGLTexture; w: number; h: number };
const TX = 128, TY = 64, RAD = Math.PI / 180;
export { lin };
const dirOf = (l: { lon: number; lat: number }) => [Math.cos(l.lat * RAD) * Math.cos(l.lon * RAD), Math.cos(l.lat * RAD) * Math.sin(l.lon * RAD), Math.sin(l.lat * RAD)];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The main shader with its colours already worked out. */
const MAIN = main.replace(/C\((0x[0-9a-f]{6})\)/g, (_, h) => `vec3(${lin(+h).map((v) => v.toFixed(5))})`), SCOUT = MAIN.replace("300 es", "300 es\n#define SCOUT");
/** Where the sun sits by day: low, over the left shoulder. */
const SUNNY = Math.acos(0.56 / Math.hypot(0.62, 0.54, 0.56));
const unit = (a: number[]) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export type Look = { lon: number; lat: number; zoom: number };
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const COUNTRIES = new Map<string, any>((feature(COAST, COAST.objects.countries) as any).features.filter((f: any) => f.geometry).map((f: any) => [f.id, f]));
export const outline = (code: string) => COUNTRIES.get(code);

export class LiveGlobe {
  readonly ball = new Ball(); private moving = false; private frame = 0; private clock = 0;
  readonly gl: WebGL2RenderingContext;
  private progs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>();
  private quad: WebGLBuffer; private fb: WebGLFramebuffer;
  private high!: Tex; private ao!: Tex; private tall!: Tex; private area!: Tex; private mine!: Tex; private glows: Tex[] = []; private hdr: Tex[] = []; private ring!: Tex;
  private grain!: WebGLTexture; private ids!: Tex; private stage!: Tex; private stageTall!: Tex; private times: number[] = []; private last = 0; onFps: (t: string) => void = () => {};
  startMs = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This phone's browser has no WebGL 2.");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This phone can't draw to high-range textures.");
    this.gl = gl; this.fb = gl.createFramebuffer()!;
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    {       this.stars = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.stars); gl.bufferData(gl.ARRAY_BUFFER, STARS, gl.STATIC_DRAW); }
        this.ball.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    handle(canvas, this.ball, (x, y) => { const r = this.size(); return [(x - canvas.clientWidth / 2) / r, (this.middle() - y) / r]; }, () => this.wake(), (at) => { const v = this.ball.at(...at); if (v) this.onTap(Math.atan2(v[1], v[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD); }, (at) => { const v = at && this.ball.at(...at), code = v && this.onPress(Math.atan2(v[1], v[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD); this.pressed = code || ""; return !!code; });
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }
  private made = false;
  /** Make everything the globe is drawn from, a step at a time so the page can show how far along it is. */
  async load(on: (share: number) => void) {
    const t = performance.now(), gl = this.gl, steps = this.prepare(), next = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r)));
    // Reading a pixel back is the only sure way to wait for the drawing, and so to know how far along it is.
    const settle = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.UNSIGNED_BYTE ? gl.UNSIGNED_BYTE : gl.FLOAT, new (gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.UNSIGNED_BYTE ? Uint8Array : Float32Array)(4)); };
    // The big programs are made ready alongside, not after.
    this.compile("main", MAIN); this.compile("scout", SCOUT); this.compile("final", final);
    for (let s = steps.next(); !s.done; s = steps.next()) { settle(); on(s.value); await next(); }
    this.made = true; this.relight(); settle(); on(0.88); await next(); this.moving = true; this.paint(); this.moving = false; settle(); on(1); this.startMs = performance.now() - t; this.redraw();
  }
  private pending = new Map<string, WebGLProgram>();
  /** Start making a program. Asking how it went is what waits for it, so that is left until it is used. */
  private compile(name: string, fs: string, vs = V) {
    const gl = this.gl, p = gl.createProgram()!;
      for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); this.pending.set(name, p); return p;
  }
  private use(name: string, fs: string, vs = V) {
    const gl = this.gl; let e = this.progs.get(name);
    if (!e) {
      const p = this.pending.get(name) ?? this.compile(name, fs, vs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join(" ")}`);
      this.progs.set(name, (e = { p, u: new Map() }));
    }
    gl.useProgram(e.p); let unitNo = 0; const { p, u } = e;
    const at = (n: string) => { if (!u.has(n)) u.set(n, gl.getUniformLocation(p, n)); return u.get(n)!; };
    return { cube: (n: string, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_3D, t); gl.uniform1i(at(n), unitNo++); }, tex: (n: string, t: Tex) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(at(n), unitNo++); }, f: (n: string, ...v: number[]) => (gl as any)[`uniform${v.length}f`](at(n), ...v), i: (n: string, v: number) => gl.uniform1i(at(n), v), all: (n: string, v: Float32Array) => gl.uniform4fv(at(n), v), m: (n: string, v: number[]) => gl.uniformMatrix3fv(at(n), false, v) };
  }
  private full() { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  private tex(w: number, h: number, fmt: number, smooth = true, mips = 1): Tex {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, w, h };
  }
  private into(t: Tex, level = 0) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, level); gl.viewport(0, 0, t.w >> level, t.h >> level); }
  private stars!: WebGLBuffer;
  private each(list: WebGLBuffer, count: number) {
    const gl = this.gl; if (!count) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, list);
    for (const [i, n, o] of [[3, 4, 0], [4, 3, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); gl.vertexAttribDivisor(i, 1); }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); for (const i of [3, 4]) { gl.vertexAttribDivisor(i, 0); gl.disableVertexAttribArray(i); }
  }
  private land(u: ReturnType<LiveGlobe["use"]>, lod = 1) { u.tex("high", this.high); u.f("lod", lod); }
  /** Draw a map shape into a texture, in tiles, so it can be sharper than one canvas allows. */
  private chart(out: Tex, shape: any | Rings | Rings[], stroke = 0, holes: any = null) {
    const gl = this.gl, W = 4096, Hh = 2048, big = out.w / W, c = (this.sheet ??= Object.assign(document.createElement("canvas"), { width: W, height: Hh })), x = c.getContext("2d")!;
    const flat = geoPath(geoEquirectangular().scale(out.w / (2 * Math.PI)).translate([out.w / 2, out.h / 2]).precision(0.1)), rings = (q: Rings) => new Path2D(q.map((r) => "M" + r.map(([a, b]) => `${((a + 180) / 360) * out.w},${((90 - b) / 180) * out.h}`).join("L") + "Z").join(""));
    // Outlines inside outlines are drawn as greys, furthest out and darkest first.
    const nest: Path2D[] = !Array.isArray(shape) ? [new Path2D(flat(shape) ?? "")] : Array.isArray(shape[0][0][0]) ? (shape as Rings[]).map(rings).reverse() : [rings(shape as Rings)], cut = holes && new Path2D(flat(holes) ?? "");
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (let i = 0; i < big; i++) for (let j = 0; j < big; j++) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, W, Hh); x.setTransform(1, 0, 0, 1, -i * W, -j * Hh); x.fillStyle = x.strokeStyle = "#fff"; x.lineWidth = stroke; x.lineJoin = "round"; nest.forEach((p, n) => { const g = Math.round((255 * (n + 1)) / nest.length); x.fillStyle = `rgb(${g},${g},${g})`; if (stroke) x.stroke(p); else x.fill(p); }); if (cut) { x.fillStyle = "#000"; x.fill(cut); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, out.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, i * W, (big - 1 - j) * Hh, gl.RED, gl.UNSIGNED_BYTE, c);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  private sheet?: HTMLCanvasElement; private soften!: (src: Tex, tmp: Tex, out: Tex, km: number, cut: number) => void;
  /** Everything that never changes: stepped land, its soft shading, and the air. */
  private *prepare(): Generator<number, void> {
    const gl = this.gl, W = 4096, Hh = 2048, big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 ? 2 : 1, huge = this.tex(W * big, Hh * big, gl.R8), ink_ = this.tex(W * big, Hh * big, gl.R8), a = this.tex(W, Hh, gl.R16F);
    const tiny = new Set(DOTS.map((d) => d[0]));
    this.chart(huge, all((feature(COAST, COAST.objects.land) as any).geometry, ...DOTS.map(disc))); yield 0.06;
    this.chart(ink_, all(mesh(COAST, COAST.objects.countries, (a: any, b: any) => a !== b && !tiny.has(a.id) && !tiny.has(b.id))), 0.85 * big); yield 0.08;
    const studs = this.tex(W, Hh, gl.R8), stud = this.tex(W, Hh, gl.R16F); this.chart(studs, all(...DOTS.filter((d) => d[3]).map(disc))); yield 0.09;
    const soften = this.soften = (src: Tex, tmp: Tex, out: Tex, km: number, cut: number) => { let u = this.use("blur", blur); this.into(tmp); u.tex("src", src); u.f("dir", 1, 0); u.f("km", km); u.f("cut", 0); this.full(); u = this.use("blur", blur); this.into(out); u.tex("src", tmp); u.f("dir", 0, 1); u.f("cut", cut); this.full(); };
    const BW = W * big, BH = Hh * big, wide = this.tex(BW, BH, gl.R16F), shore = this.tex(BW, BH, gl.R16F);
    const line = this.tex(BW, BH, gl.R16F); soften(huge, wide, shore, 9, 0); yield 0.12;
    const cuts: Tex[] = []; for (const q of [...LAYERS, __STEPS__]) { const raw_ = this.tex(BW, BH, gl.R8), out = this.tex(BW, BH, gl.R16F); this.chart(raw_, q); soften(raw_, wide, out, 9, 0); gl.deleteTexture(raw_.t); cuts.push(out); yield 0.12 + cuts.length * 0.04; }
    soften(ink_, wide, line, 4, 0); soften(studs, a, stud, 6, 0); yield 0.3;
    this.high = this.tex(BW, BH, gl.R16F, true, 8); { const u = this.use("build", build); this.into(this.high); u.tex("shore", shore); ["in1", "in2", "in3", "shelf"].forEach((n, i) => u.tex(n, cuts[i])); u.tex("line", line); u.tex("stud", stud); this.full(); } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.high.t); gl.generateMipmap(gl.TEXTURE_2D); yield 0.32;
    { const half = this.tex(2048, BH, gl.R16F); this.tall = this.tex(2048, 1024, gl.R16F); let u = this.use("tallest", tallest); this.into(half); u.tex("src", this.high); u.f("dir", 1, 0); this.full(); u = this.use("tallest", tallest); this.into(this.tall); u.tex("src", half); u.f("dir", 0, 1); this.full(); gl.deleteTexture(half.t); } yield 0.34;
    this.ao = this.tex(4096, 2048, gl.RG8); { const u = this.use("ao", ambient); this.into(this.ao); this.land(u); u.tex("line", line); this.full(); } yield 0.35;
    const raw = this.tex(1024, 256, gl.RGBA16F); this.ring = this.tex(1024, 256, gl.RGBA16F);
    { const l = unit([-0.36, 0.4, -0.84]), u = this.use("air", air); this.into(raw); u.f("sun", ...l); this.full(); }
    { const u = this.use("ink", ink); this.into(this.ring); u.tex("src", raw); this.full(); }
    this.area = this.tex(4096, 2048, gl.RGBA8); this.grain = grain(gl); this.stage = this.tex(BW, BH, gl.R16F, true, 8); this.stageTall = this.tex(1024, 512, gl.R16F); yield 0.42; yield* this.survey();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const t of [a, raw, huge, ink_, line, studs, stud, wide, shore, ...cuts]) gl.deleteTexture(t.t);
  }
  private scout?: Tex;
  private bead(l: Light) { return 0.0042 + 0.0016 * l.stay; }
  /** A country being coloured in for the first time: its colour spreads out from the first light there. */
  private fresh: string | null = null; private flood = [0, 0, 0, 0]; private dawn = [0, 0, 1];
  /** One light's size while it is being chosen or lit, as a share of its own. */
  private pulse = { id: "", reach: 1, bead: 1 };
  private levels = new Map<string, string>(); private shapes = new Map<string, Path2D>();
  private shapeOf(code: string) {
    let p = this.shapes.get(code); if (p) return p; const W = this.high.w, flat = geoPath(geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, W / 4]).precision(0.1));
    p = new Path2D([...(COUNTRIES.has(code) ? [COUNTRIES.get(code)] : []), ...DOTS.filter((d) => d[0] === code).map(disc)].map((g) => flat(g) ?? "").join("")); this.shapes.set(code, p); return p;
  }
  /** Red for been, dim red for only passed through, green for the one being coloured in. Only repaints what changed. */
  private colour() {
    const gl = this.gl, want = new Map<string, string>();
    for (const l of shown()) { if (l.stay < 0) continue; const now = want.get(l.country); if (!l.faint && l.stay > 0 && l.country !== this.fresh) want.set(l.country, "#f00"); else if (now !== "#f00") want.set(l.country, "#300"); }
    if (this.fresh) want.set(this.fresh, "#0f0");
    const changed = [...new Set([...want.keys(), ...this.levels.keys()])].filter((c) => want.get(c) !== this.levels.get(c)); if (!changed.length && this.mine) return;
    const W = this.high.w, Hh = this.high.h, flat = geoPath(geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, W / 4])); let box = [0, 0, W, Hh];
    if (this.mine && changed.length < 5) { box = [W, Hh, 0, 0]; for (const c of changed) for (const g of [COUNTRIES.get(c), ...DOTS.filter((d) => d[0] === c).map(disc)]) if (g) { const b = flat.bounds(g); box = [Math.min(box[0], b[0][0]), Math.min(box[1], b[0][1]), Math.max(box[2], b[1][0]), Math.max(box[3], b[1][1])]; } box = [Math.max(0, Math.floor(box[0]) - 3), Math.max(0, Math.floor(box[1]) - 3), Math.min(W, Math.ceil(box[2]) + 3), Math.min(Hh, Math.ceil(box[3]) + 3)]; }
    this.mine ??= this.tex(W, Hh, gl.RG8); const T = 2048; this.levels = want; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mine.t);
    for (let x0 = box[0]; x0 < box[2]; x0 += T) for (let y0 = box[1]; y0 < box[3]; y0 += T) {
      const w = Math.min(T, box[2] - x0), h = Math.min(T, box[3] - y0), c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d")!;
      x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.translate(-x0, -y0); for (const [code, tone] of want) { x.fillStyle = tone; x.fill(this.shapeOf(code)); }
      for (const d of DOTS) if (d[3]) { x.fillStyle = want.get(d[0]) ?? "#000"; x.fill(this.shapeOf(d[0])); }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, Hh - y0 - h, gl.RG, gl.UNSIGNED_BYTE, c);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  /** The moment a place is lit: it draws in, then blooms, and a new country fills with colour. */
  async bloom(l: Light, first: boolean) {
    this.fresh = first ? l.country : null; this.flood = [...dirOf(l), 0]; const wide = first ? Math.max(0.08, ...this.corners(l.country).map((c) => apart(l.lat, l.lon, c[1], c[0]) / 6371)) : 0;
    await this.over(first ? 1700 : 1200, (t) => {
      const draw = Math.min(1, t / 0.22), out = Math.max(0, (t - 0.22) / 0.78), back = 1 - (1 - out) ** 3 * (1 + 1.4 * out);
      this.pulse = { id: l.id, reach: out ? 0.25 + 0.75 * back : 1 - 0.75 * ease(draw), bead: out ? 1 + 2.4 * (1 - out) ** 2 : 1 + 2.4 * ease(draw) }; this.flood[3] = wide * 1.05 * (out ? 1 - (1 - out) ** 2 : 0); this.relight();
    });
    this.fresh = null; this.pulse = { id: "", reach: 1, bead: 1 }; this.relight();
  }
  private corners(code: string): [number, number][] { const g = COUNTRIES.get(code)?.geometry; return g ? (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat(2).filter((_: any, i: number) => i % 3 === 0) : []; }
  /** Light everything up in one turn of the globe. */
  async sweep(ms = 5200) {
    const { lat, lon } = this.ball.pose(), z = this.ball.zoom, from = lon + 75; this.dawn = [from * RAD, 0, 0]; this.relight();
    // Light rises just ahead of the middle, and the globe turns to meet it.
    await this.over(ms, (t) => { if (this.ball.grabbed) { this.dawn[2] = 1; return false; } const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; this.dawn[2] = e; this.ball.look(lon + 360 * e, lat + (18 - lat) * Math.min(1, e * 3), z + (1 - z) * Math.min(1, t * 4)); }); this.dawn[2] = 1; this.redraw();
  }
  /** Redo the light. Only needed when trips or the spread change. */
  relight() {
    if (!this.made) return;
    const gl = this.gl, each = (l: Light, r: number, draw: (k: number, x: number, y: number) => void) => {
      const top = Math.abs(l.lat * RAD) + r, half = top > 1.5 ? 0.5 : Math.min(0.5, (r * 1.1) / Math.cos(top) / (2 * Math.PI)); for (const k of [-1, 0, 1]) draw(k, half, r / Math.PI); };
    const start = (t: Tex) => { this.into(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); };
    this.colour();
    start(this.area); gl.blendEquation(gl.MAX);
    for (const l of shown()) {
      if (l.stay < 0) continue; const reach = (Math.max(STAYS[l.stay].reach * S.spread, 60) / 6371) * (l.id === this.pulse.id ? this.pulse.reach : 1) + 1e-4, u = this.use("area", area, lampV);
      this.land(u); u.f("pos", ...dirOf(l)); u.f("reach", reach); u.i("faint", l.faint ? 1 : 0); u.tex("mine", this.mine);
      each(l, reach * 1.15, (k, x, y) => { u.f("box", x, y); u.f("at", l.lon / 360 + 0.5, l.lat / 180 + 0.5, k); this.full(); });
    }
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // How near the sea is to it, to pick out its stretch of shelf.
    this.soften(this.area, (this.glows[1] ??= this.tex(1024, 512, gl.R16F)), (this.glows[0] ??= this.tex(1024, 512, gl.R16F)), 120, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.redraw();
  }
  /** The bright picture and its smaller copies, remade when the size changes. */
  private stack(W: number, Hh: number) {
    if (this.hdr[0]?.w === W && this.hdr[0].h === Hh) return this.hdr;
    const gl = this.gl; for (const t of this.hdr) gl.deleteTexture(t.t); this.hdr = [];
    for (let i = 0, w = W, h = Hh; i < 8; i++, w = Math.max(2, w >> 1), h = Math.max(2, h >> 1)) { const t = this.tex(w, h, i ? gl.R11F_G11F_B10F : gl.RGBA16F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); this.hdr.push(t); }
    return this.hdr;
  }


  private size() { return size(this.canvas.clientWidth); }
  /** How far up the screen the globe has been moved, as a share of its height. Below about -1 it is out of sight. */
  up = 0; private middle() { return this.canvas.clientHeight * (MID - this.up); }
  onTap: (lon: number, lat: number) => void = () => {};
  /** Which country, if any, a touch here would open. It rises to the finger at once, while we wait to see if a second tap follows. */
  onPress: (lon: number, lat: number) => string | undefined = () => undefined; private pressed = "";
  private acts = new Set<(now: number) => boolean>(); private flight = 0;
  /** Run something every frame, 0 to 1 over some milliseconds. */
  over(ms: number, f: (t: number) => void | false) {
    if (this.ball.calm) ms = Math.min(ms, 1); let from = 0;
    return new Promise<void>((done) => { this.acts.add((now) => { from ||= now; const t = Math.min(1, (now - from) / ms); if (f(t) === false || t === 1) { done(); return false; } return true; }); this.wake(); });
  }
  /** Where the globe will be once it has finished sliding. */
  goal = 0;
  private slid = 0; slide(up: number, ms = 600) { this.goal = up; const a = this.up, id = ++this.slid; return this.over(ms, (t) => { if (id !== this.slid) return false; this.up = a + (up - a) * ease(t); }); }
  /** Turn to a place by the shortest way, pulling back a little on long trips. A finger on the globe takes over. */
  fly(to: Partial<Look>, ms = 1000) {
    const b = this.ball, a = b.pose(), z = to.zoom ?? b.zoom, c0 = dirOf(a), c1 = dirOf({ lon: to.lon ?? a.lon, lat: to.lat ?? a.lat }), far = Math.acos(Math.max(-1, Math.min(1, dot(c0, c1)))), id = ++this.flight, z0 = b.zoom;
    const dip = Math.max(0, far - 0.5) * 0.45 * Math.min(1, Math.log(Math.min(z0, z)) + 0.15);
    return this.over(ms * (0.7 + far * 0.35), (t) => {
      if (id !== this.flight || b.grabbed) return false; const e = ease(t), k = Math.sin(far), c = far < 1e-4 || k < 1e-4 ? c1 : c0.map((v, i) => (v * Math.sin((1 - e) * far) + c1[i] * Math.sin(e * far)) / k);
      b.look(Math.atan2(c[1], c[0]) / RAD, Math.asin(c[2] / Math.hypot(...c)) / RAD, Math.max(0.8, Math.exp(Math.log(z0) * (1 - e) + Math.log(z) * e - dip * Math.sin(Math.PI * e))), a.roll * (1 - e));
    });
  }
  /** Slow movement nobody asked for is drawn at sixty frames a second at most, to spare the battery. */
  private lazy = false; private left: Look | null = null; private heading: Look | null = null;
  /** Stop moving by itself, here. */
  stop() { this.flight++; this.lazy = false; this.left = this.heading = null; }
  /** Drift to a place, turning the way the Earth does: gently away, then ever more slowly. */
  drift(to: Look, ms: number) {
    if (this.ball.calm) return; this.stop(); const id = this.flight, { lon, lat } = this.ball.pose(), z = this.ball.zoom, by = ((to.lon - lon + 540) % 360) - 180; this.lazy = true;
    void this.over(ms, (t) => { if (id !== this.flight) return false; const e = 1 - (1 - (t * t * 1.05) / (t + 0.05)) ** 2; this.ball.look(lon + by * e, lat + (to.lat - lat) * e, Math.exp(Math.log(z) + Math.log(to.zoom / z) * e ** 1.5)); if (t === 1) this.lazy = false; });
  }
  /** Turn like the Earth does, for as long as where we are looking doesn't matter. */
  roam() {
    if (this.ball.calm) return; const { lon, lat } = this.ball.pose(), z = this.ball.zoom, was = this.left ?? this.heading ?? { lon, lat, zoom: z }; this.stop(); this.left = was; const id = this.flight; let from = 0, last = 0, on = lon;
    this.acts.add((now) => { if (id !== this.flight) return false; if (this.ball.grabbed) { this.stop(); return false; } from ||= last ||= now; const t = (now - from) / 1000, e = ease(Math.min(1, t / 3)); on += ((now - last) / 1000) * 4 * Math.min(1, t / 2); last = now; this.lazy = t > 3; this.ball.look(on, lat + (14 - lat) * e, Math.exp(Math.log(z) * (1 - e))); return true; }); this.wake();
  }
  /** Go back to where we were before roaming. */
  settle() { const to = this.left; if (!to) return; this.stop(); this.heading = to; void this.fly(to, 900).then(() => { if (this.heading === to) this.heading = null; }); }
  /** What we are looking at, or on the way back to. */
  aim() { return this.left ?? this.heading ?? this.ball.pose(); }
  /** Where the sun is round from the front, then how far the light in the shadows, the air and the sky have come up. */
  private morning: [number, number, number, number] = [SUNNY, 1, 1, 1];
  /** Before sunrise, with the sun straight behind the Earth. */
  dark() { this.morning = [Math.PI, 0, 0, 0]; this.paint(); }
  /** The sun comes round from behind. Hurrying gets it over with, for someone who is already tapping. */
  sunrise(ms = 6500, hurried = () => false) {
    let t = 0, was = 0; const soft = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
    this.acts.add((now) => { t = this.ball.calm ? 1 : Math.min(1, t + ((was ? Math.min(50, now - was) : 0) / ms) * (hurried() ? 7 : 1)); was = now; this.morning = [Math.PI + (SUNNY - Math.PI) * soft(0.04, 1), soft(0.34, 0.97), soft(0.16, 0.78), soft(0, 0.95)]; return t < 1; }); this.wake();
  }
  /** Where a place is on screen once the globe has slid to `goal`, how many pixels a radian covers there, and whether it faces us. */
  where(lon: number, lat: number, up = this.up) { const v = this.ball.toScreen(dirOf({ lon, lat }) as any), r = this.size() * this.ball.zoom; return { x: this.canvas.clientWidth / 2 + v[0] * r, y: this.canvas.clientHeight * (MID - up) - v[1] * r, r, front: v[2] > 0.25 }; }
  /** The country under a point, tiny ones first. */
  country(lon: number, lat: number) {
    const near = DOTS.map((d) => [d[0], apart(lat, lon, d[2], d[1])] as const).filter((d) => d[1] < 45).sort((a, b) => a[1] - b[1])[0];
    return near?.[0] ?? [...COUNTRIES].find(([c, f]) => { const [[w, s], [e, n]] = this.box(c); return lat >= s && lat <= n && (w <= e ? lon >= w && lon <= e : lon >= w || lon <= e) && geoContains(f, [lon, lat]); })?.[0];
  }
  private boxes = new Map<string, [[number, number], [number, number]]>(); private box(c: string) { let b = this.boxes.get(c); if (!b) this.boxes.set(c, (b = geoBounds(COUNTRIES.get(c)))); return b; }
  /** Every country's number on the map, a sparse outline of it as directions, its middle and how far it reaches from there. */
  private lands: { code: string; dirs: Float32Array; mid: number[]; wide: number }[] = []; private who!: Uint8Array;
  private *survey(): Generator<number, void> {
    const gl = this.gl, W = this.high.w, Hh = this.high.h, TW = 4096, TH = 2048, c = this.sheet!, x = c.getContext("2d")!, sheet = this.tex(TW, TH, gl.RGBA8, false);
    const codes = [...new Set([...COUNTRIES.keys(), ...DOTS.map((d) => d[0])])].filter(Boolean).slice(0, 254), tiny = new Set(DOTS.map((d) => d[0])), order = codes.map((code, i) => ({ code, i: i + 1 })).sort((a, b) => +tiny.has(a.code) - +tiny.has(b.code)); const raw = this.tex(W, Hh, gl.R8, false);
    for (let i = 0; i < W / TW; i++) for (let j = 0; j < Hh / TH; j++) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, TW, TH); x.setTransform(1, 0, 0, 1, -i * TW, -j * TH); for (const { code, i: n } of order) { x.fillStyle = `rgb(${n},${(n * 89) % 256},${(n * 157) % 256})`; x.fill(this.shapeOf(code)); }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      const u = this.use("sort", sort); this.into(raw); gl.viewport(i * TW, Hh - (j + 1) * TH, TW, TH); u.tex("src", sheet); this.full(); yield 0.42 + (0.2 * (i * (Hh / TH) + j + 1) * TW * TH) / (W * Hh);
    }
    { const small = this.tex(2048, 1024, gl.RGBA8), u = this.use("copy", H + "uniform sampler2D src; out vec4 o; void main(){ o=texture(src,uv); }"), px = new Uint8Array(2048 * 1024 * 4); this.into(small); u.tex("src", raw); this.full(); gl.readPixels(0, 0, 2048, 1024, gl.RGBA, gl.UNSIGNED_BYTE, px); this.who = new Uint8Array(2048 * 1024); for (let i = 0; i < this.who.length; i++) this.who[i] = px[i * 4]; gl.deleteTexture(small.t); } gl.deleteTexture(sheet.t); { this.ids = this.tex(W, Hh, gl.RGBA8, false); const u = this.use("pair", pair); this.into(this.ids); u.tex("src", raw); this.full(); gl.deleteTexture(raw.t); } yield 0.66;
    this.lands = codes.map((code) => {
      const g = COUNTRIES.get(code)?.geometry, rings: number[][][] = [...(g ? (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((p: any) => p[0]) : []), ...DOTS.filter((d) => d[0] === code).map((d) => disc(d).coordinates[0])], out: number[][] = [];
      for (const r of rings) { let last: number[] | null = null; for (const [lon, lat] of r) { const v = dirOf({ lon, lat }); if (last) { const far = Math.acos(Math.min(1, dot(last, v))); if (far < 0.004) continue; for (let k = 1, n = Math.ceil(far / 0.02); k < n && n < 40; k++) out.push(unit(last.map((q, i) => q + ((v[i] - q) * k) / n))); } out.push(v); last = v; } }
      const f = COUNTRIES.get(code) ?? disc(DOTS.find((d) => d[0] === code)!), [lon, lat] = geoCentroid(f), mid = dirOf({ lon, lat }); return { code, dirs: new Float32Array(out.flat()), mid, wide: out.reduce((m, v) => Math.max(m, Math.acos(Math.max(-1, Math.min(1, dot(mid, v))))), 0) };
    });
    yield 0.71;
    // Which countries touch each patch of the map, and which come near enough to shade it.
    const S_ = 2048 / TX, sets = Array.from({ length: TX * TY }, () => new Set<number>()); for (let y = 0; y < 1024; y++) for (let x = 0; x < 2048; x++) { const id = this.who[y * 2048 + x]; if (id) for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const ty = Math.floor((y + j) / S_); if (ty >= 0 && ty < TY) sets[ty * TX + Math.floor(((x + i + 2048) % 2048) / S_)].add(id); } }
    this.within = sets.map((q) => [...q]); this.around = sets.map((_, t) => { const ty = Math.floor(t / TX), tx = t % TX, wide = Math.min(TX >> 1, Math.ceil(75 / ((40030 / TX) * Math.max(0.03, Math.cos(((ty + 0.5) / TY - 0.5) * Math.PI))))), all = new Set<number>(); for (let j = -1; j <= 1; j++) if (sets[(ty + j) * TX]) for (let i = -wide; i <= wide; i++) for (const id of sets[(ty + j) * TX + ((tx + i + TX) % TX)]) all.add(id); return [...all]; }); yield 0.76;
    for (let l = 0; l < 6; l++) this.bake("stage", stage, this.high, this.stage, l, [2 ** l / this.high.w, 2 ** l / this.high.h]); this.bake("stageTall", stageTall, this.tall, this.stageTall, 0, [95 / 40030, 95 / 20015]);
    for (let t = 0; t < TX * TY; t++) { const lat = ((Math.floor(t / TX) + 0.5) / TY - 0.5) * Math.PI, lon = (((t % TX) + 0.5) / TX - 0.5) * 2 * Math.PI, c = Math.cos(lat); this.spots.set([c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat), Math.hypot(Math.PI / TY, (2 * Math.PI / TX) * Math.min(1, c + Math.PI / TY / 2)) / 2], t * 4); }
  }
  /** The middle of each patch as a direction, and how far its corners are from it. */
  private spots = new Float32Array(TX * TY * 4);
  /** How far each country is raised, by its number. It falls away smoothly with distance from the middle of the view, so
   *  several ride up and down together as the globe turns: `reach` is how far that goes and `curve` how it falls. */
  private ups = new Float32Array(256); private peak = 0; heights = { top: 1.8, reach: 0.26, curve: 1.3, middle: 0.7 };
  private rise(dt: number) {
    if (!this.made) return false;
    const c = this.ball.m[2], z = this.ball.zoom, H_ = this.heights, k = Math.max(0, Math.min(1, (z - 1.25) / 0.75)), top = H_.top * k * k * (3 - 2 * k), R = H_.reach / z, soon = this.ball.calm ? 1 : 1 - Math.exp(-dt / 0.07), over = this.who[Math.min(1023, Math.floor((Math.asin(Math.max(-1, Math.min(1, c[2]))) / Math.PI + 0.5) * 1024)) * 2048 + (Math.floor((Math.atan2(c[1], c[0]) / (2 * Math.PI) + 0.5) * 2048) % 2048)]; let busy = false; this.peak = 0;
    this.lands.forEach((l, i) => {
      let to = 0; if (top > 0) { const far = Math.acos(Math.max(-1, Math.min(1, dot(l.mid, c)))); if (i + 1 === over || far - l.wide < R * 3) {
        let near = -1; if (i + 1 === over) near = 1; else for (let q = 0, d = l.dirs; q < d.length; q += 3) near = Math.max(near, d[q] * c[0] + d[q + 1] * c[1] + d[q + 2] * c[2]);
        to = top * Math.max(0, Math.exp(-((((near >= 1 ? 0 : Math.acos(near)) + H_.middle * Math.min(far, R)) / R) ** H_.curve)) * 1.07 - 0.07); } }
      if (l.code === this.pressed) to += 0.8;
      const was = this.ups[i + 1]; let now = was + (to - was) * soon; if (Math.abs(to - now) < 0.003) now = to; if (to !== now || to !== was) busy = true; this.ups[i + 1] = now; this.peak = Math.max(this.peak, now);
    }); return busy;
  }
  /** Write the raised countries into the copy of the map, for the part in view and at the detail in use. */
  private raise(lod: number) {
    const r = this.size() * this.ball.zoom, x = this.canvas.clientWidth / 2 / r, y0 = -(this.canvas.clientHeight - this.middle()) / r, y1 = this.middle() / r, [E, N, C] = this.ball.m, P = this.spots, step_ = this.steps;
    for (let i = 1; i < 256; i++) this.laid[i] = (step_[i] = Math.round(this.ups[i] * 100)) / 100;
    // Only patches in view, with 5° to spare, holding a country whose height has changed since they were last written.
    const inView: number[] = []; for (let t = 0; t < TX * TY; t++) { const p = t * 4, a = P[p], b = P[p + 1], c = P[p + 2], far = P[p + 3] + 0.09; if (a * C[0] + b * C[1] + c * C[2] < -far) continue; const px = a * E[0] + b * E[1] + c * E[2], py = a * N[0] + b * N[1] + c * N[2]; if (Math.abs(px) < x + far && py > y0 - far && py < y1 + far) inView.push(t); }
    const stale = (seen: Int32Array, near: number[][]) => { let k = 0; for (const t of inView) { const ids = near[t]; if (!ids.length) continue; let key = 0; for (const id of ids) key = (Math.imul(key, 211) + step_[id]) | 0; if (key !== seen[t]) { seen[t] = key; this.patch[k++] = t % TX; this.patch[k++] = Math.floor(t / TX); } } return k / 2; };
    const f = Math.floor(lod); for (const l of new Set([f, Math.ceil(lod)])) this.bake("stage", stage, this.high, this.stage, l, [2 ** l / this.high.w, 2 ** l / this.high.h], stale((this.seen[l] ??= new Int32Array(TX * TY)), this.within)); this.bake("stageTall", stageTall, this.tall, this.stageTall, 0, [95 / 40030, 95 / 20015], stale((this.seen[9] ??= new Int32Array(TX * TY)), this.around));
  }
  /** Heights as written to the map, in small steps, so patches written at different moments still meet. */
  private laid = new Float32Array(256); private steps = new Int32Array(256); private patch = new Float32Array(TX * TY * 2); private patches?: WebGLBuffer; private seen: Int32Array[] = []; private within: number[][] = []; private around: number[][] = [];
  /** Copy one level of a map across with the raised countries added: some patches of it, or all of it. */
  private bake(name: string, fs: string, from: Tex, out: Tex, level: number, by: [number, number], count = -1) {
    if (!count) return; const gl = this.gl; if (count < 0) { count = 0; for (let y = 0; y < TY; y++) for (let x = 0; x < TX; x++) { this.patch[count * 2] = x; this.patch[count++ * 2 + 1] = y; } }
    const u = this.use(name, fs, tileV); this.into(out, level); u.tex("src", from); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, level); u.tex("ids", this.ids); u.f("by", ...by); u.f("grid", TX, TY); u.all("ups", this.laid);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, (this.patches ??= gl.createBuffer()!)); gl.bufferData(gl.ARRAY_BUFFER, this.patch.subarray(0, count * 2), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(3, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); gl.vertexAttribDivisor(3, 0); gl.disableVertexAttribArray(3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
  }
  private warm = false; private calmed = 0;
  private low = 0;
  /** Told how far down the screen the globe reaches, whenever that changes. */
  onEdge: (y: number) => void = () => {};
  /** Called when the globe comes to rest. */
  onRest: () => void = () => {};
  /** Keep drawing until the ball comes to rest. */
  wake() { if (this.moving) return; this.moving = true; this.clock = performance.now(); cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(this.tick); }
  private tick = (now: number) => { if (this.lazy && now - this.clock < 15) { this.frame = requestAnimationFrame(this.tick); return; } const dt = Math.max(0, now - this.clock) / 1000; this.clock = now; for (const f of [...this.acts]) if (!f(now)) this.acts.delete(f); const turning = this.ball.step(dt), rising = this.rise(Math.min(dt, 0.05)); if (turning || rising || this.acts.size) this.calmed = now; this.moving = now - this.calmed < 140; this.paint(); if (!this.moving) this.onRest(); if (this.moving) this.frame = requestAnimationFrame(this.tick); };
  redraw() { if (this.moving) return; cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.paint()); }
  private paint() {
    if (!this.made) return;
    const gl = this.gl, c = this.canvas, now = performance.now(), dpr = window.devicePixelRatio || 1;
    if (now - this.last < 100) { this.times.push(now - this.last); if (this.times.length >= 20) { const m = this.times.sort((a, b) => a - b)[10]; this.times = []; this.onFps(`${Math.round(1000 / m)} fps`); } }
    this.last = now;
    const k = dpr, W = Math.round(c.clientWidth * k), Hh = Math.round(c.clientHeight * k); if (!W) return;
    if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; }
    const hdr = this.stack(W, Hh);
    const [E, N, C] = this.ball.m, zoom = this.ball.zoom, rad = this.size() * zoom * k, mid = [W / 2, Hh * (1 - MID + this.up)];
    const km = 6371 / rad, lod = Math.max(0, Math.min(5, Math.log2((km * this.high.w) / 40030) + 0.6));
    // Done once at the start whatever is up, or the first country to rise would stutter while its program is made ready.
    const lifted = this.peak > 0; if (lifted || !this.warm) { this.warm = true; this.raise(lod); } this.into(hdr[0]);
    const draw = (name: string, fs: string, by: number, scouted: number) => {
      const u = this.use(name, fs); u.tex("high", lifted ? this.stage : this.high); u.f("lod", lod); u.f("peak", this.peak); u.tex("base_", this.high); u.f("morning", ...this.morning); u.tex("area", this.area); u.tex("mine", this.mine); u.tex("near_", this.glows[0]); u.tex("tall", lifted ? this.stageTall : this.tall); u.tex("ao", this.ao); u.tex("ring", this.ring); if (scouted) u.tex("scout", this.scout!); u.i("scouted", scouted);
      u.f("px", W * by, Hh * by); u.f("mid", mid[0] * by, mid[1] * by); u.f("rad", rad * by); u.m("turn", [...E, ...N, ...C]); u.i("still", this.moving ? 0 : 1); u.f("flood", ...this.flood); u.f("dawn", ...this.dawn); this.full();
    };
    const sw = Math.ceil(W / 4), sh = Math.ceil(Hh / 4); if (this.scout?.w !== sw || this.scout.h !== sh) { if (this.scout) gl.deleteTexture(this.scout.t); this.scout = this.tex(sw, sh, gl.RG16F); }
    if (this.moving) { this.into(this.scout); draw("scout", SCOUT, 0.25, 0); this.into(hdr[0]); }
    draw("main", MAIN, 1, this.moving ? 1 : 0);
    gl.colorMask(true, true, true, false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); { const q = this.use("star", starF, starV); q.f("px", W, Hh); q.f("mid", ...mid); q.f("rad", rad); q.f("day", this.morning[3]); q.m("turn", [...E, ...N, ...C]); this.each(this.stars, 3200); }
    // The lamps themselves: tiny and far brighter than anything they light.
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const l of shown()) {
      if (l.stay < 0) continue; if (this.dawn[2] < 1 && (((l.lon * RAD - this.dawn[0]) / (2 * Math.PI)) % 1 + 1) % 1 > this.dawn[2]) continue; const d = dirOf(l), v = [dot(d, E), dot(d, N), dot(d, C)]; if (v[2] < 0.03) continue;
      const b = this.use("bead", beadF, beadV), dim = Math.min(1, Math.max(0, v[2] - 0.1) * 3) ** 2 * this.morning[1] ** 2; const tall = 1.028 + 0.02 * this.ups[this.lands.findIndex((q) => q.code === l.country) + 1]; b.f("dim", dim); b.f("px", W, Hh); b.f("at", mid[0] + v[0] * rad * tall, mid[1] + v[1] * rad * tall); b.f("r", ((this.bead(l) * (l.id === this.pulse.id ? this.pulse.bead : 1)) / Math.sqrt(zoom)) * rad); b.f("rgb", ...lin(l.faint ? 0xc8d8ff : 0xffe2b4).map((x) => x * (l.faint ? 1.2 : 9))); this.full();
    }
    gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
    for (let i = 1; i < hdr.length; i++) { const q = this.use("down", down); this.into(hdr[i]); q.tex("src", hdr[i - 1]); this.full(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = hdr.length - 1; i > 1; i--) { const q = this.use("up", up); this.into(hdr[i - 1]); q.tex("src", hdr[i]); q.f("w", 0.85); this.full(); }
    gl.disable(gl.BLEND); this.last_ = { W, Hh, mid, rad }; { const low = (Hh - mid[1] + rad * 1.02) / k; if (low !== this.low) { this.low = low; this.onEdge(low); } } this.finish(); clearTimeout(this.lap); if (!this.moving) this.lap = setTimeout(this.idle, 33);
  }
  private last_ = { W: 0, Hh: 0, mid: [0, 0], rad: 1 }; private lap: any;
  /** Put the finished picture on screen, with the sea's glitter as it is right now. */
  private finish() {
    const gl = this.gl, { W, Hh, mid, rad } = this.last_, [E, N, C] = this.ball.m; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh);
    const e = this.use("final", final); e.tex("src", this.hdr[0]); e.tex("glow", this.hdr[1]); e.f("amount", 0.05); e.cube("grain", this.grain); e.f("rough", GRAINS[S.grain]); e.f("dot_", W / this.canvas.clientWidth * 0.55); e.f("time", (performance.now() / 1000) % 5000); e.f("px", W, Hh); e.f("mid", ...mid); e.f("rad", rad); e.m("turn", [...E, ...N, ...C]); this.full();
  }
  /** Between touches only the glitter moves: thirty times a second, and only while it is in view. */
  private idle = () => {
    if (this.moving || this.ball.calm) return; const { W, Hh, mid, rad } = this.last_, x = mid[0] - 0.355 * rad, y = mid[1] + 0.309 * rad, far = 0.5 * rad;
    if (x + far < 0 || y - far > Hh || y + far < 0 || x - far > W) return; requestAnimationFrame(() => { if (this.moving) return; this.finish(); this.lap = setTimeout(this.idle, 25); });
  }
}
