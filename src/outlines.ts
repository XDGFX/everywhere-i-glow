import { geoArea, geoCentroid, geoCircle, geoContains, geoDistance } from "d3-geo";
import { feature } from "topojson-client";

type Point = [number, number];
export type Ring = Point[];

type Outlines = {
  // Made by scripts/outlines.ts, from roughest to finest.
  rough: any;
  coast: any;
  close: any;
  /** Better outlines of small places, by country. Made by scripts/small.ts. */
  small: Record<string, Ring[][]>;
  /** Countries too small to see: code, lon, lat, and 1 if it borders another country. */
  tiny: [string, number, number, 0 | 1][];
  /** Rings round every coast at set distances out to sea, nearest first. */
  shelves: Ring[][];
  /** Finer outlines for closer in, each twice as fine as the last. */
  levels: any[];
};
const made: Outlines = JSON.parse(document.querySelector("#outlines")!.textContent!);
/** Leaves something until it is first asked for. */
function later<T>(make: () => T) {
  let it: T | undefined;
  return () => (it ??= make());
}

export const partsOf = (f: any): Ring[][] => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates);
export const polygon = (rings: Ring[]): any => ({ type: "Polygon", coordinates: rings });
const together = (...geometries: any[]): any => ({ type: "GeometryCollection", geometries });

/** Outlines by country. */
function byCode(topo: any) {
  return new Map<string, any>((feature(topo, topo.objects.countries) as any).features.filter((f: any) => f.id && f.geometry).map((f: any) => [f.id, f]));
}
/** For finding what is near. */
export const rough = later(() => byCode(made.rough));
/** As cut on the globe. */
export const coast = byCode(made.coast);
/** For a country on its own. */
const close = later(() => byCode(made.close));
const redrawn = new Map(Object.entries(made.small).map(([id, coordinates]) => [id, { type: "Feature", id, geometry: { type: "MultiPolygon", coordinates } } as any]));
/** Quick to draw, but with all the islands of a small country. */
export const sketch = (code: string) => redrawn.get(code) ?? coast.get(code) ?? rough().get(code);
/** The finest outline there is. */
export const closest = (code: string) => redrawn.get(code) ?? close().get(code) ?? coast.get(code) ?? rough().get(code);
const size = (r: Ring[]) => {
  const a = geoArea(polygon(r));
  return Math.min(a, 4 * Math.PI - a);
};
const offshore = (r: Ring[], at: [number, number]) => (geoContains(polygon(r), at) ? 0 : r[0].reduce((d, c) => Math.min(d, geoDistance(c, at)), Infinity));
/** The piece of a country that a place is on, or nearest to. */
const pieceAt = (parts: Ring[][], at: [number, number]) => parts.map((r) => ({ r, d: offshore(r, at) })).reduce((a, b) => (b.d < a.d ? b : a)).r;
/** The pieces of a country to show together: all but its far-flung scraps. */
export function inView(parts: Ring[][], scrap: number): Ring[][] {
  const sizes = parts.map(size), most = Math.max(...sizes), main = parts[sizes.indexOf(most)], centre = geoCentroid(polygon(main));
  return parts.filter((r, i) => r === main || (sizes[i] > most * scrap && geoDistance(r[0][0], centre) < 1.05));
}
const spots = new Map<string, [number, number]>();
/** Where to show a town on its country's finest outline. Towns are only placed to a km or so, which can be out at sea on a tiny island. */
export function ashore(code: string, at: [number, number]): [number, number] {
  if (!redrawn.has(code)) return at;
  const key = `${code},${at}`, known = spots.get(key);
  if (known) return known;
  const piece = pieceAt(partsOf(closest(code)), at);
  let near = offshore(piece, at), spot = at;
  if (near) {
    const [x, y] = geoCentroid(polygon(piece));
    near = Infinity;
    for (const c of piece[0]) {
      const d = geoDistance(c, at);
      if (d < near) [near, spot] = [d, [c[0] + (x - c[0]) * 0.2, c[1] + (y - c[1]) * 0.2]];
    }
  }
  spots.set(key, spot);
  return spot;
}

export const TINY = new Map(made.tiny.map(([code, lon, lat, inland]) => [code, { code, lon, lat, inland: inland === 1 }]));
export type Tiny = NonNullable<ReturnType<typeof TINY.get>>;
/** A tiny country is drawn as a disc big enough to see. */
export const disc = (t: Tiny) => geoCircle().center([t.lon, t.lat]).radius((t.inland ? 27 : 22) / 111.2)();
/** Everything that draws a country on the globe. */
export const drawnAs = (code: string): any[] => [coast.get(code), TINY.has(code) && disc(TINY.get(code)!)].filter(Boolean);
export const drawn = [...new Set([...coast.keys(), ...TINY.keys()])];
export const middleOf = (code: string) => geoCentroid(drawnAs(code)[0]);

