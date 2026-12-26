// PROTOTYPE, throwaway. The clay globe, live: slow light is worked out once into maps, then each frame just reads them.
import { geoEquirectangular, geoPath } from "d3-geo";
import { Ball, handle } from "./ball";
import { S, STAYS, shapes, shown, type Light } from "./kit";

const V = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0,1); }`;
const H = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; in vec2 uv; const float PI=3.14159265;
`;
const TERRAIN = `
uniform sampler2D sdf;
const float STEP=.016;
vec2 toUv(vec3 w){ return vec2(atan(w.y,w.x)/(2.*PI)+.5, asin(clamp(w.z,-1.,1.))/PI+.5); }
vec3 toDir(vec2 t){ float o=(t.x-.5)*2.*PI, l=(t.y-.5)*PI; return vec3(cos(l)*cos(o),cos(l)*sin(o),sin(l)); }
float lev(vec2 d){ return smoothstep(.25,.72,d.x)*(1.+smoothstep(165.,200.,d.y)+smoothstep(470.,510.,d.y)); }
vec4 smoothTex(sampler2D s,vec2 t){ vec2 z=vec2(textureSize(s,0)),p=t*z-.5,f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, k=c+d; vec2 l=(p-.5+b/g)/z, h=(p+1.5+d/k)/z;
  return g.y*(g.x*textureLod(s,l,0.)+k.x*textureLod(s,vec2(h.x,l.y),0.))+k.y*(g.x*textureLod(s,vec2(l.x,h.y),0.)+k.x*textureLod(s,h,0.)); }
float level(vec2 t){ return lev(textureLod(sdf,t,0.).rg); }
float fine(vec2 t){ return lev(smoothTex(sdf,t).rg); }
void frame(vec3 w,out vec3 e,out vec3 n){ e=normalize(vec3(-w.y,w.x,1e-6)); n=cross(w,e); }
vec3 normalAt(vec3 w,float eps){ vec3 e,n; frame(w,e,n);
  float dx=fine(toUv(normalize(w+e*eps)))-fine(toUv(normalize(w-e*eps))), dy=fine(toUv(normalize(w+n*eps)))-fine(toUv(normalize(w-n*eps)));
  return normalize(w-(e*dx+n*dy)*STEP/(2.*eps)); }
`;
const blur = H + `uniform sampler2D src; uniform vec2 dir; uniform float km; uniform float cut; out vec4 o;
void main(){ float c=max(cos((uv.y-.5)*PI),.04); vec2 s=dir.x>0.?vec2(km/40030./c,0.):vec2(0.,km/20015.); float t=0.,w=0.;
  for(int i=-10;i<=10;i++){ float x=float(i)*.27, g=exp(-x*x*.5); t+=g*texture(src,uv+s*x).r; w+=g; } t/=w; o=vec4(cut>0.?step(cut,t):t,0,0,1); }`;
const seed = H + `uniform sampler2D src; out uvec4 o; void main(){ ivec2 z=textureSize(src,0),p=ivec2(gl_FragCoord.xy); float m=texelFetch(src,p,0).r; bool e=false;
  for(int i=0;i<4;i++){ ivec2 q=p+ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1))[i]; q.x=(q.x+z.x)%z.x; q.y=clamp(q.y,0,z.y-1); if(m>.5&&texelFetch(src,q,0).r<.5) e=true; }
  o=e?uvec4(p,0,0):uvec4(65535u); }`;
