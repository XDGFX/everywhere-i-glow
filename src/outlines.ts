import { geoArea, geoCentroid, geoCircle, geoContains, geoDistance } from "d3-geo";
import { feature, mesh } from "topojson-client";

export type Ring = [number, number][];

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

/** Outlines by country. A few countries are drawn in two pieces that share a code, such as Somalia and Somaliland. */
function byCode(topo: any) {
  const all = new Map<string, any>();
  for (const f of (feature(topo, topo.objects.countries) as any).features) {
    if (!f.id || !f.geometry) continue;
    const had = all.get(f.id);
    all.set(f.id, had ? { ...had, geometry: { type: "MultiPolygon", coordinates: [...partsOf(had), ...partsOf(f)] } } : f);
  }
  return all;
}
/** For adding up land, and for finding what is near. */
export const rough = later(() => byCode(made.rough));
/** As cut on the globe. */
export const coast = byCode(made.coast);
/** For a country on its own. */
const close = later(() => byCode(made.close));
const redrawn = new Map(Object.entries(made.small).map(([id, coordinates]) => [id, { type: "Feature", id, geometry: { type: "MultiPolygon", coordinates } } as any]));
/** Quick to draw, but with all the islands of a small country. */
export const sketch = (code: string) => redrawn.get(code) ?? coast.get(code) ?? rough().get(code);
/** For working out how much of a country is lit. */
export const measured = (code: string) => redrawn.get(code) ?? rough().get(code) ?? coast.get(code);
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

export const world = later(() => [...rough().values()].reduce((n, f) => n + geoArea(f), 0));

export const TINY = new Map(made.tiny.map(([code, lon, lat, inland]) => [code, { code, lon, lat, inland: inland === 1 }]));
export type Tiny = NonNullable<ReturnType<typeof TINY.get>>;
/** A tiny country is drawn as a disc big enough to see. */
export const disc = (t: Tiny) => geoCircle().center([t.lon, t.lat]).radius((t.inland ? 27 : 22) / 111.2)();
/** Everything that draws a country on the globe. */
export const drawnAs = (code: string): any[] => [coast.get(code), TINY.has(code) && disc(TINY.get(code)!)].filter(Boolean);
export const drawn = [...new Set([...coast.keys(), ...TINY.keys()])];
export const middleOf = (code: string) => geoCentroid(drawnAs(code)[0]);

export const land = together((feature(made.coast, made.coast.objects.land) as any).geometry, ...[...TINY.values()].map(disc));
/** Borders on land. A tiny country's disc stands in for its own. */
export const borders = mesh(made.coast, made.coast.objects.countries, (a: any, b: any) => a !== b && a.id !== b.id && !TINY.has(a.id) && !TINY.has(b.id));
/** The discs that stand up out of the land round them. */
export const studs = together(...[...TINY.values()].filter((t) => t.inland).map(disc));
export const shelves = made.shelves;
