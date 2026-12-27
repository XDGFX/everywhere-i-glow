import { areas, here, type Town } from "./places";
import { EARTH } from "./globe/vector";
import { lights } from "./map";

/** The countries people travel to most, very roughly in order. */
const DRAWS = `FRA ESP USA ITA TUR MEX GBR DEU GRC JPN THA AUT CHN PRT MYS NLD CAN ARE HRV VNM IDN KOR SGP HKG CHE IND EGY MAR IRL CZE BEL POL HUN
DNK SWE AUS NZL ZAF BRA NOR ISL ARG PER PHL KHM LKA DOM CUB CRI TUN COL CHL JOR FIN MLT CYP KEN TZA NPL FJI`.split(/\s+/);
const draw = new Map(DRAWS.map((code, i) => [code, 1 / (i + 9)]));

/** Where someone most likely lives: their time zone, or their longest stay if that says nothing. */
export const base = () => here() ?? [...lights].sort((a, b) => b.stay - a.stay)[0];
/** How likely someone is to have been to a country that is some radians from where they live. Only good for putting countries in order. */
export const likely = (code: string, away: number) => (draw.get(code) ?? 1 / 140) / (1 + (away * EARTH) / 1000);

/** Where most people go, in countries whose best-known town is a capital they don't. */
const BUSIEST = new Map(Object.entries({ ARE: "Dubai", CHE: "Zürich", AUS: "Sydney", BRA: "Rio de Janeiro", CAN: "Toronto", IDN: "Denpasar", KAZ: "Almaty", MAR: "Marrakesh",
  NGA: "Lagos", NZL: "Auckland", TUR: "Istanbul", TZA: "Dar es Salaam", ZAF: "Cape Town" }));
let likeliest: Map<string, Town> | undefined;
/** The town someone has most likely been to in a country. */
export function likelyTown(code: string) {
  if (!likeliest) {
    likeliest = new Map();
    for (const t of areas()) if (!likeliest.has(t.country) || BUSIEST.get(t.country) === t.name) likeliest.set(t.country, t);
  }
  return likeliest.get(code)!;
}
