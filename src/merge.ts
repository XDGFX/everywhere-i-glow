import { add, nearest, type Spot } from "./areas";
import type { Light } from "./light";

/** A light without its place, which is the key it's kept under, or its id, which differs between devices. */
type Kept = Omit<Light, "id" | keyof Spot>;
/** What last happened to an area, and when. No light means it was removed, which has to be remembered or another device would bring it back. */
type Change = { at: number; light: Kept | null };
/**
 * A map as devices share it. Areas are kept as they were sent, even ones this version doesn't have, so that two versions
 * never correct each other back and forth. `since` is when the whole map was last replaced: anything older is gone.
 */
export type Changes = { since: number; areas: Map<string, Change> };
export const nothing = (): Changes => ({ since: 0, areas: new Map() });

const KEY = /^([A-Z]{3}),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/;
const keyOf = (s: Spot) => `${s.country},${s.lat},${s.lon}`;
function spot(key: string): Spot {
  const [, country, lat, lon] = KEY.exec(key)!;
  return { country, lat: +lat, lon: +lon };
}
/** Everything about a light that syncs, always in the same order. */
function kept({ id, country, lat, lon, ...light }: Light): Kept {
  return tidy(light);
}
const tidy = (light: Kept) => Object.fromEntries(Object.entries(light).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) as Kept;
const text = (light?: Kept | null) => (light ? JSON.stringify(light) : "");

const finders = new WeakMap<Spot[], (key: string) => string>();
/** Finds the area that something kept under a key belongs to in this version. */
function finder(areas: Spot[]) {
  let find = finders.get(areas);
  if (!find) {
    const known = new Map(areas.map((a) => [keyOf(a), keyOf(a)]));
    finders.set(areas, (find = (key) => {
      let area = known.get(key);
      if (!area) {
        const near = nearest(spot(key), areas);
        known.set(key, (area = near ? keyOf(near) : key));
      }
      return area;
    }));
  }
  return find;
}

/** The newest change to each area wins. The order never matters, and merging twice changes nothing. */
export function merge(a: Changes, b: Changes): Changes {
  const since = Math.max(a.since, b.since), areas: Changes["areas"] = new Map();
  for (const [key, c] of [...a.areas, ...b.areas]) {
    if (c.at < since) continue;
    const had = areas.get(key);
    // At the very same moment, any rule will do as long as every device has the same one.
    if (!had || c.at > had.at || (c.at === had.at && text(c.light) > text(had.light))) areas.set(key, c);
  }
  return { since, areas };
}

/** The lights on a shared map, on this version's areas. `fits` leaves out any that only a newer version understands. */
export function lightsIn(c: Changes, areas: Spot[], fits: (l: Light) => boolean): Light[] {
  const find = finder(areas);
  return [...c.areas].sort(([a], [b]) => (a < b ? -1 : 1)).reduce<Light[]>((all, [key, { light }]) => {
    if (!light) return all;
    const l = { ...light, id: key, ...spot(find(key)) };
    return fits(l) ? add(all, l).lights : all;
  }, []);
}

/** Notes what differs between two versions of the map. A change to an area stands for everything kept there. */
export function record(c: Changes, before: Light[], after: Light[], areas: Spot[], at: number): Changes {
  const had = new Map(before.map((l) => [keyOf(l), kept(l)])), has = new Map(after.map((l) => [keyOf(l), kept(l)]));
  const changed = new Set([...had.keys(), ...has.keys()].filter((k) => text(had.get(k)) !== text(has.get(k))));
  if (!changed.size) return c;
  const find = finder(areas), all = new Map(c.areas);
  for (const key of c.areas.keys()) if (changed.has(find(key))) all.set(key, { at, light: null });
  for (const key of changed) all.set(key, { at, light: has.get(key) ?? null });
  return { since: c.since, areas: all };
}
/** Replaces everything, including changes on other devices that haven't been seen yet. */
export const replaceAll = (lights: Light[], at: number): Changes => ({ since: at, areas: new Map(lights.map((l) => [keyOf(l), { at, light: kept(l) }])) });

/** When a change made now happened. Always after every change seen so far, even if the clock says otherwise. */
export function moment(c: Changes, clock: number) {
  let last = c.since;
  for (const { at } of c.areas.values()) last = Math.max(last, at);
  return Math.max(Math.round(clock), last + 1);
}

/** Raised for a map from a version of the app that keeps it differently. */
export class Newer extends Error {}
const VERSION = 1;
/** The same changes always give the same text. */
export const write = (c: Changes) =>
  JSON.stringify({ v: VERSION, since: c.since, areas: [...c.areas].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, { at, light }]) => (light ? [key, at, light] : [key, at])) });
/** Throws if it isn't what `write` makes. */
export function read(from: string): Changes {
  const { v, since, areas } = JSON.parse(from), time = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
  if (v > VERSION) throw new Newer("Made by a newer version");
  if (v !== VERSION || !time(since) || !Array.isArray(areas)) throw new Error("Not a shared map");
  return { since, areas: new Map(areas.map(([key, at, light = null]: [unknown, unknown, Kept | null]) => {
    if (typeof key !== "string" || !KEY.test(key) || !time(at) || typeof light !== "object") throw new Error("Not a shared map");
    return [key, { at, light: light && tidy(light) }];
  })) };
}
