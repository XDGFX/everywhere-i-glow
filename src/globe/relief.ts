import type { Painter, Tex } from "./painter";
import { SHADERS } from "./shaders";
import type { Terrain } from "./terrain";
import { EARTH, angle, clamp, dot, toward, type V3 } from "./vector";

/** The map is rewritten in patches, this many across and down. */
const PATCHES = { x: 128, y: 64 }, COUNT = PATCHES.x * PATCHES.y;
/** How high the country in the middle rises, how far away others still do, how sharply that falls, and how much their own middles matter. */
const RISE = { top: 1.8, reach: 0.26, curve: 1.3, middle: 0.7 };
/** Raised a little more under a finger. */
const PRESSED = 0.8;
/** Heights are written in steps, so patches written at different moments still meet. Each step is well under a pixel. */
const STEPS = 60;
/** How far a raised country can shade the ground beside it, in km. */
const SHADE = 95;

export type View = { axes: [V3, V3, V3]; zoom: number; /** The edges of the screen, in Earth radii from the middle of the globe. */ left: number; bottom: number; top: number };

/**
 * Countries near the middle of the view stand proud, and sink as the globe turns away. Their heights are written into a
 * copy of the map, only where they changed, so that drawing the globe costs no more for them.
 */
export class Relief {
  /** The map and its nearby-highest companion, with the raised countries in them. */
  high: Tex;
  tall: Tex;
  /** The most any country is raised just now. */
  peak = 0;
  /** The country under a finger. */
  pressed = "";
  /** How far each country is raised, by number. */
  private ups = new Float32Array(256);
  private steps = new Int32Array(256);
  private laid = new Float32Array(256);
  /** The middle of each patch as a direction, and how far its corners are from it. */
  private spots = new Float32Array(COUNT * 4);
  /** Which countries touch each patch, and which come near enough to shade it. */
  private within: number[][] = [];
  private around: number[][] = [];
  /** What was last written to each patch, for each level of detail. */
  private written = new Map<string, Int32Array>();
  private patches = new Float32Array(COUNT * 2);
  private list: WebGLBuffer;

  constructor(private p: Painter, private terrain: Terrain) {
    const { gl } = p, { high } = terrain;
    this.high = p.tex(high.w, high.h, gl.R16F, { mips: 8 });
    this.tall = p.tex(1024, 512, gl.R16F);
    this.list = p.buffer();
    this.place();
    this.share();
    for (let level = 0; level < 6; level++) this.write("high", level, this.every());
    this.write("tall", 0, this.every());
  }

  heightOf(code: string) { return this.ups[this.terrain.number(code)]; }

  /** Moves every country towards the height it should be. Returns whether any is still moving. */
  rise(dt: number, { axes, zoom }: View, calm: boolean) {
    const middle = axes[2], near = clamp((zoom - 1.25) / 0.75), top = RISE.top * near * near * (3 - 2 * near), reach = RISE.reach / zoom;
    const quick = calm ? 1 : 1 - Math.exp(-dt / 0.07), over = this.terrain.under(middle);
    let busy = false;
    this.peak = 0;
    this.terrain.countries.forEach((c, i) => {
      const id = i + 1;
      let to = c.code === this.pressed ? PRESSED : 0;
      if (top > 0) {
        const far = angle(c.middle, middle);
        if (id === over || far - c.wide < reach * 3) {
          const edge = id === over ? 0 : this.edge(c.rim, middle), gone = (edge + RISE.middle * Math.min(far, reach)) / reach;
          to += top * Math.max(0, Math.exp(-(gone ** RISE.curve)) * 1.07 - 0.07);
        }
      }
      const was = this.ups[id], next = was + (to - was) * quick, now = Math.abs(to - next) < 0.003 ? to : next;
      if (now !== was) busy = true;
      this.ups[id] = now;
      this.peak = Math.max(this.peak, now);
    });
    return busy;
  }
  /** How far the nearest point of an outline is. */
  private edge(rim: Float32Array, from: V3) {
    let near = -1;
    for (let q = 0; q < rim.length; q += 3) near = Math.max(near, rim[q] * from[0] + rim[q + 1] * from[1] + rim[q + 2] * from[2]);
    return Math.acos(Math.min(1, near));
  }

