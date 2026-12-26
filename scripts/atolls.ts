import { contours } from "d3-contour";
import { geoAzimuthalEqualArea, geoCentroid } from "d3-geo";
import { EARTH } from "../src/globe/vector";
import type { Ring } from "../src/outlines";

type Point = [number, number];
/** Islets with gaps smaller than this share a reef, in km. */
const REEF = 7;
/** Atolls with less land than this share of the biggest one's are left out. */
const LEAST = 0.002;
/** A reef with less of its inside dry than this is an atoll, and cut round the outside. */
const DRY = 0.6;
/** An atoll whose islets line so little of the rim that it fills less than this share of its hull is drawn as the hull. */
const RIM = 0.6;
/** Drawn larger, islands stop at this share of the way across the country, or when the sea between two is down to GAP of it. */
const REACH = 0.2, GAP = 0.015;
/** Islands with their middles closer than this share of the way across the country can't both be drawn, so the bigger one is. */
const ROOM = 0.06;

export const size = (ring: Point[]) => Math.abs(ring.reduce((n, [x, y], i) => n + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2;
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Lays rings out flat in km, and back. Past the date line, longitudes run on so that no island is cut in two. */
function plane(rings: Ring[]) {
  const [lon, lat] = geoCentroid({ type: "MultiPoint", coordinates: rings.map((r) => r[0]) } as any), flat = geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(EARTH).translate([0, 0]);
  const back = (p: Point): Point => {
    const [x, y] = flat.invert!(p)!;
    return [x - lon > 180 ? x - 360 : x - lon < -180 ? x + 360 : x, y];
  };
  return { flat: (ring: Ring) => ring.map((c) => flat(c as Point) as Point), back: (ring: Point[]) => ring.map(back) };
}

/** Cuts each atoll round the outside of its reef, lagoon and all, as its dry land is only slivers. */
export function atolls(islets: Ring[]): Ring[] {
  const { flat, back } = plane(islets);
  const land = (rings: Point[][]) => rings.reduce((n, r) => n + size(r), 0);
  const reefs = group(islets.map((r) => thin(flat(r), 0.1))).sort((a, b) => land(b) - land(a));
  return reefs.filter((r) => land(r) > land(reefs[0]) * LEAST).map((rings) => {
    const rim = reef(rings), hull = around(rings);
    const drawn = land(rings) > size(rim) * DRY ? biggest(rings) : size(rim) < size(hull) * RIM ? hull : rim;
    return back(drawn);
  });
}

/** Draws islands lost in a wide sea larger, each about its own middle, so that the whole country can be made out at once. */
export function enlarge(rings: Ring[]): Ring[] {
  const { flat, back } = plane(rings);
  const all = rings.map((ring) => {
    const points = flat(ring), [x0, y0, x1, y1] = box(points), middle: Point = [(x0 + x1) / 2, (y0 + y1) / 2];
    const reach = Math.max(...points.map((p) => far(p, middle)));
    return { points, edge: even(points, reach / 12), middle, reach, by: 1, done: false };
  }).sort((a, b) => b.reach - a.reach);
  type Island = (typeof all)[number];
  const across = Math.max(...all.flatMap((a) => all.map((b) => far(a.middle, b.middle))));
  const drawn = (i: Island, points: Point[], by = i.by) => points.map(([x, y]): Point => [i.middle[0] + (x - i.middle[0]) * by, i.middle[1] + (y - i.middle[1]) * by]);
  const kept = all.reduce<Island[]>((some, i) => (some.every((o) => far(o.middle, i.middle) > across * ROOM) ? [...some, i] : some), []);
  while (kept.some((i) => !i.done)) for (const i of kept.filter((i) => !i.done)) {
    const by = i.by * 1.03, edge = drawn(i, i.edge, by), near = (o: Island) => far(o.middle, i.middle) < o.reach * o.by + i.reach * by + across * GAP;
    const crowded = () => kept.some((o) => o !== i && near(o) && drawn(o, o.edge).some((q) => edge.some((p) => far(p, q) < across * GAP)));
    if (by * i.reach > across * REACH * Math.sqrt(i.reach / kept[0].reach) || crowded()) i.done = true;
    else i.by = by;
  }
  return kept.map((i) => back(drawn(i, i.points)));
}

/** The hull of some islets, with room round them for the reef. */
function around(rings: Point[][]): Point[] {
  const all = rings.flat(), [x0, y0, x1, y1] = box(all), room = Math.max(x1 - x0, y1 - y0) * 0.08;
  const points = all.flatMap(([x, y]) => Array.from({ length: 16 }, (_, i): Point => [x + room * Math.cos((i * Math.PI) / 8), y + room * Math.sin((i * Math.PI) / 8)]));
  const half = (some: Point[]) => some.reduce<Point[]>((r, p) => {
    const left = ([ax, ay]: Point, [bx, by]: Point) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) > 0;
    while (r.length > 1 && !left(r.at(-2)!, r.at(-1)!)) r.pop();
    r.push(p);
    return r;
  }, []).slice(0, -1);
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const hull = [...half(points), ...half(points.reverse())];
  return [...hull, hull[0]];
}

/** Points about this far apart all along a ring. */
const even = (ring: Point[], gap: number) => thin(ring, gap).flatMap((a, i, all): Point[] => {
  const b = all[(i + 1) % all.length], n = Math.max(1, Math.ceil(far(a, b) / gap));
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
});
/** Leaves out points closer together than this. */
const thin = (ring: Point[], least: number) => ring.reduce<Point[]>((all, p, i) => (all.length && i < ring.length - 1 && far(all.at(-1)!, p) < least ? all : [...all, p]), []);
const box = (ring: Point[]) => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];

