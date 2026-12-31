import { geoArea, geoCentroid } from "d3-geo";
import { feature, mergeArcs, neighbors, quantize } from "topojson-client";
import { filter, planarRingArea, presimplify, quantile, simplify } from "topojson-simplify";
import countries from "world-countries";
import atlas from "world-atlas/countries-50m.json";
import detailed from "world-atlas/countries-10m.json";
import { EARTH } from "../src/globe/vector";
import type { Ring } from "../src/outlines";
import { CEDED, cede, pinCorners, shiftCorners, unpackArcs } from "./cede";
import { shelves } from "./shelves";

/** Countries smaller than this many km² are drawn as discs too, and so is any place the atlas leaves out. */
const TINY = 1500;
/** Countries that keep every piece, however small, so that Gaza is never dropped. */
const ENTIRE = new Set(["PSE"]);
/** Tiny countries that stand up out of the land round them, though the atlas may not have them as neighbours. */
const ENCLAVES = new Set(["VAT", "SMR"]);
const BY_NAME: Record<string, string> = { Kosovo: "UNK", Somaliland: "SOM", "Indian Ocean Ter.": "IOA" };
/** Places the atlas cuts out of a country, joined back on so that its land is whole, whoever runs them. */
const WITHIN: Record<string, string> = {
  Baikonur: "KAZ", "USNB Guantanamo Bay": "CUB",
  "N. Cyprus": "CYP", "Cyprus U.N. Buffer Zone": "CYP", Dhekelia: "CYP", Akrotiri: "CYP",
};
/** Places the atlas draws as part of another, by where their pieces are. The list has them elsewhere. */
const APART: Record<string, (lon: number, lat: number) => string | undefined> = {
  FRA: (lon, lat) => (lon < -50 ? (lat > 15.3 ? "GLP" : lat > 10 ? "MTQ" : "GUF") : lon > 50 ? "REU" : lon > 40 ? "MYT" : undefined),
  NLD: (lon) => (lon < -50 ? "BES" : undefined),
  NOR: (lon, lat) => (lat < 0 ? "BVT" : lat > 74 || lon < 0 ? "SJM" : undefined),
  RUS: (lon, lat) => (lon > 32 && lon < 37 && lat > 44 && lat < 46.5 ? "UKR" : undefined),
  IOA: (lon) => (lon > 100 ? "CXR" : "CCK"),
};
const byNumber = new Map(countries.map((c) => [c.ccn3, c.cca3]));

type Place = { code: string; country: boolean; at: [number, number] };
type Tiny = [code: string, lon: number, lat: number, inland: 0 | 1];

/** Every outline the page needs, from Natural Earth. src/outlines.ts reads them. */
export function outlines(places: Place[]) {
  const topo = label(structuredClone(atlas)), weighted = presimplify(topo);
  const rough = quantize(simplify(weighted, quantile(weighted, 0.55)), 1e4);
  const { coast, close, tiny, levels } = cut(places);
  return { rough, coast, close, tiny, levels, shelves: shelves([...rings(coast), ...islands(tiny)], [75, 190, 360]) };
}

/** Gives every shape its three-letter code, with borders as the UN sees them. Each code has one shape. */
function label(topo: any) {
  delete topo.objects.land;
  unpackArcs(topo);
  const shapes = topo.objects.countries.geometries;
  for (const g of shapes) {
    g.id = WITHIN[g.properties.name] ?? BY_NAME[g.properties.name] ?? byNumber.get(g.id) ?? "";
    if (!g.id) console.log("not selectable on the map:", g.properties.name);
    delete g.properties;
  }
  for (const [from, whose] of Object.entries(APART)) {
    const at = shapes.findIndex((g: any) => g.id === from), g = shapes[at], polygons = g.type === "Polygon" ? [g.arcs] : g.arcs;
    const split = Map.groupBy(polygons, (arcs) => whose(...(geoCentroid(feature(topo, { type: "Polygon", arcs } as any) as any))) ?? from);
    shapes.splice(at, 1, ...[...split].map(([id, arcs]) => ({ type: "MultiPolygon", id, arcs })));
  }
  for (const [from, to, line] of CEDED) cede(topo, from, to, line);
  for (const [code, all] of Map.groupBy<string, any>(shapes, (g: any) => g.id)) {
    if (!code || all.length < 2) continue;
    const [whole, ...rest] = all;
    Object.assign(whole, mergeArcs(topo, all));
    for (const g of rest) shapes.splice(shapes.indexOf(g), 1);
  }
  return topo;
}

/**
 * Coasts and borders come from one topology, so they simplify together and always meet. Every country survives: its
 * largest piece is always kept, small ones are simplified less, and the tiniest also get a disc of a visible size.
 */