const DIST = `float far(ivec2 p,uvec2 q,ivec2 z){ if(q.x==65535u) return 1e9; float c=cos((float(p.y)+.5)/float(z.y)*PI-PI*.5); float dx=abs(float(p.x)-float(q.x)); dx=min(dx,float(z.x)-dx); vec2 d=vec2(dx*c,float(p.y)-float(q.y))*(40030./float(z.x)); return length(d); }`;
const flood = H + DIST + `uniform usampler2D src; uniform int k; out uvec4 o; void main(){ ivec2 z=textureSize(src,0),p=ivec2(gl_FragCoord.xy); uvec2 b=uvec2(65535u); float m=1e8;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ ivec2 q=p+ivec2(i,j)*k; q.x=(q.x+z.x)%z.x; if(q.y<0||q.y>=z.y) continue; uvec2 s=texelFetch(src,q,0).rg; float d=far(p,s,z); if(d<m){m=d;b=s;} } o=uvec4(b,0,0); }`;
const signed = H + DIST + `uniform usampler2D src; uniform sampler2D land; out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float d=min(far(p,texelFetch(src,p,0).rg,textureSize(src,0)),900.); o=vec4(texelFetch(land,p,0).r>.5?d:-d,0,0,1); }`;
const join = H + `uniform sampler2D coast,inland; out vec4 o; void main(){ o=vec4(texture(coast,uv).r,texture(inland,uv).r,0,1); }`;
const ambient = H + TERRAIN + `out vec4 o; void main(){ vec3 w=toDir(uv),e,n; frame(w,e,n); float h0=level(uv)*STEP, a=0.;
  for(int i=0;i<14;i++){ float t=float(i)*PI/7.; vec3 d=cos(t)*e+sin(t)*n; float m=0.; for(int j=1;j<=8;j++){ float x=.0022*pow(1.55,float(j-1)); m=max(m,(level(toUv(normalize(w+d*x)))*STEP-h0-x*x*.5)/x); } a+=m/sqrt(1.+m*m); }
  o=vec4(1.-.85*a/14.,0,0,1); }`;
