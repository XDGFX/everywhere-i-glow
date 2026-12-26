import countries from "world-countries";
import atlas from "world-atlas/countries-50m.json";
import atlasFine from "world-atlas/countries-10m.json";
import { filter, planarRingArea, presimplify, quantile, simplify } from "topojson-simplify";
import { feature, mergeArcs, neighbors, quantize } from "topojson-client";
import { shelves } from "./src/prototype/shelves";
import { geoArea, geoCentroid } from "d3-geo";

const OBSERVERS = new Set(["VAT", "PSE"]);
const continent = (c: any) =>
  c.region === "Antarctic" ? "Antarctica" : c.region !== "Americas" ? c.region : c.subregion === "South America" ? "South America" : "North America";
const places = countries
  .map((c: any) => ({ code: c.cca3, name: c.name.common, continent: continent(c), country: c.unMember || OBSERVERS.has(c.cca3), at: c.latlng }))
  .sort((a, b) => a.name.localeCompare(b.name, "en-AU"));
const n = places.filter((p) => p.country).length;
if (n !== 195) throw new Error(`Expected 195 UN members and observers, got ${n}`);

const byNumber = new Map(countries.map((c: any) => [c.ccn3, c.cca3]));
const BY_NAME: Record<string, string> = { Kosovo: "UNK", Somaliland: "SOM", "N. Cyprus": "CYP" };
function label(topo: any) {
for (const g of topo.objects.countries.geometries) {
  const name = g.properties.name;
  g.id = BY_NAME[name] ?? byNumber.get(g.id) ?? "";
  if (!g.id) console.log("not selectable on the map:", name);
  delete g.properties;
}
// The atlas draws France's overseas departments as part of France; the list has them as separate places.
const fra = topo.objects.countries.geometries.find((g: any) => g.id === "FRA");
const overseas = ([lon, lat]: [number, number]) =>
  lon < -50 ? (lat > 15.3 ? "GLP" : lat > 10 ? "MTQ" : "GUF") : lon > 50 ? "REU" : lon > 40 ? "MYT" : "FRA";
const split: Record<string, any[]> = {};
for (const arcs of fra.arcs) {
  const c = geoCentroid(feature(topo, { type: "Polygon", arcs } as any) as any) as [number, number];
  const code = overseas(c);
  (split[code] ??= []).push(arcs);
}
topo.objects.countries.geometries.splice(topo.objects.countries.geometries.indexOf(fra), 1,
  ...Object.entries(split).map(([id, arcs]) => ({ type: "MultiPolygon", id, arcs })));
console.log("France split into", Object.keys(split).join(", "));
return topo;
}
const topo = label(structuredClone(atlas));
delete topo.objects.land;

const weighted = presimplify(topo);
const small = quantize(simplify(weighted, quantile(weighted, 0.55)), 1e4);
const rough = quantize(simplify(weighted, quantile(weighted, 0.87)), 1e4);

