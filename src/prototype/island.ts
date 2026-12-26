// PROTOTYPE, throwaway. One country cut out of the globe as a floating island, drawn at whatever detail its size needs.
import { geoArea, geoContains, geoDistance, geoAzimuthalEqualArea, geoCentroid, geoPath } from "d3-geo";
import { GRAIN, H, TONE, V, grain, lin, outline } from "./globe";
import { S, STAYS, shapes, shown, type Light } from "./kit";
import { feature } from "topojson-client";
import { LAYERS } from "./uplands";

declare const __CLOSE__: any;
export const CLOSE = new Map<string, any>((feature(__CLOSE__, __CLOSE__.objects.countries) as any).features.filter((f: any) => f.geometry).map((f: any) => [f.id, f]));
const LAMPS = 48, N = 1024, WIDE = 1.32, TILT = 0.64;
const F = (H + TONE + GRAIN + `uniform float dot_; uniform sampler2D land,high,wide; uniform vec2 px,mid; uniform float unit,yaw,rise; uniform int still,count,been; uniform vec3 flood; uniform vec4 lamp[${LAMPS}]; uniform float glow[${LAMPS}]; out vec4 o;
const float TH=${TILT},TOP=.2,LOW=-.62,WIDE=${WIDE};
vec2 at(vec2 p){ return p/(2.*WIDE)+.5; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
float wave(vec2 p){ return (sin(p.x*1.7+p.y*2.3)+sin(p.y*1.9-p.x*2.7+1.3)+sin(p.y*2.1+p.x*2.9+4.1))/3.; }
float cutAt(vec2 p){ return texture(land,at(p)).r; }
// The land with its high ground, standing on one wider step of the shelf it was cut from.
float top(vec2 p){ float m=smoothstep(.42,.58,cutAt(p)), s=texture(high,at(p)).r*3.; return max(mix(LOW,-.06,smoothstep(.30,.33,texture(wide,at(p)).r)),mix(LOW,.05+.04*(floor(s)+smoothstep(.3,.7,fract(s))),m)); }
float under(vec2 p){ float b=texture(wide,at(p)).r; vec2 c=p*5.5; return -.13-.30*smoothstep(.3,.95,b)*(.55+.9*noise(c))-.05*noise(c*2.7); }
vec4 shade(vec2 f){ vec2 s=(f-mid)/unit; float sn=sin(TH),cs=cos(TH),cy=cos(yaw),sy=sin(yaw); mat2 Y=mat2(cy,sy,-sy,cy);
  vec3 up=vec3(0,cs,sn), n_=vec3(0,-sn,cs); if(abs(s.x)>WIDE*1.42) return vec4(0);
  float t0=(TOP-s.y*sn)/cs, t1=(LOW-s.y*sn)/cs, last=t0, t=t0; bool hit=false; vec3 w; const int M=72;
  for(int i=0;i<=M;i++){ t=mix(t0,t1,float(i)/float(M)); w=vec3(s.x,0,0)+up*s.y+n_*t; vec2 p=Y*w.xy; if(w.z<=top(p)&&w.z>=under(p)){ hit=true; break; } last=t; }
  if(!hit) return vec4(0);
  float a=last,b=t; for(int i=0;i<7;i++){ float m=(a+b)*.5; w=vec3(s.x,0,0)+up*s.y+n_*m; vec2 p=Y*w.xy; if(w.z<=top(p)&&w.z>=under(p)) b=m; else a=m; }
  w=vec3(s.x,0,0)+up*s.y+n_*b; vec2 p=Y*w.xy; float h=top(p), e=.006; vec2 g=vec2(top(p+vec2(e,0))-top(p-vec2(e,0)),top(p+vec2(0,e))-top(p-vec2(0,e)))/(2.*e);
  bool side=w.z<h-.004||dot(g,g)>4.; g=g*Y; vec3 n=side?normalize(vec3(-g,1e-4)):normalize(vec3(-g,1.));
  vec3 L=normalize(vec3(-.62,0,0)+up*.54+n_*.56); float cosw=dot(n,L), sun=1.;
  if(cosw>0.) for(int i=1;i<=30;i++){ vec3 q=w+n*(side?.02:.004)+L*(.012*float(i)); if(q.z>TOP) break; sun=min(sun,smoothstep(-.003,.004,q.z-top(Y*q.xy))); }
  float key=max(cosw,0.)*sun, isLand=smoothstep(.45,.55,cutAt(p))*(side&&w.z<-.06?0.:1.), lit=0., cool=0., warm=0., bead=0.;
  for(int i=0;i<count;i++){ vec4 l=lamp[i]; vec2 d2=p-l.xy; float d=length(d2), x=d/l.z/(1.+.07*wave(p*5.+l.xy*9.)+.03*wave(p*13.)), edge=1.5/unit/l.z+.004, in_=smoothstep(1.+edge,1.-edge,x); if(l.w>.5) cool=max(cool,in_); else { lit=max(lit,in_); warm=max(warm,(.75*sqrt(max(1.-x*x,0.))+.35*exp(-d*d/.006))*in_); }
    bead=max(bead,smoothstep(.022*glow[i]+1.5/unit,.022*glow[i]-1.5/unit,d)*(l.w>.5?.5:1.)); }
  lit*=isLand; cool*=isLand*(1.-lit); float own=max(float(been),smoothstep(.006,-.006,length(p-flood.xy)*(1.+.05*wave(p*6.))-flood.z))*isLand;
  float lev=(h-.05)/.04; vec3 clay=mix(mix(C(0xc3b6d3),C(0xdccfe2),smoothstep(.3,.9,lev)),C(0xfdf4f4),smoothstep(1.2,2.6,lev)), base=mix(C(0x7d72bd),clay,isLand);
  if(side){ float d=-w.z; base=d<.0?clay*.96:mix(base,mix(C(0x6f5fa8),C(0x4b3c86),smoothstep(.1,.42,d)),smoothstep(-.01,.03,d)); }
  vec3 lightc=mix(mix(C(0xb4aee2)*.92,C(0xc6dcff)*1.3,cool),mix(C(0xffb482)*1.45,C(0xffe3b4)*2.5,warm),lit); lightc=mix(lightc,C(0xf4dcc8)*.8,own*(1.-lit)*.8);
  vec3 dim=mix(C(0x5a4c9c)*.6,C(0x8d6a9e)*.62,max(lit,own*.6)); vec3 c=base*(lightc*key+dim*(side?.8:1.)); if(side) c+=base*C(0xe58a86)*.32*smoothstep(-.1,-.5,w.z); // the warm sky below lights the underside
  { float rim=1.-smoothstep(.55,.97,texture(wide,at(p)).r); c*=mix(vec3(1),vec3(.60,.47,.72),specks(vec3(p,w.z),unit/dot_,side?.1+.8*smoothstep(.02,.5,-w.z):.02+.36*rim+.25*(1.-sun))); }
  if(!side) c=mix(c,C(0xfff0cf)*2.2,bead*isLand); return vec4(tone(c),1.); }
void main(){ vec2 f=gl_FragCoord.xy; vec4 c=vec4(0); if(still==1) for(int i=0;i<4;i++) c+=shade(f+(i==0?vec2(-.375,-.125):i==1?vec2(.125,-.375):i==2?vec2(.375,.125):vec2(-.125,.375)))*.25; else c=shade(f); o=c*rise; }`)
  .replace(/C\((0x[0-9a-f]{6})\)/g, (_, h) => `vec3(${lin(+h).map((v) => v.toFixed(5))})`);

