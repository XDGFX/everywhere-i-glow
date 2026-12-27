import { here } from "./places";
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
