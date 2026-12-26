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
const main = H + TERRAIN + RING + TONE + `uniform sampler2D light,ao,ring; uniform vec2 px,mid; uniform float rad; uniform mat3 turn; uniform int still; out vec4 o;
vec3 C(int h){ vec3 c=vec3(h>>16&255,h>>8&255,h&255)/255.; return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 shade(vec2 f){ float t=pow(f.y/px.y,.78)*2.; vec3 col=t<1.?mix(C(0xf7b9a4),C(0xa9648f),t):mix(C(0xa9648f),C(0x2b2262),t-1.);
  { float g=px.x/26.; vec2 k=floor(f/g); float r=hash(k); vec2 s=(k+.2+.6*vec2(hash(k+3.),hash(k+7.)))*g; if(r>.86) col+=vec3(.82,.87,1.)*exp(-dot(f-s,f-s)/(px.x*px.x*2.2e-6))*(.04+.4*pow(hash(k+11.),4.))*clamp((f.y/px.y-.5)*2.4,0.,1.); }
  vec2 p=(f-mid)/rad; float q=length(p); const float O=1.+3.*STEP;
  if(q<O){ float zt=sqrt(O*O-q*q), zb=q<1.?sqrt(1.-q*q):0.; float z=zt,last=zt; bool hit=false; vec3 w; const int N=22;
    for(int i=1;i<=N;i++){ z=mix(zt,zb,float(i)/float(N)); vec3 v=vec3(p,z); float R=length(v); w=turn*(v/R); if(R-1.<=level(toUv(w))*STEP+1e-5){ hit=true; break; } last=z; }
    if(hit||q<1.){ float a=last,b=z; for(int i=0;i<5;i++){ float m=(a+b)*.5; vec3 v=vec3(p,m); float R=length(v); if(R-1.<=fine(toUv(turn*(v/R)))*STEP) b=m; else a=m; }
      vec3 v=vec3(p,b); w=turn*normalize(v); vec2 u=toUv(w); float l=fine(u); vec3 n=l>.004?normalAt(w,max(.0011,.7/rad)):w; vec3 vn=n*turn;
      float g=clamp((l-1.)*.5,0.,1.)*2.; vec3 land=g<1.?mix(C(0xc9c0d8),C(0xd8cede),g):mix(C(0xd8cede),C(0xe8dde2),g-1.); float is=smoothstep(.01,.06,l); vec3 base=mix(C(0xa088c0),land,is);
      vec3 E=C(0x8086d8)*.52*textureLod(ao,u,0.).r; E+=C(0xffab94)*1.8/PI*max(dot(vn,normalize(vec3(-.42,.44,-.79))),0.)*3.; E+=C(0x8ea6ff)*.55/PI*max(dot(vn,normalize(vec3(-.8,.7,.55))),0.);
      vec3 near=smoothTex(light,u).rgb, wide=textureLod(light,u,5.).rgb, haze=textureLod(light,u,6.).rgb;
      base=mix(mix(base,C(0xb99a86),(1.-is)*.62*smoothstep(0.,1.6,near.r)),base,is); col=base*(E+near+wide*.35)+haze*.035; } }
  if(q<R1&&q>R0){ vec4 a=texture(ring,vec2(atan(p.y,p.x)/(2.*PI)+1.,(q-R0)/(R1-R0))); a.a*=smoothstep(R0,R0+.12,q); col=mix(col,a.rgb,a.a); }
  return tone(col); }
void main(){ vec2 f=gl_FragCoord.xy; vec3 c=still==1?(shade(f+vec2(-.375,-.125))+shade(f+vec2(.125,-.375))+shade(f+vec2(.375,.125))+shade(f+vec2(-.125,.375)))/4.:shade(f); o=vec4(c+(hash(f)-.5)/200.,1); }`;
const houseV = `#version 300 es
in vec3 a; in vec3 n; in float m; uniform mat3 rot; uniform vec3 at; uniform float s,rad; uniform vec2 px,mid; out vec3 N; flat out int M; void main(){ vec3 p=at+rot*a*s; N=rot*n; M=int(m+.5); gl_Position=vec4((mid+p.xy*rad)/px*2.-1.,-p.z*.4,1); }`;
const houseF = `#version 300 es
precision highp float; in vec3 N; flat in int M; uniform vec3 glow; uniform float lit,seen; out vec4 o; ${TONE}
void main(){ vec3 b=M==0?vec3(1.,.9,.79):M==1?vec3(.8,.27,.27):mix(vec3(.1,.11,.3),vec3(1.,.63,.25)*3.,lit); vec3 n=normalize(N); vec3 c=M==2?b:b*(vec3(.21,.24,.68)*.5+glow*(.7+1.1*max(dot(n,normalize(vec3(-.2,-.5,.8))),0.))); o=vec4(tone(c)*seen,seen); }`;
const haloV = `#version 300 es
in vec2 a; uniform vec2 px,at; uniform float r; out vec2 u; void main(){ u=a; gl_Position=vec4((at+a*r)/px*2.-1.,0,1); }`;
const haloF = `#version 300 es
precision highp float; in vec2 u; uniform vec3 rgb; out vec4 o; void main(){ float d=dot(u,u); o=vec4(rgb*max(exp(-d*5.)-.0067,0.),0); }`;

