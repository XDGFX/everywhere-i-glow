import { geoLength } from "d3-geo";
import { clamp } from "../globe/vector";
import { TINY, disc, drawnAs, inView, partsOf, type Ring } from "../outlines";
import { app, globe, isle } from "./stage";

/** How long a country takes to drop back onto the globe, in milliseconds. */
export const FALL = 520;
/** How long what it throws up hangs about, in seconds. */
const HANGS = 0.75;
const DUST = ["#7a63b8", "#a58fd6", "#8d78c9", "#c3b6e0", "#b08cc0"], SCRAPS = ["#fdf0ea", "#ffe3b4", "#ffc893", "#c3b6e0"];
const between = (a: number, b: number) => a + Math.random() * (b - a);
type Point = [number, number];

/** Points spread evenly along a country's edge as the globe draws it, each with the next corner along. The land is on the right. */
function rim(code: string, count: number) {
  const tiny = TINY.get(code), shape = tiny ? { geometry: disc(tiny) } : drawnAs(code)[0];
  const rings = inView(partsOf(shape), 0.03).map((r: Ring[]) => r[0]), step = rings.reduce((n, r) => n + around(r), 0) / count;
  const out: { at: Point; next: Point }[] = [];
  let due = Math.random() * step;
  for (const ring of rings) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], far = around([a, b]), over = ((b[0] - a[0] + 540) % 360) - 180;
    for (; due < far; due += step) out.push({ at: [a[0] + (over * due) / far, a[1] + ((b[1] - a[1]) * due) / far], next: b });
    due -= far;
  }
  return out;
}
const around = (coordinates: Ring) => geoLength({ type: "LineString", coordinates });

/** Dust and scraps of paper thrown out from under a country as it lands. They stay with the globe if it moves. */
export function splash(code: string, middle: Point, over: () => boolean) {
  const dpr = Math.min(2, devicePixelRatio), w = app.clientWidth, h = app.clientHeight, canvas = document.createElement("canvas");
  Object.assign(canvas, { className: "party", width: w * dpr, height: h * dpr });
  const g = canvas.getContext("2d")!, edge = rim(code, 80), hub = globe.where(...middle);
  const wide = Math.max(...edge.map(({ at }) => globe.where(...at)).map((p) => Math.hypot(p.x - hub.x, p.y - hub.y))), big = clamp(wide * 0.13, 6, 15);
  const bits = edge.flatMap(({ at, next }, i) => {
    // Mostly small, with a few big ones.
    const size = big * (0.35 + 0.95 * Math.random() ** 2.2), turn = between(0, 7);
    const dust = { at, next, turn, size, corners: 6, out: big * between(0.6, 3.4), up: big * between(0, 1), lasts: between(0.22, 0.55), spin: between(-2, 2), ink: DUST[i % DUST.length] };
    const scrap = { at, next, turn, size: between(2, 4.5), corners: 3 + (i % 2), out: big * between(2, 7), up: between(20, 64), lasts: between(0.4, HANGS), spin: between(-9, 9), ink: SCRAPS[i % SCRAPS.length] };
    return i % 3 ? [dust] : [dust, scrap];
  });
  isle.after(canvas);
  const start = performance.now();
  const draw = (now: number) => {
    const s = (now - start) / 1000;
    if (s >= HANGS || over()) return canvas.remove();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    for (const b of bits) {
      const t = s / b.lasts, p = globe.where(...b.at);
      if (t >= 1 || !p.front) continue;
      const q = globe.where(...b.next), dx = q.y - p.y, dy = p.x - q.x, far = Math.hypot(dx, dy) || 1, gone = b.out * (1 - (1 - t) ** 3);
      const x = p.x + (dx / far) * gone, y = p.y + (dy / far) * gone - b.up * 4 * t * (1 - t);
      g.fillStyle = b.ink;
      g.beginPath();
      for (let i = 0; i < b.corners; i++) {
        const a = b.turn + b.spin * s + (i / b.corners) * 2 * Math.PI, r = b.size * (i % 2 ? 0.78 : 1) * Math.min(1, 0.6 + t * 4) * (1 - t * t);
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.fill();
    }
    requestAnimationFrame(draw);
  };
  draw(start);
}
