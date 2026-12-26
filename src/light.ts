import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoPath } from "d3-geo";
import { km } from "./distance";

/** Reach is how far the light carries in km; glow is how bright it is at the centre. */
export const STAYS = [
  { name: "Passed through", reach: 45, glow: 0.25 },
  { name: "A day", reach: 120, glow: 0.45 },
  { name: "A few days", reach: 300, glow: 0.65 },
  { name: "A few weeks", reach: 600, glow: 0.8 },
  { name: "Months", reach: 975, glow: 0.9 },
  { name: "Lived there", reach: 1500, glow: 1 },
] as const;
/** How readily near lights flow into one another, in km. */
export const BLEND = 190;

export type Light = { id: string; name: string; country: string; lat: number; lon: number; stay: number; faint?: boolean; when?: string };

/** Whether a stay makes its country been. */
export const makesBeen = (l: Light) => !l.faint && l.stay > 0;

/** Full strength to half the reach, then fades to nothing at its edge. */
export const falloff = (t: number) => {
  const u = Math.min(1, Math.max(0, (t - 0.5) / 0.5));
  return 1 - u * u * (3 - 2 * u);
};

const cache = new Map<string, number>();
/** Average brightness over a country, 0 to 1. Overlapping lights take the brighter one, as drawn. */
export function litShare(shape: any, lights: Light[]): number {
  const seen = lights.filter((l) => !l.faint);
  if (!seen.length) return 0;
  const key = shape.id + "|" + seen.map((l) => `${l.lat},${l.lon},${l.stay}`).sort().join("|");
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const N = 200, [lon, lat] = geoCentroid(shape);
  const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitSize([N, N], shape);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  geoPath(projection, ctx)(shape);
  ctx.fill();
  const mask = ctx.getImageData(0, 0, N, N).data;
  let land = 0, lit = 0;
  for (let i = 0; i < N * N; i++) {
    const a = mask[i * 4 + 3] / 255;
    if (!a) continue;
    land += a;
    const p = projection.invert!([(i % N) + 0.5, Math.floor(i / N) + 0.5])!;
    let best = 0;
    for (const l of seen) {
      const s = STAYS[l.stay];
      best = Math.max(best, s.glow * falloff(km(p[1], p[0], l.lat, l.lon) / s.reach));
    }
    lit += a * best;
  }
  // Too small to rasterise (Vatican City): any light there covers all of it.
  const share = land ? lit / land : Math.max(...seen.map((l) => STAYS[l.stay].glow));
  cache.set(key, share);
  return share;
}
export const areaOf = (shape: any) => geoArea(shape);