export const land = together((feature(made.coast, made.coast.objects.land) as any).geometry, ...[...TINY.values()].map(disc));
export const shelves = made.shelves;
type Slide = { fine: Ring; coarse: Ring };
/** Every line of a level, each point with where it would lie on the level before, which keeps only some of the same points. */
function* slides(level: number): Generator<void, Slide[]> {
  const from = made.levels[level - 1], to = level > 1 ? made.levels[level - 2] : made.coast, line = (t: any, i: number): Ring => (feature(t, { type: "LineString", arcs: [i] } as any) as any).geometry.coordinates;
  const CELL = 0.01, NEAR = 0.006, key = (a: number, b: number) => a * 1e5 + b, kept = new Map<number, Ring>(), out: Slide[] = [];
  let n = 0;
  for (let i = 0; i < to.arcs.length; i++) {
    for (const at of line(to, i)) {
      const cell = key(Math.round(at[0] / CELL), Math.round(at[1] / CELL)), had = kept.get(cell);
      if (had) had.push(at);
      else kept.set(cell, [at]);
    }
    if (++n % 200 === 0) yield;
  }
  const find = ([x, y]: [number, number]) => {
    const a = Math.round(x / CELL), b = Math.round(y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const at of kept.get(key(a + i, b + j)) ?? []) if (Math.abs(at[0] - x) < NEAR && Math.abs(at[1] - y) < NEAR) return at;
  };
  for (let i = 0; i < from.arcs.length; i++) {
    const fine = line(from, i), found = fine.map(find), coarse: Ring = fine.map((p) => [...p]);
    let last = -1;
    found.forEach((at, k) => {
      if (!at) return;
      if (last >= 0 && k > last + 1) {
        const step = [0];
        for (let j = last + 1; j <= k; j++) step.push(step.at(-1)! + Math.hypot(fine[j][0] - fine[j - 1][0], fine[j][1] - fine[j - 1][1]));
        const [ax, ay] = fine[last], [bx, by] = fine[k];
        for (let j = last + 1; j < k; j++) {
          const t = step[j - last] / step.at(-1)!;
          coarse[j] = [ax + (bx - ax) * t, ay + (by - ay) * t];
        }
      }
      last = k;
    });
    // What the level before leaves out grows from a point.
    if (!found.some(Boolean)) {
      const mid = [0, 1].map((k) => fine.reduce((sum, at) => sum + at[k], 0) / fine.length);
      coarse.forEach((at) => ([at[0], at[1]] = mid));
    }
    out.push({ fine, coarse });
    if (++n % 60 === 0) yield;
  }
  return out;
}
/** Lays a ring's points evenly round a circle, from the nearest place on it, for one to slide into the other. */
function round(ring: Ring, circle: Ring) {
  const far = ring.map((q, i) => (i ? Math.hypot(q[0] - ring[i - 1][0], q[1] - ring[i - 1][1]) : 0)), all = far.reduce((a, b) => a + b), fine: Ring = [ring[0]], share = [0], n = circle.length - 1;
  let gone = 0;
  for (let i = 1; i < ring.length; i++) {
    const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]], parts = Math.max(1, Math.ceil((far[i] / all) * 90));
    for (let k = 1; k <= parts; k++) {
      fine.push([ax + ((bx - ax) * k) / parts, ay + ((by - ay) * k) / parts]);
      share.push((gone + (far[i] * k) / parts) / all);
    }
    gone += far[i];
  }
  const start = circle.reduce((best, q, i) => (geoDistance(q, ring[0]) < geoDistance(circle[best], ring[0]) ? i : best), 0);
  const coarse = share.map((t): [number, number] => {
    const at = start + t * n, i = Math.floor(at) % n, k = at % 1, [a, b] = [circle[i], circle[i + 1]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  });
  return { fine, coarse };
}
type Cutout = { code: string; disc: boolean; stud: boolean; rings: Slide[] };
/** How big a tiny country's disc is at each level, next to its size on the whole map. */
const DISCS = [1, 0.65, 0.35, 0.15];
/** How wide a tiny country's dot is at a level, in degrees from its middle. There is none once its own outline is bigger. */
function dot(t: Tiny, level: number) {
  const wide = ((t.inland ? 27 : 22) / 111.2) * DISCS[level];
  if (!level) return wide;
  const topo = made.levels[level - 1], g = topo.objects.countries.geometries.find((q: any) => q.id === t.code && q.arcs), own = !t.inland && redrawn.has(t.code) ? redrawn.get(t.code) : g && feature(topo, g);
  return own && Math.max(...partsOf(own).map((piece) => geoArea(polygon(piece)))) > Math.PI * ((wide * Math.PI) / 180) ** 2 ? 0 : wide;
}
/** A line, with which country lies to its left and right. Interiors are to the right of a ring. */
type Edge = Slide & { left: string | null; right: string | null };
/** Every piece of land of a level, by country, and every line once. Each point comes with where it would lie on the level before. */
export function* cutouts(level: number): Generator<void, { land: Cutout[]; edges: Edge[] }> {
  const lines = yield* slides(level), out: Cutout[] = [], own = (t: Tiny) => !t.inland && redrawn.has(t.code), edges = lines.map((l): Edge => ({ ...l, left: null, right: null }));
  for (const g of made.levels[level - 1].objects.countries.geometries) {
    const code = g.id ?? "", tiny = TINY.get(code);
    if (!g.arcs || (tiny && own(tiny))) continue;
    for (const a of (g.arcs as any[]).flat(9)) edges[a < 0 ? ~a : a][a < 0 ? "left" : "right"] = code;
    const rings = (g.type === "Polygon" ? g.arcs : g.arcs.flat()).map((arcs: number[]) => {
      const join = (k: "fine" | "coarse") => arcs.flatMap((a, i) => (a < 0 ? [...lines[~a][k]].reverse() : lines[a][k]).slice(i ? 1 : 0));
      return { fine: join("fine"), coarse: join("coarse") };
    });
    out.push({ code, disc: false, stud: false, rings });
  }
  yield;
  for (const t of TINY.values()) {
    if (own(t)) out.push({ code: t.code, disc: false, stud: false, rings: partsOf(redrawn.get(t.code)).flat().map((r) => ({ fine: r, coarse: r })) });
    const sizes = [level, level - 1].map((l) => dot(t, l)), [fine, coarse] = sizes.map((r) => geoCircle().center([t.lon, t.lat]).radius(r)().coordinates[0] as Ring);
    // Inland, the dot stretches into the outline instead, and stays as tall.
    const own_ = t.inland && !sizes[0] ? out.find((c) => c.code === t.code && !c.disc)?.rings : undefined;
    if (own_) {
      const ring = own_.reduce((most, r) => (r.fine.length > most.fine.length ? r : most));
      out.push({ code: t.code, disc: true, stud: true, rings: [sizes[1] ? round(ring.fine, coarse) : ring] });
    } else if (sizes.some(Boolean)) out.push({ code: t.code, disc: true, stud: t.inland, rings: [{ fine, coarse }] });
  }
  return { land: out, edges: edges.filter((l) => l.left !== null || l.right !== null) };
}
/** Every ring of some outlines. */
const plots = (all: Map<string, any>): Plot[] => [...all].flatMap(([code, f]) => partsOf(f).flat().map((ring) => {
  let [w, e, s, n, over] = [180, -180, 90, -90, false];
  for (const [i, [x, y]] of ring.entries()) {
    [w, e, s, n] = [Math.min(w, x), Math.max(e, x), Math.min(s, y), Math.max(n, y)];
    if (i && Math.abs(x - ring[i - 1][0]) > 180) over = !over;
  }
  // One that goes over the map's edge an odd number of times goes right round the south pole.
  if (over) s = -90;
  const rows: Ring[] = Array.from({ length: Math.floor(n - s) + 1 }, () => []), side = (a: Point, b: Point) => {
    for (let row = Math.floor(Math.min(a[1], b[1]) - s); row <= Math.floor(Math.max(a[1], b[1]) - s); row++) rows[row].push(a, b);
  };
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]], jump = b[0] - a[0];
    if (Math.abs(jump) <= 180) side(a, b);
    else {
      // It leaves by one edge of the map and comes back by the other, so each half is closed off down the edge.
      const edge = jump < 0 ? 180 : -180, far = b[0] + 2 * edge - a[0], y = a[1] + (far ? ((b[1] - a[1]) * (edge - a[0])) / far : 0);
      side(a, [edge, y]);
      side([-edge, y], b);
      side([180, y], [180, s]);
    }
  }
  return { code, rows, w, e, s, n };
}));
/** A ring of a country's outline and the box it fills, with its sides sorted into rows a degree high so that few need looking at. */
type Plot = { code: string; rows: Ring[]; w: number; e: number; s: number; n: number };
/** Whose land is where, as it looks from far off and from close in. */
export const far = later(() => plots(coast)), near = later(() => {
  const topo = made.levels.at(-1), all = byCode(topo), nobodys = (feature(topo, topo.objects.countries) as any).features.filter((f: any) => !f.id && f.geometry);
  for (const t of TINY.values()) if (!t.inland && redrawn.has(t.code)) all.set(t.code, redrawn.get(t.code));
  return [...plots(all), ...nobodys.flatMap((f: any) => plots(new Map([["", f]])))];
});
/** Whether a place is inside a shape, from its sides as pairs of ends. */
function inside(sides: Ring, x: number, y: number) {
  let on = false;
  for (let i = 0; i < sides.length; i += 2) {
    const [ax, ay] = sides[i], [bx, by] = sides[i + 1];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}
/** The country a place is in. `but` is one to look past. */
export function owner(x: number, y: number, all: Plot[], but?: string) {
  // The smallest, as some lie wholly inside another that has no hole for them.
  const held = new Map<string, number>();
  for (const { code, rows, w, e, s, n } of all) {
    if (code === but || x < w || x > e || y < s || y > n || !inside(rows[Math.floor(y - s)], x, y)) continue;
    if (held.has(code)) held.delete(code);
    else held.set(code, (e - w) * (n - s));
  }
  return [...held].reduce<[string, number] | undefined>((least, q) => (least && least[1] <= q[1] ? least : q), undefined)?.[0];
}
