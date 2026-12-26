import { km } from "./distance";
import { STAYS, makesBeen, type Light } from "./light";
import { spotsIn, townCount } from "./places";

/** How far a stay counts, in km, however much further its light carries. */
const COUNTS = 300;
/** Anything that reads as 100%. */
const WHOLE = 0.995;

const known = new Map<string, { key: string; share: number }>();
/** The share of a country's towns that are near somewhere stayed in it, 0 to 1. */
export function share(code: string, lights: Light[]): number {
  const seen = lights.filter((l) => l.country === code && makesBeen(l));
  if (!seen.length) return 0;
  const key = seen.map((l) => `${l.lat},${l.lon},${l.stay}`).sort().join("|"), had = known.get(code);
  if (had?.key === key) return had.share;
  const towns = spotsIn(code), near = towns.filter(([lat, lon]) => seen.some((l) => km(lat, lon, l.lat, l.lon) <= Math.min(COUNTS, STAYS[l.stay].reach)));
  const share = towns.length ? near.length / towns.length : 1;
  known.set(code, { key, share });
  return share;
}
/** Whether a country is wholly lit, so that light covers even the parts with no towns. */
export const whole = (code: string, lights: Light[]) => share(code, lights) >= WHOLE;

/** Whether this light is what makes its country wholly lit. */
export const completes = (l: Light, lights: Light[]) => whole(l.country, lights) && !whole(l.country, lights.filter((x) => x.id !== l.id));

/** The share of the world's towns that are lit. */
export function worldShare(codes: string[], lights: Light[]): number {
  return codes.reduce((n, c) => n + share(c, lights) * spotsIn(c).length, 0) / townCount();
}