// Coast and borders come from one topology, so they simplify together and always meet. Every country survives:
// its largest piece is always kept, small ones are simplified less, and the tiniest also get a disc of a visible size.
const { fine, close, dots } = (() => {
  let t: any = presimplify(label(structuredClone(atlasFine)));
  const main = new Map<string, { ring: any; km2: number; deg: number; arcs: string }>(), coords = (arcs: any): any => (feature(t, { type: "Polygon", arcs: [arcs] } as any) as any).geometry.coordinates[0];
  for (const g of t.objects.countries.geometries) for (const poly of g.type === "Polygon" ? [g.arcs] : g.arcs) {
    const ring = coords(poly[0]), a = geoArea({ type: "Polygon", coordinates: [ring.map((c: any) => [c[0], c[1]])] } as any), km2 = Math.min(a, 4 * Math.PI - a) * 6371 ** 2; if (km2 > (main.get(g.id)?.km2 ?? 0)) main.set(g.id, { ring, km2, deg: planarRingArea(ring), arcs: poly[0].join() });
  }
  const keep = new Set([...main.values()].map((m) => m.arcs));
  delete t.objects.land;
  t = filter(t, (arcs: any, hole: boolean) => (!hole && keep.has(arcs.join())) || planarRingArea(coords(arcs)) >= 0.5);
  const geoms = t.objects.countries.geometries, limit = new Map<number, number>();
  for (const g of geoms) { const l = Math.min(0.5, (main.get(g.id)?.deg ?? 99) * 0.012); for (const a of (g.arcs ?? []).flat(9)) { const i = a < 0 ? ~a : a; limit.set(i, Math.min(l, limit.get(i) ?? 1)); } }
  // The same outlines with several times the detail, for a country shown on its own.
  const near = { ...t, arcs: t.arcs.map((a: any[], i: number) => a.map((pt) => [pt[0], pt[1], (pt[2] * 0.5) / Math.min(0.12, (limit.get(i) ?? 0.5) * 0.05)])) }, close: any = quantize(simplify(near, 0.5), 1e5);
  for (const [i, l] of limit) for (const pt of t.arcs[i]) pt[2] *= 0.5 / l;
  t.objects.land = mergeArcs(t, geoms);
  // Slivers left between disputed borders are not lakes.
  t.objects.land.arcs = t.objects.land.arcs.map((poly: any) => poly.filter((arcs: any, i: number) => !i || planarRingArea(coords(arcs)) > 8));
  const next = neighbors(geoms), listed = new Set(places.filter((x) => x.country).map((x) => x.code)), at = new Map(places.map((x) => [x.code, x.at]));
  const dots = [...listed].flatMap((code) => {
    const m = main.get(code), shape: any = m && { type: "Polygon", coordinates: [m.ring.map((c: any) => [c[0], c[1]])] }, km2 = m?.km2 ?? 0;
    if (km2 > 1500) return [];
    const [lon, lat] = shape ? geoCentroid(shape) : [at.get(code)![1], at.get(code)![0]], i = geoms.findIndex((g: any) => g.id === code);
    return [[code, +lon.toFixed(2), +lat.toFixed(2), code === "VAT" || code === "SMR" || (i >= 0 && next[i].length > 0) ? 1 : 0]];
  });
  console.log("discs for", dots.length, "tiny countries:", dots.map((d) => d[0] + (d[3] ? "*" : "")).join(" "));
  return { fine: t, close, dots };
})();

const cut: any = quantize(simplify(fine, 0.5), 1e5);
console.log("close outlines", Math.round(JSON.stringify(close).length / 1024), "KB");
const steps = (() => {
  const g: any = (feature(cut, cut.objects.land) as any), geo = g.geometry ?? g.features[0].geometry, rings = geo.coordinates.flat() as [number, number][][];
  const islands = dots.filter((d) => !d[3]).map(([, lon, lat]) => Array.from({ length: 13 }, (_, k) => [(lon as number) + (0.2 * Math.cos((k * Math.PI) / 6)) / Math.cos(((lat as number) * Math.PI) / 180), (lat as number) + 0.2 * Math.sin((k * Math.PI) / 6)] as [number, number]));
  const t = performance.now(), out = shelves([...rings, ...islands], [75, 190, 360]);
  console.log("shelves", out.map((s) => s.length).join(" "), "in", Math.round(performance.now() - t), "ms");
  return out;
})();

const example = { version: 1, countsFrom: 2, places: {
  AUS: { level: 4 }, NZL: { level: 3 }, USA: { level: 2, faint: true, years: "Age 2", note: "One city" }, GBR: { level: 3 }, FRA: { level: 2 },
  ITA: { level: 3 }, DEU: { level: 2 }, JPN: { level: 3 }, SGP: { level: 0 }, ARE: { level: 0 }, IDN: { level: 2 }, VAT: { level: 1 }, CHE: { level: 1 }, HKG: { level: 2 }, CAN: { level: 2, faint: true } } };

const alpha3 = new Map(countries.map((c: any) => [c.cca2, c.cca3]));
alpha3.set("XK", "UNK");
const towns = (await Promise.all(["data/cities.tsv", "data/antarctica.tsv"].map((f) => Bun.file(f).text()))).join("\n").trim().split("\n").filter(Boolean).flatMap((l) => {
  const [name, cc, lat, lon] = l.split("\t");
  const code = alpha3.get(cc);
  return code ? [[name, code, (+lat).toFixed(2), (+lon).toFixed(2)].join("\t")] : [];
});
// Somewhere without a town can still be lit, by its own name.
const named = new Set(towns.map((t) => t.split("\t")[1])), cities = [...towns, ...places.filter((p) => !named.has(p.code)).map((p) => [p.name, p.code, ...p.at].join("\t"))].join("\n");

