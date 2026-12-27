/**
 * Rebuilds data/towns.tsv: every town the search knows, best known first, with the ones that name an area marked.
 *
 *   bun scripts/areas.ts <folder>   # holding GeoNames' cities500.txt and admin1CodesASCII.txt
 */
import countries from "world-countries";
import { km } from "../src/distance";

/** Areas sit at least this far apart, and no closer than NEAREST once each has moved to its best-known town. */
const SPACING = 30, NEAREST = 15;

type Town = { name: string; cc: string; region: string; lat: number; lon: number; fame: number; district: boolean };

const folder = process.argv[2];
if (!folder) throw new Error("Usage: bun scripts/areas.ts <folder with cities500.txt and admin1CodesASCII.txt>");
const lines = async (path: string) => (await Bun.file(path).text()).trim().split("\n");

const regions = new Map((await lines(`${folder}/admin1CodesASCII.txt`)).map((l) => l.split("\t").slice(0, 2) as [string, string]));
const codes = new Set(countries.map((c: any) => c.cca2)).add("XK");
const round = (s: string) => +(+s).toFixed(2);

/** Towns GeoNames puts in the country that holds them, where the UN sees them as another's: name, country, then the country and region to use. */
const moved = new Map((await lines("data/moved.tsv")).map((l) => {
  const [name, cc, to, region] = l.split("\t");
  return [`${name},${cc}`, { cc: to, region }];
}));

const towns: Town[] = (await lines(`${folder}/cities500.txt`)).flatMap((l) => {
  const f = l.split("\t"), kind = f[7], cc = f[8], population = +f[14];
  if (!codes.has(cc) || / city centre$/i.test(f[1])) return [];
  // How many names a town has across languages says more about fame than its population does.
  const names = f[3] ? f[3].split(",").length : 0;
  const fame = Math.log10(Math.max(population, 300)) + 2 * Math.log10(1 + names) + (kind === "PPLC" ? 2 : kind === "PPLA" ? 0.4 : 0);
  return [{ name: cc === "JP" ? f[1].replace(/-shi$/, "") : f[1], cc, region: regions.get(`${cc}.${f[10]}`) ?? "", lat: round(f[4]), lon: round(f[5]), fame, district: kind === "PPLX", ...moved.get(`${f[1]},${cc}`) }];
});
for (const l of await lines("data/antarctica.tsv")) {
  const [name, cc, lat, lon] = l.split("\t");
  towns.push({ name, cc, region: "", lat: round(lat), lon: round(lon), fame: 0, district: false });
}
// Somewhere without a town can still be lit, by its own name.
const settled = new Set(towns.map((t) => t.cc));
for (const c of countries as any[]) if (!settled.has(c.cca2)) towns.push({ name: c.name.common, cc: c.cca2, region: "", lat: c.latlng[0], lon: c.latlng[1], fame: 0, district: false });
towns.sort((a, b) => b.fame - a.fame);

const distance = (a: Town, b: Town) => km(a.lat, a.lon, b.lat, b.lon);
const areas = new Set<Town>();
for (const own of Map.groupBy(towns, (t) => t.cc).values()) {
  // A district only names an area where there's no town nearby.
  const candidates = own.filter((t) => !t.district), districts = own.filter((t) => t.district);
  let centres: Town[] = [];
  const free = (t: Town, gap: number, except?: Town) =>
    centres.every((c) => c === except || Math.abs(c.lat - t.lat) > gap / 110 || distance(c, t) >= gap);
  for (const t of [...candidates, ...districts]) if (free(t, SPACING)) centres.push(t);
  const nearest = (t: Town) => {
    let best = centres[0], d = Infinity;
    for (const c of centres) { if (Math.abs(c.lat - t.lat) > SPACING / 110) continue; const e = distance(c, t); if (e < d) { d = e; best = c; } }
    return best;
  };
  // Moving one area changes which towns its neighbours hold, so go round until nothing moves.
  for (let pass = 0, moved = true; moved && pass < 10; pass++) {
    moved = false;
    for (const [centre, group] of Map.groupBy(candidates, nearest)) {
      const better = group.find((t) => t === centre || free(t, NEAREST, centre)) ?? centre;
      if (better === centre) continue;
      centres = centres.map((c) => (c === centre ? better : c));
      moved = true;
    }
  }
  for (const c of centres) areas.add(c);
}

await Bun.write("data/towns.tsv", towns.map((t) => [t.name, t.cc, t.region, t.lat, t.lon, areas.has(t) ? 1 : ""].join("\t")).join("\n") + "\n");
console.log(`${towns.length} towns in ${areas.size} areas`);