// One lamp's light on the ground around it, with soft shadows from the steps.
const lampV = `#version 300 es
in vec2 a; uniform vec3 at; uniform vec2 box; out vec2 uv; void main(){ vec2 c=at.xy+a*box; uv=c+vec2(at.z,0); gl_Position=vec4(uv*2.-1.,0,1); }`;
const lamp = H + TERRAIN + `uniform vec3 pos,rgb; uniform float size,power; out vec4 o; void main(){ vec3 w=toDir(uv); float h=level(uv)*STEP; vec3 p=w*(1.+h+.0008), L=pos-p; float r2=dot(L,L), r=sqrt(r2); L/=r;
  float c=max(dot(normalAt(w,.0012),L),0.); if(c<=0.) discard; float s=1.;
  for(int i=1;i<=34;i++){ float f=float(i)/35.; f*=f; vec3 q=p+L*r*f; float R=length(q); if(R>1.05) break; float gap=R-1.-level(toUv(q/R))*STEP; s=min(s,smoothstep(-.5,.5,gap/(size*.9*f+.0012))); }
  o=vec4(rgb*power*size*size/(r2+size*size*.1)*c*s,1); }`;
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
const TONE = `vec3 tone(vec3 c){ float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04; c-=f; float p=max(c.r,max(c.g,c.b)); if(p>=.76){ float n=1.-.0576/(p-.52); c*=n/p; c=mix(vec3(n),c,1./(.15*(p-n)+1.)); } c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }`;
const main = H + TERRAIN + RING + TONE + `uniform sampler2D light,ao,ring,area,spill,way; const float GAIN=1.,GLOW=1.5; 
 uniform vec2 px,mid; uniform float rad; uniform mat3 turn; uniform int still; out vec4 o;
vec3 C(int h){ vec3 c=vec3(h>>16&255,h>>8&255,h&255)/255.; return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 shade(vec2 f){ float t=pow(f.y/px.y,.78)*2.; vec3 col=t<1.?mix(C(0xf7b9a4),C(0xa9648f),t):mix(C(0xa9648f),C(0x2b2262),t-1.);
  { float g=px.x/26.; vec2 k=floor(f/g); float r=hash(k); vec2 s=(k+.2+.6*vec2(hash(k+3.),hash(k+7.)))*g; if(r>.86) col+=vec3(.82,.87,1.)*exp(-dot(f-s,f-s)/(px.x*px.x*2.2e-6))*(.04+.4*pow(hash(k+11.),4.))*clamp((f.y/px.y-.5)*2.4,0.,1.); }
  vec2 p=(f-mid)/rad; float q=length(p); const float O=1.+3.*STEP;
  if(q<O){ float zt=sqrt(O*O-q*q), zb=q<1.?sqrt(1.-q*q):0.; float z=zt,last=zt; bool hit=false; vec3 w; int N=int(mix(9.,22.,smoothstep(.45,.95,q))); // looking straight down needs few steps
    for(int i=1;i<=N;i++){ z=mix(zt,zb,float(i)/float(N)); vec3 v=vec3(p,z); float R=length(v); w=turn*(v/R); if(R-1.<=level(toUv(w))*STEP+1e-5){ hit=true; break; } last=z; }
    if(hit||q<1.){ float a=last,b=z; for(int i=0;i<5;i++){ float m=(a+b)*.5; vec3 v=vec3(p,m); float R=length(v); vec2 k=toUv(turn*(v/R)); if(R-1.<=(i<3?level(k):fine(k))*STEP) b=m; else a=m; }
      vec3 v=vec3(p,b); w=turn*normalize(v); vec2 u=toUv(w); float l=fine(u); vec3 n=l>.004?normalAt(w,max(.0011,.7/rad)):w; vec3 vn=n*turn;
      float g=clamp((l-1.)*.5,0.,1.)*2.; vec3 land=g<1.?mix(C(0xc9c0d8),C(0xd8cede),g):mix(C(0xd8cede),C(0xe8dde2),g-1.); float is=smoothstep(.01,.06,l); vec3 base=mix(C(0xa088c0),land,is);
      vec3 E=C(0x8086d8)*.36*textureLod(ao,u,0.).r; E+=C(0xffab94)*1.8/PI*max(dot(vn,normalize(vec3(-.42,.44,-.79))),0.)*3.; E+=C(0x8ea6ff)*.55/PI*max(dot(vn,normalize(vec3(-.8,.7,.55))),0.);
      vec3 lamps=smoothTex(light,u).rgb, own=smoothTex(area,u).rgb;
      float a0=textureLod(ao,u,0.).r; vec3 thrown=smoothTex(spill,u).rgb, from=smoothTex(way,u).rgb; float lit_=max(thrown.r,thrown.b);
      base=mix(base,C(0xc08a86),(1.-is)*.4*smoothstep(0.,.8,lit_)*step(thrown.b,thrown.r));
      col=base*(E+lamps+thrown*GAIN*(max(dot(n,from),0.)*.85+.15)*(.4+.6*a0));
      col+=own*GLOW*(.35+.65*a0)*(.25+.75*pow(max(dot(n,w),0.),2.)); } }
  if(q<R1&&q>R0){ vec4 a=texture(ring,vec2(atan(p.y,p.x)/(2.*PI)+1.,(q-R0)/(R1-R0))); a.a*=smoothstep(R0,R0+.12,q); col=mix(col,a.rgb,a.a); }
  return col; }
void main(){ vec2 f=gl_FragCoord.xy; vec3 c=still==1?(shade(f+vec2(-.375,-.125))+shade(f+vec2(.125,-.375))+shade(f+vec2(.375,.125))+shade(f+vec2(-.125,.375)))/4.:shade(f); o=vec4(c,1); }`;
// The land someone has been to, as something that shines: full reach, with an edge.
const area = H + TERRAIN + `uniform vec3 pos,hot,cool; uniform float reach,power; out vec4 o;
float wave(vec3 p){ return (sin(p.x*1.7+p.y*2.3)+sin(p.y*1.9-p.z*2.7+1.3)+sin(p.z*2.1+p.x*2.9+4.1))/3.; }
void main(){ vec3 w=toDir(uv); float x=acos(clamp(dot(w,pos),-1.,1.))/reach; if(x>=1.09) discard; x/=1.+.075*wave(w*14.)+.035*wave(w*37.); if(x>=1.) discard; // a hand-cut edge, not a compass one
  float in_=1.-x*x, edge=smoothstep(1.,.8,x), land=smoothstep(.3,.75,textureLod(sdf,uv,0.).r); o=vec4(mix(cool,hot,smoothstep(0.,1.,in_*in_))*(.3+.5*in_+.9*pow(in_,4.))*power*edge*land,1); }`;
