import type { Painter } from "./painter";
import { SHADERS, WIDE } from "./shaders";

type Point = [number, number];
/** Heights of the shelf a country stands on, its land, and each step of uplands. */
const SHELF = -0.06, LAND = 0.05, STEP = 0.04;
/** Where the blurred outline of the land is this strong, there is shelf under it. */
const EDGE = 0.315;
/** The shelf's outline and the underside are worked out on a grid this fine. */
const GRID = 256, UNDER = 128, SHADE = 2048;

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};
const smooth = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** A cap is filled by counting how many times rings go round a spot. */
type Cap = { z: number; from: number; count: number; high: boolean };

/** One country as a solid: flat tops, walls below their edges, and a rough underside. Made once, then only turned. */
export class Slab {
  private caps: Cap[] = [];
  private walls = 0;
  private unders = 0;
  private flat: WebGLBuffer; private solid: WebGLBuffer; private below: WebGLBuffer;
  private shade: WebGLTexture; private to: WebGLFramebuffer;
  private turned = NaN;

  constructor(private p: Painter) {
    const { gl } = p;
    [this.flat, this.solid, this.below] = [p.buffer(), p.buffer(), p.buffer()];
    this.shade = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shade);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH24_STENCIL8, SHADE, SHADE);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.to = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.to);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, this.shade, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
  }

  /** `land` and `high` are rings on the flat, where 1 is the edge of the land, and `wide` the land's blurred picture. */
  make(land: Point[][], high: Point[][][], wide: HTMLCanvasElement) {
    const { gl } = this.p, flat: number[] = [], solid: number[] = [], below: number[] = [];
    const c = Object.assign(document.createElement("canvas"), { width: GRID, height: GRID }), x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(wide, 0, 0, GRID, GRID);
    const px = x.getImageData(0, 0, GRID, GRID).data, grid = (i: number, j: number) => (i < 0 || j < 0 || i >= GRID || j >= GRID ? 0 : px[(j * GRID + i) * 4] / 255);
    const blur = (px_: number, py: number) => {
      const u = ((px_ / WIDE + 1) / 2) * GRID - 0.5, v = ((1 - py / WIDE) / 2) * GRID - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      return (grid(i, j) * (1 - a) + grid(i + 1, j) * a) * (1 - b) + (grid(i, j + 1) * (1 - a) + grid(i + 1, j + 1) * a) * b;
    };
    const under = (a: number, b: number) => -0.13 - 0.3 * smooth(0.3, 0.95, blur(a, b)) * (0.55 + 0.9 * noise(a * 5.5, b * 5.5)) - 0.05 * noise(a * 14.85, b * 14.85);
    const inside = (ring: Point[], [a, b]: Point) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > b !== ring[j][1] > b && a < ((ring[j][0] - ring[i][0]) * (b - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) on = !on; return on; };
    const step = (at: Point) => high.reduce((top, rings, i) => (rings.some((r) => inside(r, at)) ? i + 1 : top), 0);
    this.caps = [];
    const cap = (rings: Point[][], z: number, high: boolean) => {
      const from = flat.length / 2;
      for (const r of rings) {
        const fill = (i: number, j: number): void => {
          if (j - i < 2) return;
          const m = (i + j) >> 1;
          flat.push(...r[i], ...r[m], ...r[j]);
          fill(i, m);
          fill(m, j);
        };
        fill(0, r.length - 1);
      }
      this.caps.push({ z, from, count: flat.length / 2 - from, high });
    };
    const wall = (a: Point, b: Point, na: Point, nb: Point, top: [number, number], foot: [number, number]) => {
      const A = [...a, top[0], ...na], B = [...b, top[1], ...nb], C = [...a, foot[0], ...na], D = [...b, foot[1], ...nb];
      solid.push(...A, ...C, ...B, ...B, ...C, ...D);
    };
    const area = (r: Point[]) => r.reduce((sum, [a, b], i) => sum + (i ? r[i - 1][0] * b - a * r[i - 1][1] : 0), 0);
    const foot = (at: Point) => (blur(...at) > EDGE ? SHELF : under(...at));

    // Walls are cut short enough to follow the ground at their feet, and the uplands at their tops.
    const cuts = (a: Point, b: Point) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02)); return Array.from({ length: n + 1 }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); };
    const round = (r: Point[], turn: number, top: (at: Point) => number, low: (at: Point) => number) => {
      for (let i = 1; i < r.length; i++) {
        const [a, b] = [r[i - 1], r[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 1e-7) continue;
        const n: Point = [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn], all = cuts(a, b);
        for (let k = 1; k < all.length; k++) {
          const [p, q] = [all[k - 1], all[k]], z = top([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
          wall(p, q, n, n, [z, z], [low(p), low(q)]);
        }
      }
    };
    high.forEach((rings, i) => {
      if (!rings.length) return;
      cap(rings, LAND + STEP * (i + 1), true);
      for (const r of rings) round(r, area(r) < 0 ? 1 : -1, () => LAND + STEP * (i + 1), () => LAND + STEP * i + 0.0015);
    });
    this.caps.reverse();
    cap(land, LAND, false);
    for (const r of land) round(r, 1, (at) => LAND + STEP * step(at), foot);

    // The edge of the shelf, followed from square to square of the grid.
    const next = new Map<string, { at: Point; to: string }>(), where = (i: number, j: number): Point => [(((i + 0.5) / GRID) * 2 - 1) * WIDE, (1 - ((j + 0.5) / GRID) * 2) * WIDE];
    for (let j = -1; j < GRID; j++) for (let i = -1; i < GRID; i++) {
      const v = [grid(i, j), grid(i + 1, j), grid(i + 1, j + 1), grid(i, j + 1)], spots = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as Point[], on = v.map((q) => q > EDGE);
      if (on.every((q) => q === on[0])) continue;
      const enter: number[] = [], leave: number[] = [];
      for (let e = 0; e < 4; e++) if (on[e] !== on[(e + 1) % 4]) (on[e] ? leave : enter).push(e);
      const name = (e: number) => [`${i},${j},h`, `${i + 1},${j},v`, `${i},${j + 1},h`, `${i},${j},v`][e], at = (e: number): Point => { const f = (e + 1) % 4, t = (EDGE - v[e]) / (v[f] - v[e]), [a, b] = [where(...spots[e]), where(...spots[f])]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
      enter.forEach((e, k) => next.set(name(e), { at: at(e), to: name(leave[k]) }));
    }
    const shelf: Point[][] = [];
    while (next.size) {
      const ring: Point[] = [];
      for (let [key, q] = [...next.entries()].slice(0, 1)[0] as [string, { at: Point; to: string }] | [string, undefined]; q; key = q.to, q = next.get(key)) { ring.push(q.at); next.delete(key); }
      if (ring.length > 2) shelf.push([...ring, ring[0]]);
    }
    cap(shelf, SHELF, false);
    for (const r of shelf) {
      const n = r.length - 1, turn = 1, side = r.slice(0, n).map((_, i): Point => { const a = r[(i + n - 2) % n], b = r[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn]; });
      for (let i = 0; i < n; i++) wall(r[i], r[i + 1], side[i], side[(i + 1) % n], [SHELF, SHELF], [under(...r[i]), under(...r[i + 1])]);
    }

    const z = new Float32Array((UNDER + 1) ** 2), b = new Float32Array((UNDER + 1) ** 2), spot = (i: number): number => ((i / UNDER) * 2 - 1) * WIDE;
    for (let j = 0; j <= UNDER; j++) for (let i = 0; i <= UNDER; i++) { b[j * (UNDER + 1) + i] = blur(spot(i), spot(j)); z[j * (UNDER + 1) + i] = under(spot(i), spot(j)); }
    for (let j = 0; j < UNDER; j++) for (let i = 0; i < UNDER; i++) {
      const q = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];
      if (q.every(([a, c]) => b[c * (UNDER + 1) + a] < EDGE * 0.6)) continue;
      for (const k of [0, 1, 2, 2, 1, 3]) below.push(spot(q[k][0]), spot(q[k][1]), z[q[k][1] * (UNDER + 1) + q[k][0]], 0, 0);
    }
    for (const [to, list] of [[this.flat, flat], [this.solid, solid], [this.below, below]] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, to);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    }
    this.walls = solid.length / 5;
    this.unders = below.length / 5;
    this.turned = NaN;
  }

  private from(buffer: WebGLBuffer, sizes: number[]) {
    const { gl } = this.p, stride = sizes.reduce((a, b) => a + b) * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let at = 0;
    for (let i = 0; i < 3; i++) if (sizes[i]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, sizes[i], gl.FLOAT, false, stride, at);
      at += sizes[i] * 4;
    } else gl.disableVertexAttribArray(i);
  }
  /** Draws everything, by a program that is either for looking or for finding shadows. */
  private solids(tell: (u: ReturnType<Painter["use"]>) => void, lit: boolean) {
    const { p } = this, { gl } = p, array = this.array ??= gl.createVertexArray()!;
    gl.bindVertexArray(array);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.STENCIL_TEST);
    const u = p.use(lit ? SHADERS.slab : SHADERS.slabShade);
    tell(u);
    this.from(this.solid, [2, 1, 2]);
    gl.stencilFunc(gl.ALWAYS, 0, 0xff);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    u.i("part", 1);
    gl.drawArrays(gl.TRIANGLES, 0, this.walls);
    const wind = SHADERS.slabWind;
    tell(p.use(wind));
    for (const { z, from, count, high } of this.caps) {
      const w = p.use(wind);
      w.f("z", z);
      gl.colorMask(false, false, false, false);
      gl.depthMask(false);
      gl.disable(gl.DEPTH_TEST);
      gl.stencilFunc(gl.ALWAYS, 0, 0xff);
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP);
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
      this.from(this.flat, [2, 0, 0]);
      gl.drawArrays(gl.TRIANGLES, from, count);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      const c = p.use(lit ? SHADERS.slab : SHADERS.slabShade);
      c.i("part", 0);
      c.i("high", high ? 1 : 0);
      gl.stencilFunc(gl.NOTEQUAL, 0, 0xff);
      gl.stencilOp(gl.KEEP, gl.ZERO, gl.ZERO);
      this.from(this.quad ??= p.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1].map((q) => q * WIDE))), [2, 0, 0]);
      gl.vertexAttrib1f(1, z);
      gl.vertexAttrib2f(2, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // What was left out past the coast is still marked.
      if (high) gl.clear(gl.STENCIL_BUFFER_BIT);
    }
    if (lit) {
      const c = p.use(SHADERS.slab);
      c.i("part", 2);
      gl.disable(gl.STENCIL_TEST);
      this.from(this.below, [2, 1, 2]);
      gl.drawArrays(gl.TRIANGLES, 0, this.unders);
    }
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  }
  private array?: WebGLVertexArrayObject;
  private quad?: WebGLBuffer;

  draw(w: number, h: number, yaw: number, tell: (u: ReturnType<Painter["use"]>) => void) {
    const { p } = this, { gl } = p;
    if (yaw !== this.turned) {
      this.turned = yaw;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.to);
      gl.viewport(0, 0, SHADE, SHADE);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      this.solids((u) => { tell(u); u.i("sunward", 1); }, false);
    }
    p.onto(w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    this.solids((u) => {
      tell(u);
      u.i("sunward", 0);
      u.tex("shade_", { t: this.shade, w: SHADE, h: SHADE });
    }, true);
  }
}
