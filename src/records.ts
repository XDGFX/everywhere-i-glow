import { makesBeen, type Light } from "./light";
import { countryName, official } from "./places";

/** As in data/records.tsv. */
declare const __RECORDS__: string;
type Figures = { warmth: number; rain: number; peak: number; people: number; area: number };
const figures = new Map(__RECORDS__.trim().split("\n").map((l): [string, Figures] => {
  const [code, warmth, rain, peak, people, area] = l.split("\t");
  return [code, { warmth: +warmth, rain: +rain, peak: +peak, people: +people, area: +area }];
}));

const plain = (n: number, digits = 2) => n.toLocaleString("en-AU", { maximumSignificantDigits: digits });
const large = (n: number) => (n < 1e6 ? plain(n) : n.toLocaleString("en-AU", { notation: "compact", compactDisplay: "long", maximumSignificantDigits: 2 }));
const degrees = (f: Figures) => `${String(Math.round(f.warmth) || 0).replace("-", "−")} °C on average`;
const rainfall = (f: Figures) => `${plain(f.rain)} mm a year`;
const size = (f: Figures) => `${large(f.area)} km²`;
const population = (f: Figures) => (f.people ? large(f.people) : "No permanent residents");
const density = (f: Figures) => `${plain(f.people / f.area)} per km²`;

/** What a country can hold a record for, by whichever has the most of something, and how to write its figure. */
const KINDS: [what: string, most: (f: Figures) => number, note: (f: Figures) => string][] = [
  ["Hottest", (f) => f.warmth, degrees],
  ["Coldest", (f) => -f.warmth, degrees],
  ["Wettest", (f) => f.rain, rainfall],
  ["Driest", (f) => -f.rain, rainfall],
  ["Tallest", (f) => f.peak, (f) => `Up to ${plain(f.peak, 4)} m`],
  ["Flattest", (f) => -f.peak, (f) => `Nothing above ${plain(f.peak, 4)} m`],
  ["Biggest", (f) => f.area, size],
  ["Smallest", (f) => -f.area, size],
  ["Most people", (f) => f.people, population],
  ["Fewest people", (f) => -f.people, population],
  ["Most crowded", (f) => f.people / f.area, density],
  ["Emptiest", (f) => -f.people / f.area, density],
];
/** A country has to be among this many of the world's 196 to hold a record, or a few trips would fill the page with dull ones. */
const NOTABLE = 25;

export type CountryRecord = { what: string; country: string; name: string; note: string };
/** Whichever country been has the most of each thing, where that is remarkable, then the furthest north and south. */
export function records(lights: Light[]): CountryRecord[] {
  const seen = lights.filter(makesBeen).sort((a, b) => b.lat - a.lat), been = [...new Set(seen.map((l) => l.country))];
  if (!seen.length) return [];
  const held = KINDS.flatMap(([what, most, note]): CountryRecord[] => {
    const of = (code: string) => most(figures.get(code)!), country = been.reduce((a, b) => (of(b) > of(a) ? b : a));
    const ahead = [...official].filter((code) => of(code) > of(country)).length;
    return ahead < NOTABLE ? [{ what, country, name: countryName.get(country)!, note: note(figures.get(country)!) }] : [];
  });
  const end = (what: string, l: Light): CountryRecord => ({ what, country: l.country, name: l.name, note: countryName.get(l.country)! });
  return seen.length > 1 ? [...held, end("Furthest north", seen[0]), end("Furthest south", seen.at(-1)!)] : held;
}