// What each spot receives from the shining land it can see: walk outwards all round, keeping track of the skyline.
const gather = H + TERRAIN + `uniform sampler2D area; uniform int way; out vec4 o; void main(){ vec3 w=toDir(uv),e,n; frame(w,e,n); float h0=level(uv)*STEP, all=0.; vec3 sum=vec3(0),dir=vec3(0);
  const int A=24,R=16; for(int i=0;i<A;i++){ float t=(float(i)+.5)*2.*PI/float(A); vec3 d=cos(t)*e+sin(t)*n; float sky=-9.,prev=0.;
    for(int j=1;j<=R;j++){ float x=.42*pow(float(j)/float(R),2.), mid=(x+prev)*.5, dr=x-prev; prev=x; vec2 q=toUv(normalize(w+d*tan(mid))); float h=level(q)*STEP-h0-mid*mid*.5, seen=smoothstep(-.12,.05,(h+.006)/mid-sky); sky=max(sky,h/mid);
      vec3 L=textureLod(area,q,clamp(log2(mid*.26/.00153),0.,6.)).rgb*seen; float up=.022, k=mid*dr*(2.*PI/float(A))/(mid*mid+up*up)*exp(-mid*9.); vec3 c=L*k; float l=max(c.r,c.b); sum+=c; dir+=l*normalize(d*mid+w*(up+.25*mid)); all+=l; } }
  o=way==1?vec4(dir/max(all,1e-5),1):vec4(sum,1); }`;
const beadV = `#version 300 es
in vec2 a; uniform vec2 px,at; uniform float r; out vec2 u; void main(){ u=a; gl_Position=vec4((at+a*r)/px*2.-1.,0,1); }`;
const beadF = `#version 300 es
precision highp float; in vec2 u; uniform vec3 rgb; uniform float dim; out vec4 o; void main(){ float k=smoothstep(1.,.55,length(u))*dim; o=vec4(rgb*k,k); }`;
// Bloom: the bright picture spread through a stack of ever smaller copies, as a lens does.
const down = H + `uniform sampler2D src; out vec4 o; void main(){ vec2 d=1./vec2(textureSize(src,0)); vec3 c=texture(src,uv).rgb*.5; for(int i=0;i<4;i++) c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.125; o=vec4(min(c,vec3(24.)),1); }`;
const up = H + `uniform sampler2D src; uniform float w; out vec4 o; void main(){ vec2 d=1./vec2(textureSize(src,0)); vec3 c=texture(src,uv).rgb*.25; for(int i=0;i<4;i++){ vec2 a=i%2==0?vec2(1,0):vec2(0,1); a*=i<2?1.:-1.; c+=texture(src,uv+d*a).rgb*.125; c+=texture(src,uv+d*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb*.0625; } o=vec4(c*w,1); }`;
const final = H + TONE + `uniform sampler2D src,glow; uniform float amount; out vec4 o; float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ o=vec4(tone(texture(src,uv).rgb+texture(glow,uv).rgb*amount)+(hash(gl_FragCoord.xy)-.5)/200.,1); }`;

