import countries from "world-countries";
import atlas from "world-atlas/countries-50m.json";
import land from "world-atlas/land-10m.json";
import { presimplify, quantile, simplify } from "topojson-simplify";
import { feature, quantize } from "topojson-client";
import { geoCentroid } from "d3-geo";

const OBSERVERS = new Set(["VAT", "PSE"]);
const continent = (c: any) =>
  c.region !== "Americas" ? c.region : c.subregion === "South America" ? "South America" : "North America";
const places = countries
  .map((c: any) => ({ code: c.cca3, name: c.name.common, continent: continent(c), country: c.unMember || OBSERVERS.has(c.cca3), at: c.latlng }))
  .sort((a, b) => a.name.localeCompare(b.name, "en-AU"));
const n = places.filter((p) => p.country).length;
if (n !== 195) throw new Error(`Expected 195 UN members and observers, got ${n}`);

const byNumber = new Map(countries.map((c: any) => [c.ccn3, c.cca3]));
const BY_NAME: Record<string, string> = { Kosovo: "UNK", Somaliland: "SOM", "N. Cyprus": "CYP" };
const topo: any = structuredClone(atlas);
delete topo.objects.land;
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

const weighted = presimplify(topo);
const small = quantize(simplify(weighted, quantile(weighted, 0.55)), 1e4);
const rough = quantize(simplify(weighted, quantile(weighted, 0.87)), 1e4);

const fineLand = presimplify(land as any);

const example = { version: 1, countsFrom: 2, places: {
  AUS: { level: 4 }, NZL: { level: 3 }, USA: { level: 2, faint: true, years: "Age 2", note: "One city" }, GBR: { level: 3 }, FRA: { level: 2 },
  ITA: { level: 3 }, DEU: { level: 2 }, JPN: { level: 3 }, SGP: { level: 0 }, ARE: { level: 0 }, IDN: { level: 2 }, VAT: { level: 1 }, CHE: { level: 1 }, HKG: { level: 2 }, CAN: { level: 2, faint: true } } };

const alpha3 = new Map(countries.map((c: any) => [c.cca2, c.cca3]));
alpha3.set("XK", "UNK");
const cities = (await Bun.file("data/cities.tsv").text()).trim().split("\n").flatMap((l) => {
  const [name, cc, lat, lon] = l.split("\t");
  const code = alpha3.get(cc);
  return code ? [[name, code, (+lat).toFixed(2), (+lon).toFixed(2)].join("\t")] : [];
}).join("\n");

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

type Page = { out: string; html: string; entry: string; example: unknown; embed?: string; tail?: string; coast?: unknown };
async function page({ out, html, entry, example, embed = "", tail = "", coast = null }: Page) {
  const r = await Bun.build({ entrypoints: [entry], minify: true, target: "browser", define: {
    __PLACES__: JSON.stringify(places), __TOPO__: JSON.stringify(small), __COAST__: JSON.stringify(coast), __RELIEF__: JSON.stringify(coast ? Buffer.from(await Bun.file("data/relief.webp").arrayBuffer()).toString("base64") : ""), __ROADS__: JSON.stringify(coast ? Buffer.from(await Bun.file("data/roads.bin").arrayBuffer()).toString("base64") : ""), __TOPO_LOW__: JSON.stringify(rough), __CITIES__: JSON.stringify(cities), __EXAMPLE__: JSON.stringify(example) } });
  if (!r.success) throw new AggregateError(r.logs);
  const js = (await r.outputs[0].text() + tail).replaceAll("</script", "<\\/script");
  await Bun.write(out, (await Bun.file(html).text()).replace("/*APP*/", () => js).replace("/*EMBED*/", embed));
  console.log(out, Math.round(Bun.file(out).size / 1024), "KB");
}
const app = { html: "src/index.html", entry: "src/app.ts" };
const embed = "body{background:none}main{padding:0 8px}";
await page({ ...app, out: "dist/index.html", example: null });
await page({ ...app, out: "dist/example.html", example: exampleLights, embed });
await page({ html: "src/prototype/index.html", entry: "src/prototype/main.ts", out: "dist/prototype.html", example: null });
await page({ html: "src/prototype/live.html", entry: "src/prototype/live.ts", out: "dist/live.html", example: null, coast: quantize(simplify(fineLand, quantile(fineLand, 0.35)), 4e4) });
if (process.argv[2]) await page({ ...app, out: "dist/check.html", example: null, tail: await Bun.file(process.argv[2]).text() });
await Bun.write("dist/android/index.html", Bun.file("dist/live.html"));
