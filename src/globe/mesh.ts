import { cutouts, far, near, owner, shelves, type Ring } from "../outlines";
import { LAYERS } from "../uplands";
import type { Lighting } from "./lighting";
import type { Painter, Tex } from "./painter";
import type { Relief } from "./relief";
import { MESH } from "./mesh-shaders";
import type { Terrain } from "./terrain";
import { EARTH, angle, clamp, spot, toward, unit, type V3 } from "./vector";

/** What a country goes by when it has no number, and how a run of points says not to join up here. */
const NOBODY = 255, KILL = 65536, GROWS = 131072, HILL = 262144, SHRINKS = 2097152, SMALL = 4194304;
/** How long a triangle's sides may be, so that none reaches round the far side of the globe. */
const LONGEST = Math.cos(0.2);
const SHELF = 0.42 / 3, SHORE = 1.42, UP = [0.3, 0.22, 0.2];

/** Heights are kept as shares of these: with countries raised, and without. */
const TOP = 6, OWN = 3.2;
/** Bits of the stencil: how many times a spot has been wound round, whether it is land, and whether it is in the country being raised. */
const COUNT = 0x3f, LAND = 0x40, THIS = 0x80;

type Run = { from: number; count: number };
/** Triangles that add up to the inside of some rings, and strips along their edges. */
class Shape {
  points: number[] = [];
  corners: number[] = [];
  steps: number[] = [];
  private p!: Painter;
  fillArray!: WebGLVertexArrayObject; edgeArray!: WebGLVertexArrayObject;
  corner = 0; step = 0;

