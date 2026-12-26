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

/**
 * Adds a light, keeping one per area. Where the area has one already (`other`), the longer stay and being remembered
 * each win on their own, and the light keeps the town of the longer stay. `now` is the area's light afterwards.
 */
export function add(lights: Light[], light: Light): { lights: Light[]; now: Light; other?: Light } {
  const other = lights.find((l) => sameArea(l, light));
  if (!other) return { lights: [...lights, light], now: light };
  const { faint, ...longer } = light.stay > other.stay ? light : other;
  const now: Light = { ...longer, ...(light.faint && other.faint && { faint: true }) };
  return { lights: lights.map((l) => (l === other ? now : l)), now, other };
}

/** Puts each light on its area, combining those that share one. Repeated ids are made different. */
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