  /** Brings the map up to date where it is in view, at the level of detail in use. */
  update(view: View, lod: number) {
    for (let i = 1; i < 256; i++) this.laid[i] = (this.steps[i] = Math.round(this.ups[i] * STEPS)) / STEPS;
    const seen = this.inView(view);
    for (const level of new Set([Math.floor(lod), Math.ceil(lod)])) this.write("high", level, this.stale(`high${level}`, seen, this.within));
    this.write("tall", 0, this.stale("tall", seen, this.around));
  }

  /** Patches in view, with 5° to spare. */
  private inView({ axes: [e, n, c], left, bottom, top }: View) {
    const out: number[] = [], v = [0, 0, 0];
    for (let t = 0; t < COUNT; t++) {
      for (let i = 0; i < 3; i++) v[i] = this.spots[t * 4 + i];
      const far = this.spots[t * 4 + 3] + 0.09, y = dot(v, n);
      if (dot(v, c) >= -far && Math.abs(dot(v, e)) < left + far && y > bottom - far && y < top + far) out.push(t);
    }
    return out;
  }
  /** Lists the patches holding a country whose height has changed since they were written, and returns how many. */
  private stale(name: string, seen: number[], countries: number[][]) {
    let written = this.written.get(name), n = 0;
    if (!written) this.written.set(name, (written = new Int32Array(COUNT)));
    for (const t of seen) {
      let key = 0;
      for (const id of countries[t]) key = (Math.imul(key, 211) + this.steps[id]) | 0;
      if (key === written[t]) continue;
      written[t] = key;
      this.patches[n * 2] = t % PATCHES.x;
      this.patches[n++ * 2 + 1] = Math.floor(t / PATCHES.x);
    }
    return n;
  }
  private every() {
    for (let t = 0; t < COUNT; t++) this.patches.set([t % PATCHES.x, Math.floor(t / PATCHES.x)], t * 2);
    return COUNT;
  }

  /** Copies the listed patches across from the unchanging map, adding the raised countries. */
  private write(which: "high" | "tall", level: number, count: number) {
    if (!count) return;
    const { p, terrain } = this, { gl } = p, from = terrain[which];
    const u = p.use(which === "high" ? SHADERS.stage : SHADERS.stageTall);
    p.into(this[which], level);
    u.tex("src", from);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, level);
    u.tex("ids", terrain.ids);
    u.f("by", SHADE / (2 * Math.PI * EARTH), SHADE / (Math.PI * EARTH));
    u.f("grid", PATCHES.x, PATCHES.y);
    u.four("ups", this.laid);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.list);
    gl.bufferData(gl.ARRAY_BUFFER, this.patches.subarray(0, count * 2), gl.DYNAMIC_DRAW);
    p.each(this.list, 2, count);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0);
  }

  private place() {
    const { x: across, y: down } = PATCHES;
    for (let t = 0; t < COUNT; t++) {
      const lat = ((Math.floor(t / across) + 0.5) / down - 0.5) * 180, lon = (((t % across) + 0.5) / across - 0.5) * 360, narrow = Math.cos((lat * Math.PI) / 180);
      const corner = Math.hypot(Math.PI / down, ((2 * Math.PI) / across) * Math.min(1, narrow + Math.PI / down / 2)) / 2;
      this.spots.set([...toward({ lon, lat }), corner], t * 4);
    }
  }
  private share() {
    const { x: across, y: down } = PATCHES, sets = Array.from({ length: COUNT }, () => new Set<number>()), near = 1 / 2048;
    this.terrain.eachSpot((x, y, id) => {
      for (const i of [-near, near]) for (const j of [-near, near]) {
        const ty = Math.floor((y + j) * down);
        if (ty >= 0 && ty < down) sets[ty * across + Math.floor(((x + i + 1) % 1) * across)].add(id);
      }
    });
    this.within = sets.map((s) => [...s]);
    this.around = sets.map((_, t) => {
      const ty = Math.floor(t / across), tx = t % across, narrow = Math.max(0.03, Math.cos(((ty + 0.5) / down - 0.5) * Math.PI)), all = new Set<number>();
      const wide = Math.min(across >> 1, Math.ceil(SHADE / (((2 * Math.PI * EARTH) / across) * narrow)));
      for (let j = Math.max(0, ty - 1); j <= Math.min(down - 1, ty + 1); j++)
        for (let i = -wide; i <= wide; i++) for (const id of sets[j * across + ((tx + i + across) % across)]) all.add(id);
      return [...all];
    });
  }
}