export class Island {
  private gl: WebGL2RenderingContext; private p: WebGLProgram; private tex: WebGLTexture[] = []; private frame = 0;
  private scale = 1; private spot: [number, number] = [0, 0]; private project: ((c: [number, number]) => [number, number]) | null = null;
  private back: ((c: [number, number]) => [number, number] | null) | null = null;
  /** The middle of the land on show. */
  mid: [number, number] = [0, 0];
  code = ""; yaw = 0; bob = 0; rise = 1; busy = false; size = 1;
  /** One light being chosen or lit, as a share of its own size, and how far a new country's colour has spread from it. */
  pulse = { id: "", reach: 1, bead: 1, flood: 0, fresh: false };
  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = (this.gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true })!), p = (this.p = gl.createProgram()!);
    for (const [k, src] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`island: ${gl.getShaderInfoLog(s)}`); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 0; i < 3; i++) { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v); this.tex.push(t); gl.uniform1i(gl.getUniformLocation(p, ["land", "high", "wide"][i]), i); }
    gl.activeTexture(gl.TEXTURE3); grain(gl); gl.uniform1i(gl.getUniformLocation(p, "grain"), 3);
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }
  /** Cut a country out. Far-flung scraps are left behind unless something there is lit. */
  show(code: string) {
    this.code = code; const lights = shown().filter((l) => l.country === code), f = CLOSE.get(code) ?? outline(code) ?? shapes.get(code), parts: any[] = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const one = (c: any) => ({ type: "Polygon", coordinates: c }) as any, sizes = parts.map((c) => { const a = geoArea(one(c)); return Math.min(a, 4 * Math.PI - a); }), max = Math.max(...sizes), big = parts[sizes.indexOf(max)], [lon, lat] = geoCentroid(one(big));
    const near = parts.filter((c, i) => sizes[i] > max * 0.01 && (c === big || geoDistance(c[0][0], [lon, lat]) < 1.05));
    const frame: any = { type: "GeometryCollection", geometries: [{ type: "MultiPolygon", coordinates: near }, { type: "MultiPoint", coordinates: lights.map((l) => [l.lon, l.lat]) }] }, mid = geoCentroid({ type: "MultiPolygon", coordinates: near } as any);
    this.mid = mid; const m = (N * (1 - 1 / WIDE)) / 2, p = geoAzimuthalEqualArea().rotate([-mid[0], -mid[1]]).clipAngle(100).precision(0.05).fitExtent([[m, m], [N - m, N - m]], frame), half = N / 2;
    this.project = (c) => { const [x, y] = p(c)!; return [((x - half) / half) * WIDE, (-(y - half) / half) * WIDE]; }; this.back = ([x, y]) => p.invert!([(x / WIDE) * half + half, half - (y / WIDE) * half]); this.scale = (p.scale() / half) * WIDE;
    const sheet = () => Object.assign(document.createElement("canvas"), { width: N, height: N }), raw = sheet(), r = raw.getContext("2d")!, path = geoPath(p, r);
    r.fillStyle = "#000"; r.fillRect(0, 0, N, N); r.fillStyle = "#fff"; r.beginPath(); for (const c of parts) { if (c === big) { path(one(c)); continue; } const [[x0, y0], [x1, y1]] = geoPath(p).bounds(one(c)); if (x0 > 30 && y0 > 30 && x1 < N - 30 && y1 < N - 30) path(one(c)); } r.fill();
    const tall = sheet(), t = tall.getContext("2d")!; t.fillStyle = "#000"; t.fillRect(0, 0, N, N);
    // High ground reads as ranges in a continent-sized country, but only as odd steps in a smaller one.
    if (max * 6371 ** 2 > 2.5e6) LAYERS.forEach((layer, i) => { t.fillStyle = `rgb(${(255 * (i + 1)) / 3},0,0)`; t.beginPath(); for (const ring of layer) { if (code !== "ATA" && ring.some((c) => Math.abs(c[1]) > 84)) continue; const at = ring.map((c) => p([c[0], Math.max(-90, c[1])])); if (ring.some((c) => { const d = Math.sin(c[1] * Math.PI / 180) * Math.sin(mid[1] * Math.PI / 180) + Math.cos(c[1] * Math.PI / 180) * Math.cos(mid[1] * Math.PI / 180) * Math.cos((c[0] - mid[0]) * Math.PI / 180); return d < 0.1; })) continue; at.forEach((q, k) => (k ? t.lineTo(q![0], q![1]) : t.moveTo(q![0], q![1]))); t.closePath(); } t.fill("nonzero"); });
    const soft = (src: HTMLCanvasElement, by: number) => { const c = sheet(), x = c.getContext("2d")!; x.fillStyle = "#000"; x.fillRect(0, 0, N, N); x.filter = `blur(${by}px)`; x.drawImage(src, 0, 0); return c; }, gl = this.gl; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    [soft(raw, 1.6), soft(tall, 1.6), soft(raw, 26)].forEach((c, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); });
    this.redraw();
  }
  /** Where a town is on the screen, for its label. */
  place(l: Light): [number, number] {
    const [x, y] = this.project!([l.lon, l.lat]), c = Math.cos(this.yaw), s = Math.sin(this.yaw), w = this.canvas.clientWidth, h = this.canvas.clientHeight, u = this.unit(), X = x * c + y * s, Y = -x * s + y * c;
    return [w / 2 + X * u, h * 0.5 - this.bob * u - (Y * Math.cos(TILT) + 0.09 * Math.sin(TILT)) * u];
  }
  /** The spot under a point on the canvas, if it is on the land. */
  at(px: number, py: number): [number, number] | null {
    const u = this.unit(), X = (px - this.canvas.clientWidth / 2) / u, Y = ((this.canvas.clientHeight * 0.5 - py) / u - this.bob - 0.09 * Math.sin(TILT)) / Math.cos(TILT), c = Math.cos(this.yaw), s = Math.sin(this.yaw), g = this.back?.([X * c - Y * s, X * s + Y * c]);
    return g && geoContains(CLOSE.get(this.code) ?? shapes.get(this.code), g) ? g : null;
  }
  /** How many pixels a radian of the Earth covers. */
  get span() { return this.scale * this.unit(); }
  private unit() { return this.size * Math.min(this.canvas.clientWidth * 0.43, this.canvas.clientHeight * 0.5); }
  redraw() { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.paint()); }
  paint() {
    if (!this.code) return; const gl = this.gl, c = this.canvas, d = window.devicePixelRatio || 1, W = Math.round(c.clientWidth * d), Hh = Math.round(c.clientHeight * d); if (!W) return; if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; }
    const u = (n: string) => gl.getUniformLocation(this.p, n), lights = shown().filter((l) => l.country === this.code && l.stay >= 0).slice(0, LAMPS), q = this.pulse, own = lights.find((l) => l.id === q.id), unit = this.unit() * d; gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u("px"), W, Hh); gl.uniform2f(u("mid"), W / 2, Hh * 0.5 + this.bob * unit); gl.uniform1f(u("unit"), unit); gl.uniform1f(u("dot_"), 0.9 * d); gl.uniform1f(u("yaw"), this.yaw); gl.uniform1f(u("rise"), this.rise); gl.uniform1i(u("still"), this.busy ? 0 : 1);
    gl.uniform1i(u("been"), lights.some((l) => !l.faint && l.stay > 0 && !(q.fresh && l === own)) ? 1 : 0); gl.uniform1i(u("count"), lights.length); gl.uniform3f(u("flood"), ...(own ? this.project!([own.lon, own.lat]) : [0, 0] as [number, number]), q.flood || -1); gl.uniform1fv(u("glow"), lights.length ? lights.map((l) => (l === own ? q.bead : 1)) : [1]);
    if (lights.length) gl.uniform4fv(u("lamp"), lights.flatMap((l) => [...this.project!([l.lon, l.lat]), (Math.max(STAYS[l.stay].reach * S.spread, 60) / 6371) * this.scale * (l === own ? q.reach : 1), l.faint ? 1 : 0]));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
