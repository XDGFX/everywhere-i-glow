import { km } from "./distance";
import { makesBeen, pool, type Light } from "./light";
import { spotsIn, townCount } from "./places";
import { blendOf, reachOf } from "./reach";

/** How much of a country's towns is all of it, so that nobody has to reach every last island. */
const ENOUGH = 0.98;
/** Anything that reads as 100% is. */
export const isWhole = (share: number) => share >= 0.995;

const known = new Map<string, { key: string; share: number }>();
/** The share of a country's towns that its own lights reach, out of `ENOUGH` of them, 0 to 1. Nothing until it is been. */
export function share(code: string, lights: Light[]): number {
  const seen = lights.filter((l) => l.country === code && !l.faint);
  if (!seen.some(makesBeen)) return 0;
  const key = seen.map((l) => `${l.lat},${l.lon},${l.stay}`).sort().join("|"), had = known.get(code);
  if (had?.key === key) return had.share;
  const blend = blendOf(code), towns = spotsIn(code), near = towns.filter(([lat, lon]) => seen.reduce((n, l) => n + pool(km(lat, lon, l.lat, l.lon), reachOf(l), blend), 0) > 1);
  const share = towns.length ? Math.min(1, near.length / towns.length / ENOUGH) : 1;
  known.set(code, { key, share });
  return share;
}
/** Whether a country is wholly lit, so that light covers even the parts with no towns. */
export const whole = (code: string, lights: Light[]) => isWhole(share(code, lights));

/** Whether this light is what makes its country wholly lit. */
export const completes = (l: Light, lights: Light[]) => whole(l.country, lights) && !whole(l.country, lights.filter((x) => x.id !== l.id));

/** The share of the world's towns that are lit. */
export function worldShare(codes: string[], lights: Light[]): number {
  return codes.reduce((n, c) => n + share(c, lights) * spotsIn(c).length, 0) / townCount();
}
