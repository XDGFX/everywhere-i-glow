import { contours } from "d3-contour";
import { geoAzimuthalEqualArea, geoCentroid } from "d3-geo";
import { EARTH } from "../src/globe/vector";
import type { Ring } from "../src/outlines";

type Point = [number, number];
/** Islets with gaps smaller than this share a reef, in km. */
const REEF = 7;
/** Atolls with less land than this share of the biggest one's are left out. */
const LEAST = 0.01;
/** A reef with less of its inside dry than this is an atoll, and cut round the outside. */
const DRY = 0.6;

export const size = (ring: Point[]) => Math.abs(ring.reduce((n, [x, y], i) => n + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2;
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Cuts each atoll round the outside of its reef, lagoon and all, as its dry land is only slivers. */
export function atolls(islets: Ring[]): Ring[] {
  const middle = geoCentroid({ type: "MultiPoint", coordinates: islets.map((r) => r[0]) } as any);
  const flat = geoAzimuthalEqualArea().rotate([-middle[0], -middle[1]]).scale(EARTH).translate([0, 0]);
  const land = (rings: Point[][]) => rings.reduce((n, r) => n + size(r), 0);
  const reefs = group(islets.map((r) => thin(r.map((c) => flat(c) as Point), 0.1))).sort((a, b) => land(b) - land(a));
  return reefs.filter((r) => land(r) > land(reefs[0]) * LEAST).map((rings) => {
    const rim = reef(rings);
    return (land(rings) > size(rim) * DRY ? biggest(rings) : rim).map((p) => flat.invert!(p) as Point);
  });
}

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