/** Sorts islets into those that share a reef. */
function group(islets: Point[][]) {
  const groups: Point[][][] = [], boxes = new Map(islets.map((r) => [r, box(r)]));
  const near = (a: Point[], b: Point[]) => {
    const [ax, ay, ar, at] = boxes.get(a)!, [bx, by, br, bt] = boxes.get(b)!;
    return ax - REEF < br && bx - REEF < ar && ay - REEF < bt && by - REEF < at && a.some((p) => b.some((q) => far(p, q) < REEF));
  };
  for (const islet of islets) {
    const same = groups.filter((g) => g.some((o) => near(o, islet)));
    for (const g of same) groups.splice(groups.indexOf(g), 1);
    groups.push([...same.flat(), islet]);
  }
  return groups;
}

/** The outside of a ring of islets: the islets spread until they join, the lagoon filled, then drawn back in as far. */
function reef(rings: Point[][]): Point[] {
  const all = rings.flat(), x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), long = Math.max(Math.max(...all.map((p) => p[0])) - x0, Math.max(...all.map((p) => p[1])) - y0);
  const spread = long * 0.3, edge = spread * 1.3, n = 120, cell = (long + 2 * edge) / (n - 2);
  const distance = new Float64Array(n * n);
  const segments = rings.map((r) => thin(r, long / 150)).flatMap((r) => r.slice(1).map((b, i) => [r[i], b] as const));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p: Point = [x0 - edge + i * cell, y0 - edge + j * cell];
    distance[j * n + i] = -segments.reduce((d, [a, b]) => Math.min(d, toLine(p, a, b)), Infinity);
  }
  const outer = biggest(contours().size([n, n]).thresholds([-spread])([...distance])[0].coordinates.map((p: Point[][]) => p[0]));
  const back = new Float64Array(n * n), lines = outer.slice(1).map((b, i) => [outer[i], b] as const);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p: Point = [i + 0.5, j + 0.5], d = lines.reduce((d, [a, b]) => Math.min(d, toLine(p, a, b)), Infinity);
    back[j * n + i] = within(p, outer) ? d * cell : -d * cell;
  }
  const drawn = biggest(contours().size([n, n]).thresholds([spread * 0.97])([...back])[0].coordinates.map((p: Point[][]) => p[0]));
  return drawn.map(([i, j]) => [x0 - edge + (i - 0.5) * cell, y0 - edge + (j - 0.5) * cell]);
}
const biggest = (rings: Point[][]) => rings.reduce((a, b) => (size(b) > size(a) ? b : a));
function toLine(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function within([x, y]: Point, ring: Point[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
