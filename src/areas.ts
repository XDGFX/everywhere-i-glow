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

/** A light sits on its area's main town, so two lights in one area are in exactly the same place. */
export const sameArea = (a: Spot, b: Spot) => a.country === b.country && a.lat === b.lat && a.lon === b.lon;

/** Any stay someone remembers beats one they don't; then the longer stay wins. Above 0, `a` is the brighter. */
export const compare = (a: Light, b: Light) => Number(!a.faint) - Number(!b.faint) || a.stay - b.stay;

/**
 * Adds a light, or changes the one with its id, keeping one light per area. `other` is the light it met there, if
 * any: `kept` says whether that one stayed, which it does unless the new light is brighter.
 */
export function put(lights: Light[], light: Light): { lights: Light[]; other?: Light; kept?: boolean } {
  if (lights.some((l) => l.id === light.id)) return { lights: lights.map((l) => (l.id === light.id ? light : l)) };
  const other = lights.find((l) => sameArea(l, light));
  if (!other) return { lights: [...lights, light] };
  return compare(light, other) > 0
    ? { lights: lights.map((l) => (l === other ? light : l)), other, kept: false }
    : { lights, other, kept: true };
}

/** Moves lights saved before areas were fixed onto their areas. Those sharing an area become its brightest one. */
export function settle(lights: Light[], areas: Spot[]): Light[] {
  return lights.reduce<Light[]>((all, l) => {
    const area = nearest(l, areas);
    return put(all, area ? { ...l, lat: area.lat, lon: area.lon } : l).lights;
  }, []);
}