// Buildings: decoration only. One invented set of six.
const houses = STAYS.map((_, st) => {
  const out: number[] = [];
  const tri = (a: number[], b: number[], c: number[], m: number) => { const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) out.push(...p, n[0] / l, n[1] / l, n[2] / l, m); };
  const quad = (a: number[], b: number[], c: number[], d: number[], m: number) => { tri(a, b, c, m); tri(a, c, d, m); };
  const taper = (x: number, y: number, z: number, w: number, d: number, h: number, m: number, k = 1) => { const P = (i: number, j: number, t: number) => [x + (i * w * (t ? k : 1)) / 2, y + (j * d * (t ? k : 1)) / 2, z + t * h]; const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [a, b] = [c[i], c[(i + 1) % 4]]; quad(P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], 1), P(a[0], a[1], 1), m); } quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), m); };
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, m: number) => taper(x, y, z - h / 2, w, d, h, m);
  const cone = (x: number, y: number, z: number, w: number, h: number, m: number) => taper(x, y, z, w, w, h, m, 0.001);
  const ball = (x: number, y: number, z: number, r: number, m: number) => { const P = (i: number, j: number) => { const a = (i / 12) * Math.PI * 2, b = (j / 8 - 0.5) * Math.PI; return [x + r * Math.cos(b) * Math.cos(a), y + r * Math.cos(b) * Math.sin(a), z + r * Math.sin(b)]; }; for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), m); };
  const tower = (x: number, y: number, w: number, h: number, dome: boolean, win: number) => { box(x, y, h / 2, w, w, h, 0); box(x, y, h, w * 1.18, w * 1.18, 0.06, 0); if (dome) ball(x, y, h + 0.03, w / 2, 1); else cone(x, y, h + 0.03, w * 1.15, w * 1.1, 1); for (let i = 0; i < win; i++) { const z = h * (0.72 - 0.36 * i); box(x, y - w / 2, z, w * 0.26, 0.03, w * 0.42, 2); box(x + w / 2, y, z, 0.03, w * 0.26, w * 0.42, 2); } };
  if (st === 0) { box(0, 0, 0.22, 0.07, 0.07, 0.44, 0); ball(0, 0, 0.52, 0.12, 2); }
  if (st === 1) { box(-0.2, 0, 0.26, 0.13, 0.2, 0.52, 0); box(0.2, 0, 0.26, 0.13, 0.2, 0.52, 0); box(0, 0, 0.56, 0.62, 0.26, 0.1, 1); ball(0, 0, 0.34, 0.07, 2); }
  if (st === 2) { cone(0, 0, 0, 0.62, 0.64, 1); cone(0, -0.2, 0, 0.24, 0.34, 2); }
  if (st === 3) { tower(0, 0, 0.55, 0.55, false, 1); box(-0.4, 0, 0.14, 0.3, 0.4, 0.28, 0); }
  if (st >= 4) { tower(0.1, 0.1, 0.42, st === 4 ? 1.25 : 1.6, st === 5, 3); tower(-0.32, 0.02, 0.36, 0.62, st === 4, 1); }
  return new Float32Array(out);
});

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
  private quad: WebGLBuffer; private meshes: { b: WebGLBuffer; n: number }[]; private fb: WebGLFramebuffer;
  private sdf!: Tex; private ao!: Tex; private light!: Tex; private ring!: Tex; private levels = new Map<string, number>();
  /** Drawing scale, lowered while moving if the phone can't keep up. */
  private scale = 1; private times: number[] = []; private last = 0; onFps: (t: string) => void = () => {};
  startMs = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This phone's browser has no WebGL 2.");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This phone can't draw to high-range textures.");
    this.gl = gl; this.fb = gl.createFramebuffer()!;
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.meshes = houses.map((h) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, h, gl.STATIC_DRAW); return { b, n: h.length / 7 }; });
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
    this.light = this.tex(4096, 2048, gl.RGBA16F, true, 9);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const t of [mask, a, b, s, d, raw, coast, far]) gl.deleteTexture(t.t);
  }
  private lampsOf(l: Light) {
    const reach = Math.max(STAYS[l.stay].reach * S.spread * 0.36, 70) / 6371, g = STAYS[l.stay].glow * 2.1, blue = lin(0x8fb4ff);
    return [{ size: reach, power: g * 4, rgb: l.faint ? blue : lin(0xffb36b) }, { size: Math.max(reach * 0.45, 0.012), power: g * 2.2, rgb: l.faint ? blue : lin(0xffcf8c) }];
  }
  /** Redo the lamps. Only needed when trips or the spread change. */
  relight() {
    const gl = this.gl; this.into(this.light); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.levels.clear();
    for (const l of shown()) {
      const d = dirOf(l);
      for (const q of this.lampsOf(l)) {
        const u = this.use("lamp", lamp, lampV), r = Math.min(q.size * 12 + 0.03, 1.1), p = d.map((v) => v * (1 + 0.02 + q.size)); u.tex("sdf", this.sdf); u.f("pos", ...p); u.f("rgb", ...q.rgb); u.f("size", q.size); u.f("power", q.power);
        const top = Math.abs(l.lat * RAD) + r, half = top > 1.5 ? 0.5 : Math.min(0.5, r / Math.cos(top) / (2 * Math.PI)); u.f("box", half, r / Math.PI);
        for (const k of [-1, 0, 1]) { u.f("at", l.lon / 360 + 0.5, l.lat / 180 + 0.5, k); this.full(); }
      }
    }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, this.light.t); gl.generateMipmap(gl.TEXTURE_2D); this.redraw();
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
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.disable(gl.DEPTH_TEST);
    const [E, N, C] = this.ball.m, zoom = this.ball.zoom, rad = this.size() * zoom * k, mid = [W / 2, Hh * (1 - MID)];
    const u = this.use("main", main); u.tex("sdf", this.sdf); u.tex("light", this.light); u.tex("ao", this.ao); u.tex("ring", this.ring); u.f("px", W, Hh); u.f("mid", ...mid); u.f("rad", rad); u.m("turn", [...E, ...N, ...C]); u.i("still", this.moving ? 0 : 1); this.full();
    // Lamps' bloom and the little buildings
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const seen: { l: Light; v: number[] }[] = [];
    for (const l of shown()) {
      const d = dirOf(l), v = [dot(d, E), dot(d, N), dot(d, C)]; if (v[2] < 0.02) continue; seen.push({ l, v });
      const g = STAYS[l.stay].glow * Math.min(1, v[2] * 4), rgb = lin(l.faint ? 0x8fb4ff : 0xffc07a), h = this.use("halo", haloF, haloV), r = (0.055 / Math.sqrt(zoom)) * rad;
      h.f("px", W, Hh); h.f("at", mid[0] + v[0] * rad * 1.02, mid[1] + v[1] * rad * 1.02 + 0.012 * rad); h.f("r", r); h.f("rgb", ...rgb.map((x) => x * g * 0.1)); this.full();
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    const s = 0.046 / Math.sqrt(zoom);
    for (const { l, v } of seen) {
      const up = unit([v[0], v[1] + 1.5, v[2]]), rt0 = unit([1, 0, 0.35]), fw = unit(cross(up, rt0)), rt = cross(fw, up), m = this.meshes[l.stay], h = this.use("house", houseF, houseV);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.b); [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([i, n, o]) => gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o));
      h.m("rot", [...rt, ...fw, ...up]); h.f("at", ...v.map((x) => x * 1.02)); h.f("s", s); h.f("rad", rad); h.f("px", W, Hh); h.f("mid", ...mid); h.f("glow", ...lin(l.faint ? 0x7f9ff0 : 0xffc090).map((x) => x * (l.faint ? 0.5 : 0.95))); h.f("lit", l.faint ? 0 : 1); h.f("seen", Math.min(1, (v[2] - 0.02) * 9)); gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }
}
