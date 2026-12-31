import countries from "world-countries";
import small from "./data/small.json";
import { outlines } from "./scripts/outlines";

/** Countries besides the UN's members: its two observers, Taiwan and Kosovo. */
const ALSO = new Set(["VAT", "PSE", "TWN", "UNK"]);
const continent = (c: any) =>
  c.region === "Antarctic" ? "Antarctica" : c.region !== "Americas" ? c.region : c.subregion === "South America" ? "South America" : "North America";
const places = countries
  .map((c: any) => ({ code: c.cca3, name: c.name.common, continent: continent(c), country: c.unMember || ALSO.has(c.cca3), at: c.latlng }))
  .sort((a, b) => a.name.localeCompare(b.name, "en-AU"));
const n = places.filter((p) => p.country).length;
if (n !== 197) throw new Error(`Expected 197 countries, got ${n}`);
const { rough, coast, close, tiny, levels, shelves } = outlines(places);

const alpha3 = new Map(countries.map((c: any) => [c.cca2, c.cca3]));
alpha3.set("XK", "UNK");
const towns = (await Bun.file("data/towns.tsv").text()).trim().split("\n").map((l) => {
  const [name, cc, ...rest] = l.split("\t");
  const code = alpha3.get(cc);
  if (!code) throw new Error(`No country for ${name}, ${cc}`);
  return [name, code, ...rest].join("\t");
}).join("\n");
const packedTowns = Buffer.from(Bun.gzipSync(Buffer.from(towns), { level: 9 })).toString("base64");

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

const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2212", EXTENDED = "U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF";
const face = async (family: string, file: string, weight: string, range: string) => {
  const font = Buffer.from(await Bun.file(`node_modules/@fontsource${file}-normal.woff2`).arrayBuffer()).toString("base64");
  return `@font-face{font-family:"${family}";font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${font})}`;
};
const fonts = (await Promise.all([
  face("Figtree", "-variable/figtree/files/figtree-latin-wght", "300 900", LATIN),
  face("Figtree", "-variable/figtree/files/figtree-latin-ext-wght", "300 900", EXTENDED),
  face("Josefin Sans", "/josefin-sans/files/josefin-sans-latin-600", "600", LATIN),
  face("Josefin Sans", "/josefin-sans/files/josefin-sans-latin-100", "100", LATIN),
  face("Josefin Sans", "/josefin-sans/files/josefin-sans-latin-ext-100", "100", EXTENDED),
])).join("\n");

const icon = Buffer.from(await Bun.file("src/touch-icon.png").arrayBuffer()).toString("base64");

/** Where maps are synced. `SYNC=ws://localhost:8787/sync` tries it on this computer. */
const sync = process.env.SYNC || "wss://everywhereiglow.app/sync";
/** `tail` is run after the app, for checking it. */
async function page(out: string, example: unknown, tail = "", entry = "src/main.ts") {
  const data = { __PLACES__: places.map(({ at, ...p }) => p), __ZONES__: await Bun.file("data/zones.tsv").text(), __RECORDS__: await Bun.file("data/records.tsv").text(), __EXAMPLE__: example, __SYNC__: sync };
  const r = await Bun.build({ entrypoints: [entry], minify: true, target: "browser", define: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)])) });
  if (!r.success) throw new AggregateError(r.logs);
  const js = (await r.outputs[0].text() + tail).replaceAll("</script", "<\\/script");
  await Bun.write(out, (await Bun.file("src/index.html").text()).replace("/*SYNC*/", sync).replace("/*FONTS*/", fonts).replace("/*ICON*/", icon).replace("/*TOWNS*/", packedTowns).replace("/*OUTLINES*/", JSON.stringify({ rough, coast, close, small, tiny, levels, shelves })).replace("/*APP*/", () => js));
  console.log(out, Math.round(Bun.file(out).size / 1024), "KB");
}
await page("dist/index.html", null);
await page("dist/example.html", exampleLights);
if (process.argv[2] === "store") await page("dist/store.html", (await import("./store/trips")).storeLights, "", "store/app.ts");
else if (process.argv[2]) await page("dist/check.html", null, await Bun.file(process.argv[2]).text());
await Bun.write("dist/404.html", (await Bun.file("src/404.html").text()).replace("/*FONTS*/", (await Promise.all(["100", "600"].map((w) => face("Josefin Sans", `/josefin-sans/files/josefin-sans-latin-${w}`, w, LATIN)))).join("\n")));
await Bun.write("dist/android/index.html", Bun.file("dist/index.html"));
// Everything the web version publishes, and nothing else. Only its page allows Cloudflare Web Analytics, and only to load and report.
let site = await Bun.file("dist/index.html").text();
for (const [rule, extra] of [["script-src 'unsafe-inline'", "https://static.cloudflareinsights.com"], [`connect-src ${sync}`, "https://everywhereiglow.app/cdn-cgi/rum"]]) {
  if (site.split(rule).length !== 2) throw new Error(`The page's content security policy should have "${rule}" once`);
  site = site.replace(rule, () => `${rule} ${extra}`);
}
await Bun.write("dist/site/index.html", site);
for (const f of ["dist/404.html", "src/404.jpg", "src/preview.jpg", "src/favicon.ico"]) await Bun.write(`dist/site/${f.split("/")[1]}`, Bun.file(f));
