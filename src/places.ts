declare const __PLACES__: { code: string; name: string; continent: string; country: boolean }[];
/** Towns as in data/towns.tsv, gzipped, in base64. */
declare const __TOWNS__: string;
/** Time zones as in data/zones.tsv. */
declare const __ZONES__: string;

export type Town = { name: string; key: string; country: string; region: string; lat: number; lon: number; area: boolean };

export const countryName = new Map(__PLACES__.map((p) => [p.code, p.name]));
export const continentOf = new Map(__PLACES__.map((p) => [p.code, p.continent]));
/** The 195 countries. Everywhere else can be lit, but isn't counted as one. */
export const official = new Set(__PLACES__.filter((p) => p.country).map((p) => p.code));

/** Every town, best known first, and the ones that name an area. Empty until `unpack` is done. */
export let towns: Town[] = [];
export let areas: Town[] = [];
export async function unpack() {
  const packed = Uint8Array.from(atob(__TOWNS__), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  towns = text.split("\n").map((line) => {
    const [name, country, region, lat, lon, area] = line.split("\t");
    return { name, key: fold(name), country, region, lat: +lat, lon: +lon, area: area === "1" };
  });
  areas = towns.filter((t) => t.area);
}

/** Without accents or capitals. Most names have no accents, and checking first is much quicker over every town. */
export const fold = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : s.normalize("NFD").replace(/\p{M}/gu, "")).toLowerCase();

/**
 * Towns starting with some text, optionally followed by a comma and a region or country. One typed in full always shows,
 * however many better-known ones start the same way.
 */
export function findTowns(text: string, limit: number, within?: string): Town[] {
  const [name, where] = fold(text.trim()).split(",").map((s) => s.trim());
  if (name.length < (within ? 1 : 2)) return [];
  const found = towns.filter((t) => (!within || t.country === within) && t.key.startsWith(name) &&
    (!where || [t.region, countryName.get(t.country)!].some((w) => fold(w).startsWith(where))));
  const exact = found.filter((t) => t.key === name);
  return [...exact, ...found.filter((t) => t.key !== name).slice(0, Math.max(0, limit - exact.length))];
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