type Tex = { t: WebGLTexture; w: number; h: number };
const MID = 0.485, RAD = Math.PI / 180, lin = (h: number) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const dirOf = (l: { lon: number; lat: number }) => [Math.cos(l.lat * RAD) * Math.cos(l.lon * RAD), Math.cos(l.lat * RAD) * Math.sin(l.lon * RAD), Math.sin(l.lat * RAD)];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: number[]) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class LiveGlobe {
  readonly ball = new Ball(); private moving = false; private frame = 0; private clock = 0;
  readonly gl: WebGL2RenderingContext;
  private progs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>();
  private quad: WebGLBuffer; private fb: WebGLFramebuffer;
  private sdf!: Tex; private ao!: Tex; private light!: Tex; private area!: Tex; private spill!: Tex; private way!: Tex; private hdr: Tex[] = []; private ring!: Tex; private levels = new Map<string, number>();
  /** Drawing scale, lowered while moving if the phone can't keep up. */
  private scale = 1; private times: number[] = []; private last = 0; onFps: (t: string) => void = () => {};
  startMs = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This phone's browser has no WebGL 2.");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This phone can't draw to high-range textures.");
    this.gl = gl; this.fb = gl.createFramebuffer()!;
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const t = performance.now(); this.prepare(); this.relight(); gl.finish(); this.startMs = performance.now() - t;
    this.ball.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    handle(canvas, this.ball, (x, y) => { const r = this.size(); return [(x - canvas.clientWidth / 2) / r, (canvas.clientHeight * MID - y) / r]; }, () => this.wake());
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }
  private use(name: string, fs: string, vs = V) {
    const gl = this.gl; let e = this.progs.get(name);
    if (!e) {
      const p = gl.createProgram()!;
      for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`); }
      gl.bindAttribLocation(p, 0, "a"); gl.bindAttribLocation(p, 1, "n"); gl.bindAttribLocation(p, 2, "m"); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
      this.progs.set(name, (e = { p, u: new Map() }));
    }
    gl.useProgram(e.p); let unitNo = 0; const { p, u } = e;
    const at = (n: string) => { if (!u.has(n)) u.set(n, gl.getUniformLocation(p, n)); return u.get(n)!; };
    return { tex: (n: string, t: Tex) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(at(n), unitNo++); }, f: (n: string, ...v: number[]) => (gl as any)[`uniform${v.length}f`](at(n), ...v), i: (n: string, v: number) => gl.uniform1i(at(n), v), m: (n: string, v: number[]) => gl.uniformMatrix3fv(at(n), false, v) };
  }
  private full() { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  private tex(w: number, h: number, fmt: number, smooth = true, mips = 1): Tex {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, w, h };
  }
  private into(t: Tex) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); gl.viewport(0, 0, t.w, t.h); }
  /** Everything that never changes: stepped land, its soft shading, and the air. */
  private prepare() {
    const gl = this.gl, W = 4096, Hh = 2048, c = document.createElement("canvas"); c.width = W; c.height = Hh;
    const x = c.getContext("2d")!; x.fillStyle = "#000"; x.fillRect(0, 0, W, Hh); x.fillStyle = "#fff"; const path = geoPath(geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, Hh / 2]).precision(0.1), x);
    x.beginPath(); for (const s of shapes.values()) path(s); x.fill();
    const mask = this.tex(W, Hh, gl.R8), a = this.tex(W, Hh, gl.R16F), b = this.tex(W, Hh, gl.R16F);
    gl.bindTexture(gl.TEXTURE_2D, mask.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const soften = (src: Tex, tmp: Tex, out: Tex, km: number, cut: number) => { let u = this.use("blur", blur); this.into(tmp); u.tex("src", src); u.f("dir", 1, 0); u.f("km", km); u.f("cut", 0); this.full(); u = this.use("blur", blur); this.into(out); u.tex("src", tmp); u.f("dir", 0, 1); u.f("cut", cut); this.full(); };
    const coast = this.tex(W, Hh, gl.R16F); soften(mask, a, coast, 19, 0); soften(mask, a, mask, 34, 0.5);
    let s = this.tex(W, Hh, gl.RG16UI, false), d = this.tex(W, Hh, gl.RG16UI, false);
    { const u = this.use("seed", seed); this.into(s); u.tex("src", mask); this.full(); }
    for (let k = 256; k >= 1; k >>= 1) { const u = this.use("flood", flood); this.into(d); u.tex("src", s); u.i("k", k); this.full(); [s, d] = [d, s]; }
    { const u = this.use("signed", signed); this.into(a); u.tex("src", s); u.tex("land", mask); this.full(); }
    const far = this.tex(W, Hh, gl.R16F); soften(a, b, far, 75, 0);
    this.sdf = this.tex(W, Hh, gl.RG16F); { const u = this.use("join", join); this.into(this.sdf); u.tex("coast", coast); u.tex("inland", far); this.full(); }
    this.ao = this.tex(2048, 1024, gl.R8); { const u = this.use("ao", ambient); this.into(this.ao); u.tex("sdf", this.sdf); this.full(); }
    const raw = this.tex(1024, 256, gl.RGBA16F); this.ring = this.tex(1024, 256, gl.RGBA16F);
    { const l = unit([-0.36, 0.4, -0.84]), u = this.use("air", air); this.into(raw); u.f("sun", ...l); this.full(); }
    { const u = this.use("ink", ink); this.into(this.ring); u.tex("src", raw); this.full(); }
    this.light = this.tex(2048, 1024, gl.RGBA16F); this.area = this.tex(4096, 2048, gl.RGBA16F, true, 9); this.spill = this.tex(1024, 512, gl.RGBA16F); this.way = this.tex(1024, 512, gl.RGBA16F);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const t of [mask, a, b, s, d, raw, coast, far]) gl.deleteTexture(t.t);
  }
  private bead(l: Light) { return 0.0042 + 0.0016 * l.stay; }
  /** Redo the light. Only needed when trips or the spread change. */
  relight() {
    const gl = this.gl, blue = lin(0x7fa8ff), pale = lin(0xb4ccff), each = (l: Light, r: number, draw: (k: number, x: number, y: number) => void) => {
      const top = Math.abs(l.lat * RAD) + r, half = top > 1.5 ? 0.5 : Math.min(0.5, (r * 1.1) / Math.cos(top) / (2 * Math.PI)); for (const k of [-1, 0, 1]) draw(k, half, r / Math.PI); };
    const start = (t: Tex) => { this.into(t); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); };
    start(this.area); gl.blendEquation(gl.MAX);
    for (const l of shown()) {
      const reach = Math.max(STAYS[l.stay].reach * S.spread, 60) / 6371, u = this.use("area", area, lampV);
      u.tex("sdf", this.sdf); u.f("pos", ...dirOf(l)); u.f("hot", ...(l.faint ? pale : lin(0xffd08c))); u.f("cool", ...(l.faint ? blue : lin(0xff9444))); u.f("reach", reach); u.f("power", l.faint ? 0.3 : 0.55 + 0.45 * STAYS[l.stay].glow);
      each(l, reach * 1.09, (k, x, y) => { u.f("box", x, y); u.f("at", l.lon / 360 + 0.5, l.lat / 180 + 0.5, k); this.full(); });
    }
    gl.blendEquation(gl.FUNC_ADD); start(this.light); gl.blendFunc(gl.ONE, gl.ONE);
    for (const l of shown()) {
      const size = this.bead(l) * 1.6, r = Math.min(size * 26, 0.6), u = this.use("lamp", lamp, lampV); u.tex("sdf", this.sdf); u.f("pos", ...dirOf(l).map((v) => v * (1 + 0.026 + size))); u.f("rgb", ...(l.faint ? pale : lin(0xffc98a))); u.f("size", size); u.f("power", l.faint ? 1.5 : 6);
      each(l, r, (k, x, y) => { u.f("box", x, y); u.f("at", l.lon / 360 + 0.5, l.lat / 180 + 0.5, k); this.full(); });
    }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.area.t); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [i, t] of [this.spill, this.way].entries()) { const u = this.use("gather", gather); this.into(t); u.tex("sdf", this.sdf); u.tex("area", this.area); u.i("way", i); this.full(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.redraw();
  }
  /** The bright picture and its smaller copies, remade when the size changes. */
  private stack(W: number, Hh: number) {
    if (this.hdr[0]?.w === W && this.hdr[0].h === Hh) return this.hdr;
    const gl = this.gl; for (const t of this.hdr) gl.deleteTexture(t.t); this.hdr = [];
    for (let i = 0, w = W, h = Hh; i < 8; i++, w = Math.max(2, w >> 1), h = Math.max(2, h >> 1)) { const t = this.tex(w, h, i ? gl.R11F_G11F_B10F : gl.RGBA16F); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); this.hdr.push(t); }
    return this.hdr;
  }
  private size() { return this.canvas.clientWidth / 2.57; }
  /** Keep drawing until the ball comes to rest. */
  wake() { if (this.moving) return; this.moving = true; this.clock = performance.now(); cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(this.tick); }
  private tick = (now: number) => { const dt = Math.max(0, now - this.clock) / 1000; this.clock = now; this.moving = this.ball.step(dt); this.paint(); if (this.moving) this.frame = requestAnimationFrame(this.tick); };
  redraw() { if (this.moving) return; cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.paint()); }
  private paint() {
    const gl = this.gl, c = this.canvas, now = performance.now(), dpr = window.devicePixelRatio || 1;
    if (now - this.last < 100) { this.times.push(now - this.last); if (this.times.length >= 20) { const m = this.times.sort((a, b) => a - b)[10]; this.times = []; if (m > 18 && this.scale > 0.55) this.scale -= 0.12; this.onFps(`${Math.round(1000 / m)} fps at ${Math.round(this.scale * 100)}%`); } }
    this.last = now;
    const k = dpr * (this.moving ? this.scale : 1), W = Math.round(c.clientWidth * k), Hh = Math.round(c.clientHeight * k); if (!W) return;
    if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; }
    gl.activeTexture(gl.TEXTURE0); const hdr = this.stack(W, Hh); this.into(hdr[0]);
    const [E, N, C] = this.ball.m, zoom = this.ball.zoom, rad = this.size() * zoom * k, mid = [W / 2, Hh * (1 - MID)];
    const u = this.use("main", main); u.tex("sdf", this.sdf); u.tex("light", this.light); u.tex("area", this.area); u.tex("spill", this.spill); u.tex("way", this.way); u.tex("ao", this.ao); u.tex("ring", this.ring); u.f("px", W, Hh); u.f("mid", ...mid); u.f("rad", rad); u.m("turn", [...E, ...N, ...C]); u.i("still", this.moving ? 0 : 1); this.full();
    // The lamps themselves: tiny and far brighter than anything they light.
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const l of shown()) {
      const d = dirOf(l), v = [dot(d, E), dot(d, N), dot(d, C)]; if (v[2] < 0.03) continue;
      const b = this.use("bead", beadF, beadV), dim = Math.min(1, Math.max(0, v[2] - 0.1) * 3) ** 2; b.f("dim", dim); b.f("px", W, Hh); b.f("at", mid[0] + v[0] * rad * 1.022, mid[1] + v[1] * rad * 1.022); b.f("r", (this.bead(l) / Math.sqrt(zoom)) * rad); b.f("rgb", ...lin(l.faint ? 0xc8d8ff : 0xffe2b4).map((x) => x * (l.faint ? 1.2 : 9))); this.full();
    }
    gl.disable(gl.BLEND);
    for (let i = 1; i < hdr.length; i++) { const q = this.use("down", down); this.into(hdr[i]); q.tex("src", hdr[i - 1]); this.full(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = hdr.length - 1; i > 1; i--) { const q = this.use("up", up); this.into(hdr[i - 1]); q.tex("src", hdr[i]); q.f("w", 0.85); this.full(); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh);
    const e = this.use("final", final); e.tex("src", hdr[0]); e.tex("glow", hdr[1]); e.f("amount", 0.05); this.full();
  }
}
