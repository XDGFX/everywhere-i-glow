import { clamp } from "../globe/vector";

const WARM = { light: ["#fdf0ea", "#ffe3b4", "#ffc893", "#f7b9a4", "#fdf0ea"], dark: ["#d9b3c4", "#f0b57c", "#e58a86", "#c9688f", "#c3b6e0"] };
const COOL = { light: ["#fdf0ea", "#d6e2ff", "#b9d3ff", "#c3b6e0", "#e2ecff"], dark: ["#a9b0e6", "#8ea9ec", "#7f8fd6", "#8672c4", "#9fb4ee"] };
const between = (a: number, b: number) => a + Math.random() * (b - a);
type Point = [number, number];

/** One paper bird: out of the light, once or twice round the island in a loose ring, then away over a shoulder with the rest. */
function bird(i: number, width: number, ink: string, shade: string) {
  const turn = between(-0.5, 0.5) + (i % 3) * 2.1, wide = between(0.36, 0.56) * width, high = between(-0.16, 0.1) * width, pace = between(2.2, 2.9);
  const go = between(1.9, 2.5), beat = between(15, 20), size = between(8, 14), late = between(0, 0.25), phase = between(0, 7);
  const ring = (t: number, from: Point, mid: Point) => {
    const e = 1 - (1 - clamp(t / 0.8)) ** 3, a = turn + pace * t, x = mid[0] + Math.cos(a) * wide, y = mid[1] - 40 + high - t * 26 + Math.sin(a) * wide * 0.3;
    return [from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e, Math.sin(a)];
  };
  /** Where it is, and how near us: below 0 is behind the island. */
  const at = (time: number, from: Point, mid: Point) => {
    const t = Math.max(0, time - late);
    if (t < go) return ring(t, from, mid);
    const p = ring(go, from, mid), q = ring(go - 0.02, from, mid), since = t - go, carry = (1 - Math.exp(-1.6 * since)) / 1.6;
    return [p[0] + ((p[0] - q[0]) / 0.02) * carry + 210 * since ** 2, p[1] + ((p[1] - q[1]) / 0.02) * carry - 300 * since ** 2, p[2] + since];
  };
  const draw = (g: CanvasRenderingContext2D, time: number, from: Point, mid: Point) => {
    if (time < late) return;
    const [x, y, near] = at(time, from, mid), [x1, y1] = at(time + 0.03, from, mid), dx = x1 - x, dy = y1 - y;
    const s = size * (1 + 0.32 * Math.min(1, near)) * clamp((time - late) * 5);
    const wing = Math.sin(time * beat + phase) * (0.35 + 0.65 * clamp(0.5 + 0.8 * Math.sin(time * 2.3 + phase)));
    g.translate(x, y);
    g.scale(dx < 0 ? -s : s, s);
    g.rotate(Math.atan2(dy, Math.abs(dx)) * 0.7);
    const cut = (fill: string, ...p: Point[]) => {
      g.fillStyle = fill;
      g.beginPath();
      p.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.fill();
    };
    cut(shade, [0.35, -0.05], [-0.3, 0], [-0.35 - 0.1 * wing, -1.25 * wing - 0.12], [0.1, -0.7 * wing]);
    cut(ink, [1, -0.12], [0.45, -0.16], [-0.5, 0.02], [-1.05, -0.14], [-0.9, 0.12], [-0.2, 0.2], [0.55, 0.08]);
    cut(ink, [0.42, 0], [-0.32, 0.08], [-0.62 - 0.12 * wing, -1.45 * wing + 0.1], [0.02, -0.8 * wing + 0.06]);
  };
  return { at, draw };
}

/** A flock on two canvases, one either side of an island. Returns what draws it, some seconds after light bursts at `from`. */
export function flock(behind: HTMLCanvasElement, front: HTMLCanvasElement, cool: boolean, count: number) {
  const dpr = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight, { light, dark } = cool ? COOL : WARM;
  const sides = [behind, front].map((c) => Object.assign(c, { width: w * dpr, height: h * dpr }).getContext("2d")!);
  const birds = Array.from({ length: count }, (_, i) => bird(i, Math.min(w, h), light[i % 5], dark[i % 5]));
  return (time: number, strength: number, from: Point, mid: Point) => {
    for (const g of sides) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
    }
    if (time <= 0) return;
    for (const b of birds) {
      const g = sides[b.at(time, from, mid)[2] < 0 ? 0 : 1];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = Math.min(strength, clamp(time * 12));
      b.draw(g, time, from, mid);
    }
  };
}