  private add(v: V3, was: V3, id: number) { return this.points.push(...v, ...was, id) / 7 - 1; }
  /** Fills a ring: big triangles across the middle, then smaller ones towards the edge, so that little is drawn twice. */
  /** `more` is how much higher than the rest of the shape each point is. */
  fill(ways: V3[], were: V3[], more: (i: number) => number = () => 0): Run {
    const from = this.corners.length, first = this.points.length / 7, n = ways.length, halves = new Map<string, number>();
    ways.forEach((v, i) => this.add(v, were[i], more(i)));
    const at = (i: number) => this.points.slice(i * 7, i * 7 + 3), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const half = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`, known = halves.get(key);
      if (known !== undefined) return known;
      const mid = (o: number) => unit([0, 1, 2].map((k) => this.points[a * 7 + o + k] + this.points[b * 7 + o + k] + 1e-9) as V3), m = this.add(mid(0), mid(3), (this.points[a * 7 + 6] + this.points[b * 7 + 6]) / 2);
      halves.set(key, m);
      return m;
    };
    const split = (a: number, b: number, c: number, deep: number): void => {
      const A = at(a), B = at(b), C = at(c), ab = dot(A, B), bc = dot(B, C), ca = dot(C, A), least = Math.min(ab, bc, ca);
      if (least > LONGEST || deep > 14) return void this.corners.push(a, b, c);
      if (least === ab) { const m = half(a, b); split(a, m, c, deep + 1); split(m, b, c, deep + 1); }
      else if (least === bc) { const m = half(b, c); split(a, b, m, deep + 1); split(a, m, c, deep + 1); }
      else { const m = half(c, a); split(a, b, m, deep + 1); split(m, b, c, deep + 1); }
    };
    const across = (i: number, j: number): void => {
      if (j - i < 2) return;
      const m = (i + j) >> 1;
      split(first + i, first + m, first + (j % n), 0);
      across(i, m);
      across(m, j);
    };
    const a = Math.floor(n / 3), b = Math.floor((2 * n) / 3);
    split(first, first + a, first + b, 0);
    across(0, a);
    across(a, b);
    across(b, n);
    return { from, count: this.corners.length - from };
  }
  /** A line, as points that each strip reads four of. `kill` says which stretches not to draw. */
  edge(ways: V3[], were: V3[], id: (i: number) => number, closed: boolean, kill: (i: number) => boolean): Run {
    const n = ways.length, from = this.steps.length / 7, put = (i: number, dead: boolean) => this.steps.push(...ways[i], ...were[i], id(i) + (dead ? KILL : 0));
    put(closed ? n - 2 : 0, true);
    for (let i = 0; i < n; i++) put(i, i === n - 1 || kill(i));
    put(closed ? 1 : n - 1, true);
    return { from, count: n - 1 };
  }
  private flat!: Float32Array;
  private all!: Uint32Array;
  parts!: { corners: Part[]; steps: Part[] };
  private lists!: { corners: WebGLBuffer; steps: WebGLBuffer };
  private nearArray!: WebGLVertexArrayObject;
  /** What was in view when it last looked. */
  private seen?: { middle: V3; near: number; reach: number };
  ready(p: Painter) {
    this.p = p;
    const { gl } = p, points = new Float32Array(this.points);
    this.flat = new Float32Array(this.steps);
    this.all = new Uint32Array(this.corners);
    this.parts = { corners: parts(this.all.length, TRIANGLES * 3, (i) => [points, this.all[i] * 7]), steps: parts(Math.max(0, this.flat.length / 7 - 3), STRIPS, (i) => [this.flat, (i + 1) * 7], 1) };
    const spots = gl.createBuffer()!, fills = (list?: Uint32Array) => {
      const array = gl.createVertexArray()!, corners = gl.createBuffer()!;
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, spots);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
      if (list) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
      [3, 3, 1].forEach((size, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, i * 12);
      });
      return { array, corners };
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, spots);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    this.fillArray = fills(this.all).array;
    const near = fills(), steps = gl.createBuffer()!;
    this.nearArray = near.array;
    this.lists = { corners: near.corners, steps };
    gl.bindVertexArray((this.edgeArray = gl.createVertexArray()!));
    gl.bindBuffer(gl.ARRAY_BUFFER, steps);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      gl.enableVertexAttribArray(i * 2 + k);
      gl.vertexAttribPointer(i * 2 + k, 3, gl.FLOAT, false, 28, i * 28 + k * 12);
      gl.vertexAttribDivisor(i * 2 + k, 1);
    }
    gl.enableVertexAttribArray(8);
    gl.vertexAttribPointer(8, 1, gl.FLOAT, false, 28, 28 + 24);
    gl.vertexAttribDivisor(8, 1);
    gl.bindVertexArray(null);
    this.points = this.corners = this.steps = [];
  }
  /** How much of what was picked out to spare is used up, seen from here: past 1 it no longer covers the view. */
  used(middle: V3, reach: number) {
    const { seen } = this;
    if (!seen) return Infinity;
    // Far more than is needed is wasteful, but can wait.
    return Math.max((angle(middle, seen.middle) + reach - seen.near) / (seen.reach - seen.near), seen.reach > reach * 2 + 0.2 ? 0.9 : 0);
  }
  /** Picks out what can be seen from here, with some to spare so that it needn't be done every frame. */
  aim(middle: V3, reach: number) {
    const { gl } = this.p, wide = reach * 1.25 + 0.05, near = (all: Part[]) => {
      const out: Run[] = [];
      for (const q of all) if (angle(q.middle, middle) < q.far + wide) {
        const last = out.at(-1);
        if (last && last.from + last.count === q.from) last.count += q.count;
        else out.push({ from: q.from, count: q.count });
      }
      return out;
    };
    this.seen = { middle: [...middle], near: reach, reach: wide };
    const corners = near(this.parts.corners), steps = near(this.parts.steps);
    const list = new Uint32Array(corners.reduce((n, q) => n + q.count, 0)), points = new Float32Array(steps.reduce((n, q) => n + q.count + 3, 0) * 7);
    let at = 0;
    for (const { from, count } of corners) {
      list.set(this.all.subarray(from, from + count), at);
      at += count;
    }
    this.corner = at;
    at = 0;
    for (const { from, count } of steps) {
      points.set(this.flat.subarray(from * 7, (from + count + 3) * 7), at * 7);
      // Nothing is drawn from the end of one run to the start of the next.
      for (const i of [0, count + 1, count + 2]) if (points[(at + i) * 7 + 6] % GROWS < KILL) points[(at + i) * 7 + 6] += KILL;
      at += count + 3;
    }
    this.step = Math.max(0, at - 3);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lists.corners);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lists.steps);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
  }
  /** Fills everything in view, or some runs of it. */
  fills(runs?: Run[]) {
    const { gl } = this.p;
    gl.bindVertexArray(runs ? this.fillArray : this.nearArray);
    if (!runs) gl.drawElements(gl.TRIANGLES, this.corner, gl.UNSIGNED_INT, 0);
    else for (const { from, count } of runs) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4);
  }
  edges() {
    if (!this.step) return;
    const { gl } = this.p;
    gl.bindVertexArray(this.edgeArray);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.step);
  }
}
/** Shapes are looked through this many triangles or strips at a time. */
const TRIANGLES = 64, STRIPS = 32;
type Part = Run & { middle: V3; far: number };
/** Splits a list into short stretches, each with the circle that holds it wherever its lines have slid to. */
function parts(length: number, each: number, at: (i: number) => [Float32Array, number], over = 0) {
  const out: Part[] = [];
  for (let from = 0; from < length; from += each) {
    const count = Math.min(each, length - from), ways: V3[] = [], sum: V3 = [0, 0, 1e-9];
    for (let i = from; i < from + count + over; i++) {
      const [list, k] = at(i);
      for (const o of [0, 3]) ways.push([list[k + o], list[k + o + 1], list[k + o + 2]]);
    }
    for (const v of ways) for (let i = 0; i < 3; i++) sum[i] += v[i];
    const middle = unit(sum);
    out.push({ from, count, middle, far: ways.reduce((far, v) => Math.max(far, angle(v, middle)), 0) });
  }
  return out;
}

type Level = { land: Shape; of: Map<string, Run[]>; studs: Shape; studOf: Map<string, Run> };
/** A ring's points as directions, with more along its long straight sides, which follow the map they were drawn on. */
function along(ring: Ring, was: Ring, every = 2) {
  const ways: V3[] = [], were: V3[] = [], seam: boolean[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [bx, by] = ring[i], [dx, dy] = was[i], j = Math.max(0, i - 1), [ax, ay] = ring[j], [cx, cy] = was[j];
    const n = !i || Math.abs(bx - ax) > 180 ? 1 : Math.min(180, Math.max(1, Math.ceil(Math.max(Math.hypot(bx - ax, by - ay), Math.abs(dx - cx) > 180 ? 0 : Math.hypot(dx - cx, dy - cy)) / every)));
    // The map's own edges are not real ones.
    if (i) for (let k = 0; k < n; k++) seam.push((Math.abs(ax) > 179.99 && Math.abs(bx) > 179.99) || (ay < -89.9 && by < -89.9));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      ways.push(toward({ lon: ax + (bx - ax) * t, lat: ay + (by - ay) * t }));
      were.push(toward({ lon: cx + (dx - cx) * t, lat: cy + (dy - cy) * t }));
    }
  }
  return { ways, were, seam };
}
const shrinks = (r: Ring) => r.every(([x, y]) => Math.hypot(x - r[0][0], y - r[0][1]) < 1e-6);
const bounds = (ring: Ring) => ({ ring, w: Math.min(...ring.map((p) => p[0])), e: Math.max(...ring.map((p) => p[0])), s: Math.min(...ring.map((p) => p[1])), n: Math.max(...ring.map((p) => p[1])) });
const inside = (ring: Ring, x: number, y: number) => {
  let on = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) if (ring[a][1] > y !== ring[b][1] > y && x < ((ring[b][0] - ring[a][0]) * (y - ring[a][1])) / (ring[b][1] - ring[a][1]) + ring[a][0]) on = !on;
  return on;
};
const boxes = LAYERS.map((rings) => rings.map(bounds));
/** Which layers of uplands a place is in, as bits. */
const hills = (v: V3) => {
  const { lon: x, lat: y } = spot(v);
  return boxes.reduce((n, rings, i) => (rings.some(({ ring, w, e, s, n }) => {
    if (x < w || x > e || y < s || y > n) return false;
    return inside(ring, x, y);
  }) ? n | (1 << i) : n), 0);
};
/** Which of three sizes of small island a ring is, for `SMALL`, or 0 for anything bigger. */
const smallness = (ring: Ring) => {
  const { w, e, s, n } = bounds(ring), km = Math.hypot((e - w) * Math.cos((s * Math.PI) / 180), n - s) * 111.2;
  return SMALL * (km < 14 ? 1 : km < 30 ? 2 : km < 65 ? 3 : 0);
};
const flatArea = (r: Ring) => r.reduce((sum, [x, y], i) => sum + (i ? (r[i - 1][0] - x) * (r[i - 1][1] + y) : 0), 0) / 2;

type Look = { w: number; h: number; mid: readonly [number, number]; rad: number; /** Half the width of the thinnest border, in pixels. */ least: number };
/** Where a mesh is drawn before it is lit: how each spot leans and how high it is, its colour, and the height below which it is in shadow. */
export type Sheets = { w: number; h: number; lean: Tex; tone: Tex; shadow: Tex; small: Tex[]; to: WebGLFramebuffer; stencil: WebGLRenderbuffer };

/** The land as shapes rather than maps: nothing is made beforehand for a view, and edges are sharp at any zoom. */
export class Mesh {
  private levels: Level[] = [];
  private uplands: Shape[] = [];
  private shelves: Shape[] = [];
  /** Which layers of uplands reach into each country, by number, as bits. */
  private hilly: number[] = [];
  constructor(private p: Painter, private terrain: Terrain) {}
  /** Makes the shapes, a step at a time, saying how far along it is from 0 to 1. */
  *make(): Generator<number, void> {
    const { p, terrain } = this, number = (code: string | null) => (code === null ? 0 : terrain.number(code) || NOBODY);
    const under = (v: V3, but: string) => {
      const { lon, lat } = spot(v), by = owner(lon, lat, far(), but);
      return by === undefined ? 0 : number(by);
    };
    const hilly = (v: V3, ...of: number[]) => {
      const layers = hills(v);
      for (const id of of) this.hilly[id] |= layers;
      return layers * HILL;
    };
    let done = 0;
    const during = function* <T>(steps: Generator<void, T>): Generator<number, T> {
      for (let step = steps.next(); ; step = steps.next()) {
        if (step.done) return step.value;
        yield done;
      }
    };
    for (const level of [1, 2, 3]) {
      const made: Level = { land: new Shape(), of: new Map(), studs: new Shape(), studOf: new Map() }, { land, edges } = yield* during(cutouts(level)), each = 0.2 / (land.length + edges.length);
      for (const { code, disc, stud, rings } of land) {
        const id = number(code);
        for (const { fine, coarse } of rings) {
          const { ways, were, seam } = along(fine, coarse), goes = disc && shrinks(fine) ? SHRINKS : 0, small = smallness(goes ? coarse : fine);
          if (stud) {
            made.studOf.set(code, made.studs.fill(ways.slice(1), were.slice(1)));
            made.studs.edge(ways, were, (i) => under(ways[i], code) + id * 256 + goes, true, () => false);
            continue;
          }
          made.of.set(code, [...(made.of.get(code) ?? []), made.land.fill(ways.slice(1), were.slice(1))]);
          // Discs and better outlines of small places have edges of their own.
          if (disc || coarse === fine) made.land.edge(ways, were, (i) => id * 256 + hilly(ways[i], id) + goes + small, true, (i) => seam[i]);
        }
        yield (done += each);
      }
      for (const { fine, coarse, left, right } of edges) {
        const { ways, were, seam } = along(fine, coarse), l = number(left), r = number(right), last = fine.at(-1)!, whole = fine[0][0] === last[0] && fine[0][1] === last[1], more = (shrinks(coarse) ? GROWS : 0) + (whole ? smallness(fine) : 0);
        made.land.edge(ways, were, (i) => l + r * 256 + more + hilly(ways[i], l, r), whole, (i) => seam[i]);
        yield (done += each);
      }
      made.land.ready(p);
      made.studs.ready(p);
      this.levels.push(made);
    }
    for (const [from, to, inland] of [[LAYERS, this.uplands, true], [shelves, this.shelves, false]] as [Ring[][], Shape[], boolean][]) for (const [layer, rings] of from.entries()) {
      const s = new Shape(), turned = inland ? 0 : Math.sign(rings.reduce((most, r) => (Math.abs(flatArea(r)) > Math.abs(most) ? flatArea(r) : most), 0));
      for (const r of rings) {
        let ring = r.map(([lon, lat]) => [Math.max(-180, Math.min(180, lon)), Math.max(-90, lat)] as [number, number]);
        if (ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1]) ring.push(ring[0]);
        if ((inland ? Math.sign(flatArea(ring)) : turned) > 0) ring = ring.reverse();
        const { ways, were, seam } = along(ring, ring, inland ? 0.5 : 1), here = inland ? yield* during(this.split(ways, were, seam, number)) : ways.map(() => 0), ids = here.map((id, i) => id || here[i + 1] || here[i - 1] || 0);
        if (inland) for (const id of here) this.hilly[id] |= 1 << layer;
        const below = ways.map((v) => (inland ? hills(v) & ((1 << layer) - 1) : 0));
        s.fill(ways.slice(1), were.slice(1), (i) => UP.reduce((sum, h, k) => sum + ((below[i + 1] >> k) & 1) * h, 0));
        s.edge(ways, were, (i) => ids[i] * 257 + below[i] * HILL, true, (i) => seam[i] || (inland && !here[i] && !here[i + 1]));
      }
      s.ready(p);
      to.push(s);
      yield (done += 0.4 / 6);
    }
  }
  /** Which country each point of a line is in, as closely drawn as there is, with points added where it passes from one to another. */
  private *split(ways: V3[], were: V3[], seam: boolean[], number: (code: string | null) => number): Generator<void, number[]> {
    const all = bounds(ways.map((v) => { const { lon, lat } = spot(v); return [lon, lat]; })), close = near().filter((q) => q.w <= all.e && q.e >= all.w && q.s <= all.n && q.n >= all.s);
    const at = (v: V3) => {
      const { lon, lat } = spot(v), by = owner(lon, lat, close);
      return by === undefined ? 0 : number(by);
    };
    const here = [at(ways[0])];
    for (let i = 1; i < ways.length; i++) {
      const [a, b] = [ways[i - 1], ways[i]], on = (t: number) => unit(a.map((q, k) => q + (b[k] - q) * t) as V3), PARTS = 5;
      let was = here[i - 1];
      const added: { v: V3; id: number }[] = [];
      for (let k = 1; k <= PARTS; k++) {
        const id = at(on(k / PARTS));
        if (id !== was) {
          let [low, high] = [(k - 1) / PARTS, k / PARTS];
          for (let n = 0; n < 9; n++) { const mid = (low + high) / 2; if (at(on(mid)) === was) low = mid; else high = mid; }
          if (high < 0.999) added.push({ v: on(high), id });
        }
        was = id;
      }
      ways.splice(i, 0, ...added.map((q) => q.v));
      were.splice(i, 0, ...added.map((q) => q.v));
      seam.splice(i, 0, ...added.map(() => seam[i - 1]));
      here.push(...added.map((q) => q.id), was);
      i += added.length;
      if (i % 24 === 0) yield;
    }
    return here;
  }

  private sheets = new Map<string, Sheets>();
  private sheet(w: number, h: number): Sheets {
    const { p } = this, { gl } = p, key = w > 0 ? `${w},${h}` : "", known = this.sheets.get(key);
    if (known) return known;
    const to = gl.createFramebuffer()!, stencil = gl.createRenderbuffer()!, lean = p.tex(w, h, gl.RGB10_A2, { smooth: false, edged: true }), tone = p.tex(w, h, gl.RGBA8, { smooth: false, edged: true });
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    [lean, tone].forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.t, 0));
    gl.bindRenderbuffer(gl.RENDERBUFFER, stencil);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, stencil);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const made: Sheets = { w, h, lean, tone, to, stencil, shadow: p.tex(w, h, gl.R16F, { smooth: false, edged: true }), small: [0, 1].map(() => p.tex(Math.ceil(w / 4), Math.ceil(h / 4), gl.RG16F, { edged: true })) };
    this.sheets.set(key, made);
    return made;
  }
  /** Lets go of sizes no longer in use. */
  keep(sizes: [number, number][]) {
    const { gl } = this.p, wanted = new Set(sizes.map((s) => s.join()));
    for (const [key, s] of this.sheets) if (!wanted.has(key)) {
      this.p.free(s.lean, s.tone, s.shadow, ...s.small);
      gl.deleteFramebuffer(s.to);
      gl.deleteRenderbuffer(s.stencil);
      this.sheets.delete(key);
    }
  }

  /** Draws the shapes for one picture. `level` and `morph` say which outlines, and how far they have slid from the level before's. */
  draw(on: Look, axes: [V3, V3, V3], level: number, morph: number, step: number, relief: Relief, lighting: Lighting, sun: V3): Sheets {
    const { p, terrain } = this, { gl } = p, s = this.sheet(on.w, on.h), made = this.levels[level - 1], wide = (7.6 / EARTH) * 2 ** (1 - level - morph), ups = relief.heights;
    const far = on.rad < Math.hypot(on.w, on.h);
    // What only changes from one picture to the next is told to each program once.
    const told = new Set<unknown>();
    const start = (shader: (typeof MESH)[keyof typeof MESH]) => {
      const u = p.use(shader);
      if (told.has(shader)) return u;
      told.add(shader);
      u.f("px", on.w, on.h);
      u.f("mid", ...on.mid);
      u.f("rad", on.rad);
      u.turn("turn", axes);
      u.f("morph", morph);
      u.f("wide", wide);
      u.f("least", on.least / on.rad);
      u.f("step_", step);
      u.four("ups", ups);
      return u;
    };
    const view = (v: ArrayLike<number>) => axes.map((e) => e[0] * v[0] + e[1] * v[1] + e[2] * v[2]) as V3;
    /** The box a country is in, if any of it is in sight. */
    const boxed = (code: string): [number, number, number, number] | false => {
      const c = terrain.countries[terrain.number(code) - 1], v = view(c.middle), wide = c.wide + 0.02, R = on.rad * (1 + 6 * step) + 2;
      if (Math.cos(Math.max(0, Math.acos(clamp(v[2], -1, 1)) - wide)) < -0.25) return false;
      const [x0, x1, y0, y1] = [0, 1].flatMap((i) => { const at = Math.acos(clamp(v[i], -1, 1)); return [on.mid[i] + Math.cos(Math.min(Math.PI, at + wide)) * R, on.mid[i] + Math.cos(Math.max(0, at - wide)) * R]; }).map((q, i) => clamp(i % 2 ? Math.ceil(q) : Math.floor(q), 0, i < 2 ? on.w : on.h));
      return x1 > x0 && y1 > y0 && [x0, x1, y0, y1];
    };
    /** Keeps drawing to the box round some countries. Returns whether any of them are in sight. */
    const clip = (codes: string[]) => {
      const all = codes.map(boxed).filter((q) => q !== false);
      if (!all.length) return false;
      const [x0, x1, y0, y1] = [0, 1, 2, 3].map((i) => Math[i % 2 ? "max" : "min"](...all.map((q) => q[i])));
      gl.scissor(x0, y0, x1 - x0, y1 - y0);
      return true;
    };
    /** Works out what is inside some rings, then paints it. `within` raises only what is already marked, and leaves its colour. */
    const lay = (draw: () => void, own: number, up: number, tone: number, { mark = 0, within = 0, more = 0 } = {}) => {
      start(MESH.wind).f("height", own + up);
      gl.colorMask(false, false, false, false);
      gl.depthMask(false);
      gl.disable(gl.DEPTH_TEST);
      gl.stencilMask(COUNT);
      gl.stencilFunc(gl.ALWAYS, 0, 0xff);
      gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.DECR_WRAP);
      gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.INCR_WRAP);
      draw();
      gl.bindVertexArray(null);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      const c = p.use(MESH.cover);
      c.f("height", (own + up) / TOP);
      if (within) {
        // What is counted outside the land is wiped as well, so it all goes to nothing.
        c.f("lean", 0, 0, more / TOP, 0);
        c.f("tone", more / OWN, 0, 0, 0);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.depthFunc(gl.ALWAYS);
        gl.stencilFunc(gl.LESS, within, within | COUNT);
      } else {
        c.f("lean", 0.5, 0.5, (own + up) / TOP, 1);
        c.f("tone", own / OWN, 0, tone / 255, 1);
        gl.stencilFunc(gl.NOTEQUAL, mark, COUNT);
        gl.stencilMask(COUNT | mark);
        // A country that is raised takes the place of the uplands that were there.
        if (mark === THIS) gl.depthFunc(gl.ALWAYS);
      }
      gl.stencilOp(gl.KEEP, gl.REPLACE, gl.REPLACE);
      p.fill();
      gl.depthFunc(gl.LEQUAL);
      if (within) {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.stencilFunc(gl.ALWAYS, 0, 0xff);
        gl.colorMask(false, false, false, false);
        p.fill();
        gl.depthMask(true);
        gl.colorMask(true, true, true, true);
      }
    };
    const strips = (shape: Shape, kind: number, base: [number, number], { on = 0, back = false } = {}) => {
      const u = start(MESH.edge);
      u.f("base", ...base);
      u.i("kind", kind);
      u.i("back", back ? 1 : 0);
      u.tex("tones", lighting.tints);
      gl.stencilFunc(on ? gl.EQUAL : gl.ALWAYS, on, on);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      // A cliff that faces away is behind the land it belongs to.
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      shape.edges();
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(null);
    };
    const tints = lighting.tones, toneOf = (code: string) => { const t = tints.get(code) ?? "#000"; return [1, 2, 3].reduce((n, i) => n * 6 + Math.round((parseInt(t[i], 16) * 5) / 15), 0); };

    // How far from the middle anything in view can be, or can throw a shadow from.
    const corner = Math.hypot(Math.max(on.mid[0], on.w - on.mid[0]), Math.max(on.mid[1], on.h - on.mid[1])) / on.rad;
    const reach = Math.min((corner > 0.95 ? Math.PI / 2 : Math.asin(corner)) + 12 * step, Math.PI / 2 + 0.35);
    // Shapes that will soon need it take turns, so that no one frame has to do them all.
    const [first, ...rest] = [...this.shelves, ...this.uplands, made.land, made.studs].map((shape) => ({ shape, used: shape.used(axes[2], reach) })).sort((a, b) => b.used - a.used);
    if (first.used > 0.4) first.shape.aim(axes[2], reach);
    for (const { shape, used } of rest) if (used > 1) shape.aim(axes[2], reach);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.to);
    gl.viewport(0, 0, on.w, on.h);
    gl.clearColor(0, 0, 0, 0);
    gl.stencilMask(0xff);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    // Cliffs that show over the far edge of the globe.
    if (far) strips(made.land, 0, [0, 0], { back: true });
    for (const i of [2, 1, 0]) lay(() => this.shelves[i].fills(), SHELF * (3 - i), 0, 0);
    lay(() => made.land.fills(), SHORE, 0, 0, { mark: LAND });
    gl.enable(gl.SCISSOR_TEST);
    const up = (code: string) => ups[terrain.number(code)], raised = [...made.of.keys()].filter((code) => code && up(code) > 0).sort((a, b) => up(a) - up(b));
    // Countries of one colour never overlap, so they are done together.
    for (const [tone, codes] of Map.groupBy([...tints.keys()].filter((code) => made.of.has(code) && !up(code) && boxed(code)), toneOf)) if (clip(codes)) lay(() => made.land.fills(codes.flatMap((code) => made.of.get(code)!)), SHORE, 0, tone);
    gl.disable(gl.SCISSOR_TEST);
    const layers = (extra: number, within: number, only = 7) => this.uplands.forEach((shape, i) => (only >> i) & 1 && lay(() => shape.fills(), SHORE + UP[i], extra, 0, { within, more: UP[i] }));
    layers(0, LAND);
    gl.enable(gl.SCISSOR_TEST);
    for (const code of raised) if (clip([code])) {
      gl.stencilMask(THIS);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      lay(() => made.land.fills(made.of.get(code)!), SHORE, up(code), toneOf(code), { mark: THIS });
      layers(up(code), THIS, this.hilly[terrain.number(code)]);
    }
    for (const [code, run] of made.studOf) if (clip([code])) lay(() => made.studs.fills([run]), SHORE + 0.4, up(code), toneOf(code));
    gl.disable(gl.SCISSOR_TEST);
    for (const i of [2, 1, 0]) strips(this.shelves[i], 1, [SHELF * (2 - i), SHELF * (3 - i)]);
    this.uplands.forEach((shape, i) => strips(shape, 2, [SHORE, SHORE + UP[i]], { on: LAND }));
    strips(made.land, 0, [0, 0]);
    strips(made.studs, 3, [SHORE, SHORE + 0.4]);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.stencilMask(0xff);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_STENCIL_ATTACHMENT]);

    // Every edge drags a sheet down along the sunlight. Whatever is under one is in shadow.
    p.into(s.shadow);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    for (const [shape, kind, base] of [[made.land, 0, [0, 0]], [made.studs, 3, [SHORE, SHORE + 0.4]], ...this.uplands.map((q, i) => [q, 2, [0, SHORE + UP[i]]]), ...this.shelves.map((q, i) => [q, 1, [0, SHELF * (3 - i)]])] as [Shape, number, [number, number]][]) {
      const u = start(MESH.sweep);
      u.f("base", ...base);
      u.i("kind", kind);
      u.f("sun", ...sun);
      shape.edges();
    }
    gl.bindVertexArray(null);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);

    // Ground beside something tall is dimmer. How much taller its surroundings are, on the whole, says how much.
    const [a, b] = s.small, spread = Math.max(0.6, (0.75 * step * on.rad) / 4);
    for (const [out, x, y] of [[a, 1, 0], [b, 0, 1]] as const) {
      const u = p.use(MESH.spread);
      p.into(out);
      p.over();
      u.tex("src", x ? s.lean : a);
      u.tex("shadow", s.shadow);
      u.i("first", x);
      u.f("dir", (x * spread) / a.w, (y * spread) / a.h);
      u.f("step_", step);
      p.fill();
    }
    return s;
  }
}
