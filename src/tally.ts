import { STAYS, areaOf, litShare, type Light } from "./light";
import { closest, rough, world } from "./outlines";
import { continentOf, countryName, counted } from "./places";

/** A stay that makes a country been. */
export const counts = (l: Light) => !l.faint && l.stay > 0;
export const percent = (v: number) => (v <= 0 ? "0%" : v < 0.001 ? "under 0.1%" : `${(v * 100).toFixed(v < 0.0995 ? 1 : 0)}%`);
export const stayName = (l: Light) => STAYS[l.stay].name + (l.faint ? ", not remembered" : "");

export type Country = { code: string; name: string; lights: Light[]; been: boolean; share: number; note: string };
export function country(code: string, all: Light[]): Country {
  const lights = all.filter((l) => l.country === code).sort((a, b) => b.stay - a.stay), been = lights.some(counts), shape = rough.get(code) ?? closest(code);
  const share = shape ? litShare(shape, lights) : 0;
  const note = been ? `${percent(share)} lit` : !lights.length ? "Not been yet" : lights.every((l) => l.faint) ? "Not remembered" : "Passed through";
  return { code, name: countryName.get(code)!, lights, been, share, note };
}
/** Every country with a light in it: ones been to first, then the most lit. */
export const countries = (all: Light[]) => [...new Set(all.map((l) => l.country))].map((code) => country(code, all))
  .sort((a, b) => +b.been - +a.been || b.share - a.share);
/** The share of the world's land that is lit. */
export const landLit = (all: Country[]) => all.reduce((n, c) => n + (rough.has(c.code) ? c.share * areaOf(rough.get(c.code)) : 0), 0) / world;

const beenTo = (lights: Light[]) => new Set(lights.filter(counts).map((l) => l.country));
export const countBeen = (lights: Light[]) => [...beenTo(lights)].filter((c) => counted.has(c)).length;
/** Each continent, how many of the 195 countries it has, and how many are been. Antarctica has none, but can be been itself. */
export function continents(lights: Light[]) {
  const been = beenTo(lights);
  return [...new Set(continentOf.values())].filter(Boolean).sort().map((name) => {
    const all = [...continentOf].filter(([, c]) => c === name).map(([code]) => code), list = all.filter((c) => counted.has(c));
    return { name, all: list.length, been: list.filter((c) => been.has(c)).length, lit: all.some((c) => been.has(c)) };
  });
}
