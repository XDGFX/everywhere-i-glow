import { far, owner } from "../outlines";
import type { Terrain } from "./terrain";
import { angle, clamp, spot, type V3 } from "./vector";

/** How high the country in the middle rises, how far away others still do, how sharply that falls, and how much their own middles matter. */
const RISE = { top: 1.8, reach: 0.26, curve: 1.3, middle: 0.7 };
/** Raised a little more under a finger. */
const PRESSED = 0.8;

/** Countries near the middle of the view stand proud, and sink as the globe turns away. */
export class Relief {
  /** The most any country is raised just now. */
  peak = 0;
  /** The country under a finger. */
  pressed = "";
  /** How far each country is raised, by number. */
  readonly heights = new Float32Array(256);
  private goals = new Float32Array(256);
  /** Which others each country must stand at least as high as, by number. */
  private among: [number, number[]][];

  constructor(private terrain: Terrain) {
    this.among = terrain.countries.filter((c) => c.among.length).map((c) => [terrain.number(c.code), c.among.map((code) => terrain.number(code))]);
  }

  heightOf(code: string) { return this.heights[this.terrain.number(code)]; }

  /** Knocks a country down. It rises again by itself. */
  thud(code: string) { this.heights[this.terrain.number(code)] *= 0.3; }

  /** Moves every country towards the height it should be. Returns whether any is still moving. */
  rise(dt: number, middle: V3, zoom: number, calm: boolean) {
    const { heights, goals } = this, close = clamp((zoom - 1.25) / 0.75), top = RISE.top * close * close * (3 - 2 * close), reach = RISE.reach / zoom;
    const quick = calm ? 1 : 1 - Math.exp(-dt / 0.07), { lon, lat } = spot(middle), over = owner(lon, lat, far());
    this.terrain.countries.forEach((c, i) => {
      let to = c.code === this.pressed ? PRESSED : 0;
      if (top > 0) {
        const away = angle(c.middle, middle);
        if (c.code === over || away - c.wide < reach * 3) {
          const edge = c.code === over ? 0 : this.edge(c.rim, middle), gone = (edge + RISE.middle * Math.min(away, reach)) / reach;
          to += top * Math.max(0, Math.exp(-(gone ** RISE.curve)) * 1.07 - 0.07);
        }
      }
      goals[i + 1] = to;
    });
    for (const [id, others] of this.among) goals[id] = Math.max(goals[id], ...others.map((other) => goals[other]));
    let busy = false;
    this.peak = 0;
    for (let id = 1; id <= this.terrain.countries.length; id++) {
      const was = heights[id], next = was + (goals[id] - was) * quick, now = Math.fround(Math.abs(goals[id] - next) < 0.003 ? goals[id] : next);
      if (now !== was) busy = true;
      heights[id] = now;
      this.peak = Math.max(this.peak, now);
    }
    return busy;
  }
  /** How far the nearest point of an outline is. */
  private edge(rim: Float32Array, from: V3) {
    let near = -1;
    for (let q = 0; q < rim.length; q += 3) near = Math.max(near, rim[q] * from[0] + rim[q + 1] * from[1] + rim[q + 2] * from[2]);
    return Math.acos(Math.min(1, near));
  }
}
