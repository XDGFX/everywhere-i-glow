import { makesBeen, type Light } from "./light";
import { countryName } from "./places";

/** As in data/records.tsv. */
declare const __RECORDS__: string;
type Figures = { warmth: number; rain: number; peak: number; people: number; area: number };
const figures = new Map(__RECORDS__.trim().split("\n").map((l): [string, Figures] => {
  const [code, warmth, rain, peak, people, area] = l.split("\t");
  return [code, { warmth: +warmth, rain: +rain, peak: +peak, people: +people, area: +area }];
}));

const plain = (n: number, digits = 2) => n.toLocaleString("en-AU", { maximumSignificantDigits: digits });
const large = (n: number) => (n < 1e6 ? plain(n) : n.toLocaleString("en-AU", { notation: "compact", compactDisplay: "long", maximumSignificantDigits: 2 }));

/** What countries are compared by: the most, the least, the figure and how to write it. */
const KINDS: [most: string, least: string, of: (f: Figures) => number, write: (n: number) => string][] = [
  ["Hottest", "Coldest", (f) => f.warmth, (n) => `${String(Math.round(n) || 0).replace("-", "−")} °C on average`],
  ["Wettest", "Driest", (f) => f.rain, (n) => `${plain(n)} mm a year`],
  ["Highest peak", "Lowest peak", (f) => f.peak, (n) => `${plain(n, 4)} m`],
  ["Biggest", "Smallest", (f) => f.area, (n) => `${large(n)} km²`],
  ["Most people", "Fewest people", (f) => f.people, (n) => (n ? large(n) : "No permanent residents")],
  ["Most crowded", "Emptiest", (f) => f.people / f.area, (n) => `${plain(n)} per km²`],
];

export type Entry = { what: string; country: string; name: string; note: string };
/** The extremes among everywhere been, in pairs, leaving out any that would name the same place twice. */
export function records(lights: Light[]): Entry[] {
  const seen = lights.filter(makesBeen), codes = [...new Set(seen.map((l) => l.country))];
  const ends = <T>(all: T[], of: (x: T) => number) => {
    const sorted = [...all].sort((a, b) => of(b) - of(a));
    return sorted.length && of(sorted[0]) > of(sorted.at(-1)!) ? [sorted[0], sorted.at(-1)!] : [];
  };
  return [
    ...KINDS.flatMap(([most, least, of, write]) => ends(codes, (c) => of(figures.get(c)!)).map((c, i): Entry =>
      ({ what: i ? least : most, country: c, name: countryName.get(c)!, note: write(of(figures.get(c)!)) }))),
    ...ends(seen, (l) => l.lat).map((l, i): Entry => ({ what: i ? "Furthest south" : "Furthest north", country: l.country, name: l.name, note: countryName.get(l.country)! })),
  ];
}
