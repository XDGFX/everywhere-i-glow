import { km } from "./distance";
import type { Light } from "./light";

export type Spot = { country: string; lat: number; lon: number };

/** The nearest of these to a spot, within the spot's own country. */
export function nearest<T extends Spot>(from: Spot, all: Iterable<T>): T | undefined {
  let best: T | undefined, d = Infinity;
  for (const t of all) {
    if (t.country !== from.country) continue;
    const e = km(from.lat, from.lon, t.lat, t.lon);
    if (e < d) { d = e; best = t; }
  }
  return best;
}

/** A light sits on its area's best-known town, so two lights in one area are in exactly the same place. */
export const sameArea = (a: Spot, b: Spot) => a.country === b.country && a.lat === b.lat && a.lon === b.lon;

/** Any stay someone remembers beats one they don't; then the longer stay wins. Above 0, `a` is the brighter. */
export const compare = (a: Light, b: Light) => Number(!a.faint) - Number(!b.faint) || a.stay - b.stay;

/** Adds a light, keeping one per area. `other` is the light already there, if any; `kept` says the new one didn't replace it. */
export function add(lights: Light[], light: Light): { lights: Light[]; other?: Light; kept: boolean } {
  const other = lights.find((l) => sameArea(l, light));
  if (!other) return { lights: [...lights, light], kept: false };
  return compare(light, other) > 0
    ? { lights: lights.map((l) => (l === other ? light : l)), other, kept: false }
    : { lights, other, kept: true };
}

/** Puts each light on its area, keeping the brightest where several share one. Repeated ids are made different. */
export function settle(lights: Light[], areas: Spot[]): Light[] {
  const ids = new Set<string>();
  return lights.reduce<Light[]>((all, l) => {
    let id = l.id;
    while (ids.has(id)) id += "+";
    ids.add(id);
    const area = nearest(l, areas);
    return add(all, { ...l, id, ...(area && { lat: area.lat, lon: area.lon }) }).lights;
  }, []);
}