const at = (name: string, country: string, lat: number, lon: number, stay: number, faint = false) =>
  ({ id: name, name, country, lat, lon, stay, ...(faint && { faint }) });
// Made-up trips for the demo page.
const exampleLights = [
  at("Sydney", "AUS", -33.87, 151.21, 5), at("Melbourne", "AUS", -37.81, 144.96, 3), at("Perth", "AUS", -31.95, 115.86, 2), at("Cairns", "AUS", -16.92, 145.77, 2),
  at("Queenstown", "NZL", -45.03, 168.66, 3), at("Chicago", "USA", 41.88, -87.63, 2, true),
  at("Tokyo", "JPN", 35.69, 139.69, 3), at("Kyoto", "JPN", 35.01, 135.77, 2), at("Sapporo", "JPN", 43.06, 141.35, 2),
  at("London", "GBR", 51.51, -0.13, 4), at("Edinburgh", "GBR", 55.95, -3.19, 2), at("Paris", "FRA", 48.85, 2.35, 2), at("Geneva", "CHE", 46.2, 6.15, 1),
  at("Rome", "ITA", 41.89, 12.51, 2), at("Berlin", "DEU", 52.52, 13.41, 2), at("Denpasar", "IDN", -8.65, 115.22, 3),
  at("Singapore", "SGP", 1.29, 103.85, 0), at("Dubai", "ARE", 25.07, 55.17, 0),
];

const face = async (family: string, file: string, weight: string, range: string) => `@font-face{font-family:"${family}";font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${Buffer.from(await Bun.file(`node_modules/${file}.woff2`).arrayBuffer()).toString("base64")})}`;
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2212", EXT = "U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF";
const fonts = (await Promise.all([
  face("Figtree", "@fontsource-variable/figtree/files/figtree-latin-wght-normal", "300 900", LATIN), face("Figtree", "@fontsource-variable/figtree/files/figtree-latin-ext-wght-normal", "300 900", EXT),
  face("Josefin Sans", "@fontsource/josefin-sans/files/josefin-sans-latin-600-normal", "600", LATIN), face("Josefin Sans", "@fontsource/josefin-sans/files/josefin-sans-latin-100-normal", "100", LATIN), face("Josefin Sans", "@fontsource/josefin-sans/files/josefin-sans-latin-ext-100-normal", "100", EXT),
])).join("");

type Page = { out: string; html: string; entry: string; example: unknown; embed?: string; tail?: string; coast?: unknown };
async function page({ out, html, entry, example, embed = "", tail = "", coast = null }: Page) {
  const r = await Bun.build({ entrypoints: [entry], minify: true, target: "browser", define: {
    __PLACES__: JSON.stringify(places), __TOPO__: JSON.stringify(small), __COAST__: JSON.stringify(coast), __CLOSE__: JSON.stringify(coast ? close : null), __STEPS__: JSON.stringify(coast ? steps : null), __DOTS__: JSON.stringify(coast ? dots : []), __TOPO_LOW__: JSON.stringify(rough), __CITIES__: JSON.stringify(cities), __EXAMPLE__: JSON.stringify(example) } });
  if (!r.success) throw new AggregateError(r.logs);
  const js = (await r.outputs[0].text() + tail).replaceAll("</script", "<\\/script");
  await Bun.write(out, (await Bun.file(html).text()).replace("/*APP*/", () => js).replace("/*EMBED*/", embed).replace("/*FONTS*/", fonts));
  console.log(out, Math.round(Bun.file(out).size / 1024), "KB");
}
const app = { html: "src/index.html", entry: "src/app.ts" };
const embed = "body{background:none}main{padding:0 8px}";
await page({ ...app, out: "dist/index.html", example: null });
await page({ ...app, out: "dist/example.html", example: exampleLights, embed });
await page({ html: "src/prototype/index.html", entry: "src/prototype/main.ts", out: "dist/prototype.html", example: null });
await page({ html: "src/prototype/live.html", entry: "src/prototype/live.ts", out: "dist/live.html", example: null, coast: cut });
if (process.argv[2]) await page({ ...app, out: "dist/check.html", example: null, tail: await Bun.file(process.argv[2]).text() });
await Bun.write("dist/android/index.html", Bun.file("dist/live.html"));