function cut(places: Place[]) {
  const drawn = label(structuredClone(detailed));
  shiftCorners(drawn);
  let topo: any = presimplify(drawn);
  pinCorners(topo);
  const ring = (arcs: any): number[][] => (feature(topo, { type: "Polygon", arcs: [arcs] } as any) as any).geometry.coordinates[0];
  const kept = new Set<string>(), main = new Map<string, { shape: any; km2: number; flat: number; arcs: string }>();
  for (const g of topo.objects.countries.geometries) for (const [outer] of g.type === "Polygon" ? [g.arcs] : g.arcs) {
    const points = ring(outer), shape: any = { type: "Polygon", coordinates: [points.map(([lon, lat]) => [lon, lat])] }, a = geoArea(shape);
    const km2 = Math.min(a, 4 * Math.PI - a) * EARTH ** 2;
    if (ENTIRE.has(g.id)) kept.add(outer.join());
    if (g.id && km2 > (main.get(g.id)?.km2 ?? 0)) main.set(g.id, { shape, km2, flat: planarRingArea(points as any), arcs: outer.join() });
  }
  for (const m of main.values()) kept.add(m.arcs);
  const entire = topo;
  topo = filter(topo, (arcs: any, hole: boolean) => (!hole && kept.has(arcs.join())) || planarRingArea(ring(arcs) as any) >= 0.5);

  /** How small a corner is worth keeping on each arc: smaller for smaller countries. */
  const shapes = topo.objects.countries.geometries, least = new Map<number, number>();
  for (const g of shapes) {
    const l = Math.min(0.5, (main.get(g.id)?.flat ?? 99) * 0.012);
    for (const a of (g.arcs ?? []).flat(9)) least.set(a < 0 ? ~a : a, Math.min(l, least.get(a < 0 ? ~a : a) ?? 1));
  }
  const reweigh = (by: (i: number) => number) => ({ ...topo, arcs: topo.arcs.map((arc: any[], i: number) => arc.map(([x, y, weight]) => [x, y, (weight * 0.5) / by(i)])) });
  const close = quantize(simplify(reweigh((i) => Math.min(0.12, (least.get(i) ?? 0.5) * 0.05)), 0.5), 1e5);

  // Each level is twice as fine as the last, for zooming in.
  const levels = [1, 2, 3].map((n) => {
    const s = 0.25 ** n;
    let t: any = entire;
    const ringOf = (arcs: any): any => (feature(t, { type: "Polygon", arcs: [arcs] } as any) as any).geometry.coordinates[0];
    t = filter(t, (arcs: any, hole: boolean) => (!hole && kept.has(arcs.join())) || planarRingArea(ringOf(arcs)) >= 0.5 * s);
    const all = t.objects.countries.geometries, small = new Map<number, number>();
    for (const g of all) {
      const l = Math.min(0.5 * s, (main.get(g.id)?.flat ?? 99) * 0.012);
      for (const a of (g.arcs ?? []).flat(9)) small.set(a < 0 ? ~a : a, Math.min(l, small.get(a < 0 ? ~a : a) ?? 1));
    }
    const land = mergeArcs(t, all) as any;
    land.arcs = land.arcs.map((poly: any[]) => poly.filter((arcs, i) => i === 0 || planarRingArea(ringOf(arcs)) > 8 * s));
    t = { ...t, objects: { ...t.objects, land }, arcs: t.arcs.map((arc: any[], i: number) => arc.map(([x, y, weight]) => [x, y, (weight * 0.5) / (small.get(i) ?? 0.5 * s)])) };
    return quantize(simplify(t, 0.5), 1e5);
  });
  const whole = mergeArcs(topo, shapes) as any;
  // Slivers left between disputed borders are not lakes.
  whole.arcs = whole.arcs.map((poly: any[]) => poly.filter((arcs, i) => i === 0 || planarRingArea(ring(arcs) as any) > 8));
  topo.objects.land = whole;
  const coast = quantize(simplify(reweigh((i) => least.get(i) ?? 0.5), 0.5), 1e5);

  const beside = neighbors(shapes);
  const tiny = places.filter((p) => (p.country ? (main.get(p.code)?.km2 ?? 0) <= TINY : !main.has(p.code))).map(({ code, at }): Tiny => {
    const [lon, lat] = main.has(code) ? geoCentroid(main.get(code)!.shape) : [at[1], at[0]], i = shapes.findIndex((g: any) => g.id === code);
    return [code, +lon.toFixed(2), +lat.toFixed(2), ENCLAVES.has(code) || beside[i]?.length ? 1 : 0];
  });
  return { coast, close, tiny, levels };
}

function rings(topo: any): Ring[] {
  const land = feature(topo, topo.objects.land) as any;
  return (land.geometry ?? land.features[0].geometry).coordinates.flat();
}
/** Tiny island countries, as rough circles, so that they have shelves as well. */
const islands = (tiny: Tiny[]) => tiny.filter(([, , , inland]) => !inland).map(([, lon, lat]): Ring => Array.from({ length: 13 }, (_, k) => {
  const a = (k * Math.PI) / 6;
  return [lon + (0.2 * Math.cos(a)) / Math.cos((lat * Math.PI) / 180), lat + 0.2 * Math.sin(a)];
}));
