/**
 * Rebuilds data/records.tsv: each country's average temperature (°C), rain (mm a year), highest point (m), people and area (km²).
 *
 *   bun scripts/records.ts <folder>
 *
 * The folder holds GeoNames' countryInfo.txt, and
 * - tas.json and pr.json from https://cckpapi.worldbank.org/cckp/v1/cru-x0.5_climatology_{tas,pr}_climatology_annual_1991-2020_mean_historical_cru_ts4.08_mean/all_countries?_format=json
 * - peaks.csv from https://query.wikidata.org: ?iso ?peakLabel ?m ?rank, for each country's highest point (P610) and its elevation (P2044)
 */
import countries from "world-countries";

const folder = process.argv[2];
if (!folder) throw new Error("Usage: bun scripts/records.ts <folder with countryInfo.txt, tas.json, pr.json and peaks.csv>");
const text = (name: string) => Bun.file(`${folder}/${name}`).text();

/** Places CRU leaves out, averaged over the same years of ERA5: temperature, then rain. */
const CLIMATE: Record<string, [number, number]> = {
  ATA: [-35.2, 175], BLM: [26.2, 899], BVT: [-0.6, 984], ESH: [24.3, 37], FLK: [6.6, 617], SGS: [-0.6, 1655], UNK: [10.7, 813],
};
/**
 * Highest points that Wikidata leaves out, has wrong, or puts in a territory that is a place of its own here, from the CIA
 * World Factbook. Sweden's is Kebnekaise's northern peak, also from Wikidata.
 */
const PEAKS: Record<string, number> = {
  AIA: 73, AUS: 2228, BMU: 79, CCK: 9, CHN: 8849, CUW: 372, CYM: 50, DZA: 2908, ESH: 805, FIN: 1324, GIB: 426, GMB: 63, GNB: 277,
  IOT: 9, JEY: 136, KWT: 300, MHL: 14, MNP: 965, MSR: 1050, NCL: 1628, NFK: 319, NIU: 80, NLD: 322, NPL: 8849, PCN: 347,
  SAU: 3000, SEN: 648, SRB: 2169, SUR: 1230, SWE: 2097, SXM: 383, TKL: 5, UNK: 2656, VGB: 521,
};

const climate = async (name: string) => new Map(Object.entries(JSON.parse(await text(name)).data).map(([code, v]) => [code, Object.values(v as Record<string, number>)[0]]));
const temperature = await climate("tas.json"), rain = await climate("pr.json");
const info = new Map((await text("countryInfo.txt")).split("\n").filter((l) => l && !l.startsWith("#")).map((l) => {
  const f = l.split("\t");
  return [f[0], { area: +f[6], people: +f[7] }];
}));
const peaks = new Map<string, { m: number; preferred: boolean }>();
for (const l of (await text("peaks.csv")).trim().split(/\r?\n/).slice(1)) {
  const [, code, m, rank] = l.match(/^(\w+),(?:".*"|[^,]*),([^,]*),.*#(\w+)$/) ?? [], had = peaks.get(code), preferred = rank === "PreferredRank";
  if (m && (!had || (+preferred - +had.preferred || +m - had.m) > 0)) peaks.set(code, { m: +m, preferred });
}

const rows = (countries as any[]).map((c) => {
  const code = c.cca3, { area, people } = info.get(c.cca2 || "XK") ?? { area: NaN, people: NaN }, [warm, wet] = CLIMATE[code] ?? [temperature.get(code), rain.get(code)];
  const high = PEAKS[code] ?? peaks.get(code)?.m, size = c.area > 0 ? c.area : area;
  if ([warm, wet, high, people, size].some((n) => !Number.isFinite(n))) throw new Error(`Something is missing for ${code}`);
  return [code, warm!.toFixed(1), Math.round(wet!), Math.round(high!), people, size].join("\t");
});
await Bun.write("data/records.tsv", rows.sort().join("\n") + "\n");
console.log(`${rows.length} places`);
