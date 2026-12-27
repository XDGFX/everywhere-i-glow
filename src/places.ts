declare const __PLACES__: { code: string; name: string; continent: string; country: boolean }[];
/** Time zones as in data/zones.tsv. */
declare const __ZONES__: string;

export type Town = { name: string; key: string; country: string; region: string; lat: number; lon: number; area: boolean };

export const countryName = new Map(__PLACES__.map((p) => [p.code, p.name]));
export const continentOf = new Map(__PLACES__.map((p) => [p.code, p.continent]));
/** The 197 countries. Everywhere else can be lit, but isn't counted as one. */
export const official = new Set(__PLACES__.filter((p) => p.country).map((p) => p.code));

let lines: string[] = [], all: Town[] = [], some: Town[] | undefined;
/** Has to be done before anything else here is asked for. */
export async function unpack() {
  const text = atob(document.querySelector("#towns")!.textContent!), packed = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
  lines = (await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).text()).split("\n");
}
function read(line: string): Town {
  const [name, country, region, lat, lon, area] = line.split("\t");
  return { name, key: fold(name), country, region, lat: +lat, lon: +lon, area: area === "1" };
}
/** Reads more towns, for up to some milliseconds. Returns whether there are any left. */
function readMore(ms: number) {
  const end = performance.now() + ms;
  while (all.length < lines.length && performance.now() < end)
    for (const stop = Math.min(lines.length, all.length + 500); all.length < stop; ) all.push(read(lines[all.length]));
  return all.length < lines.length;
}
/** Every town, best known first. */
export function towns() {
  readMore(Infinity);
  return all;
}
/** The towns that name an area. */
export const areas = () => (some ??= all.length === lines.length ? all.filter((t) => t.area) : lines.filter((l) => l.endsWith("\t1")).map(read));
let grouped: Map<string, string[]> | undefined;
const spots = new Map<string, [number, number][]>();
/** Where every town in a country is, without reading the rest of the world's. */
export function spotsIn(code: string): [number, number][] {
  const had = spots.get(code);
  if (had) return had;
  if (!grouped) {
    grouped = new Map();
    for (const l of lines) {
      const at = l.indexOf("\t") + 1, c = l.slice(at, l.indexOf("\t", at)), group = grouped.get(c);
      if (group) group.push(l);
      else grouped.set(c, [l]);
    }
  }
  const found = (grouped.get(code) ?? []).map((l): [number, number] => {
    const [, , , lat, lon] = l.split("\t");
    return [+lat, +lon];
  });
  spots.set(code, found);
  return found;
}
export const townCount = () => lines.length;
/** Reads the towns a little at a time, so the first search doesn't have to wait for them. */
export function getReady() {
  if (readMore(4)) setTimeout(getReady, 12);
}

/** Without accents or capitals. Most names have no accents, and checking first is much quicker over every town. */
export const fold = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : s.normalize("NFD").replace(/\p{M}/gu, "")).toLowerCase();

const folded = new Map<string, string>();
/** The same as `fold`, for the few thousand names that regions have between them. */
function foldRegion(region: string) {
  let key = folded.get(region);
  if (key === undefined) folded.set(region, (key = fold(region)));
  return key;
}
/** How many towns to show from a region that was searched for. */
const FROM_REGION = 5;
/** How many of them to make room for before the region is typed in full. */
const HINTED = 2;

/**
 * Towns starting with some text, optionally followed by a comma and a region or country. One typed in full always shows,
 * however many better-known ones start the same way. A region such as Kerala finds its best-known towns.
 */
export function findTowns(text: string, limit: number, within?: string): Town[] {
  const [name, where] = fold(text.trim()).split(",").map((s) => s.trim());
  if (name.length < (within ? 1 : 2)) return [];
  const found = towns().filter((t) => (!within || t.country === within) && t.key.startsWith(name) &&
    (!where || [t.region, countryName.get(t.country)!].some((w) => fold(w).startsWith(where))));
  const regional = name.length < 3 ? [] : towns().filter((t) => (!within || t.country === within) && foldRegion(t.region).startsWith(name) &&
    (!where || fold(countryName.get(t.country)!).startsWith(where)));
  const inside = new Set(regional.filter((t) => foldRegion(t.region) === name).slice(0, FROM_REGION));
  // Both kinds are best known first already, so Bali in Indonesia comes before the villages called Bali.
  const exact = inside.size ? towns().filter((t) => inside.has(t) || (t.key === name && found.includes(t))) : found.filter((t) => t.key === name);
  const hinted = inside.size ? [] : regional.filter((t) => !t.key.startsWith(name)).slice(0, HINTED);
  const rest = found.filter((t) => !exact.includes(t)).slice(0, Math.max(0, limit - exact.length - hinted.length));
  return [...exact, ...rest, ...hinted];
}
/** Countries with a word starting with some text. */
export function findCountries(text: string): string[] {
  const q = fold(text.trim());
  return [...countryName].filter(([, name]) => fold(name).split(/[ -]/).some((_, i, words) => words.slice(i).join(" ").startsWith(q))).map(([code]) => code);
}

/** Where someone probably is. Their time zone is a good enough guess, and needs no permission. */
export function here() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, found = __ZONES__.split("\n").find((l) => l.startsWith(`${zone}\t`));
  if (!found) return;
  const [, lat, lon] = found.split("\t");
  return { lat: +lat, lon: +lon };
}
