import { km } from "./distance";
import { STAYS, makesBeen, pool, type Light } from "./light";
import { spotsIn, townCount } from "./places";
import { blendOf, reachOf } from "./reach";

/** How much of a country's towns is all of it, so that nobody has to reach every last island. */
const ENOUGH = 0.98;
/** Anything that reads as 100% is. */
export const isWhole = (share: number) => share >= 0.995;

/** How many answers to keep for each country. Choosing a stay goes between one for each stay and one without the light, every frame. */
const KEPT = STAYS.length + 1;
const known = new Map<string, Map<string, number>>();
/** The share of a country's towns that its own lights reach, out of `ENOUGH` of them, 0 to 1. Nothing until it is been. */
export function share(code: string, lights: Light[]): number {
  const seen = lights.filter((l) => l.country === code && !l.faint);
  if (!seen.some(makesBeen)) return 0;
  const key = seen.map((l) => `${l.lat},${l.lon},${l.stay}`).sort().join("|"), answers = known.get(code) ?? new Map<string, number>();
  known.set(code, answers);
  let share = answers.get(key);
  if (share === undefined) {
    share = count(code, seen);
    if (answers.size >= KEPT) answers.delete(answers.keys().next().value!);
    answers.set(key, share);
  }
  return share;
}
function count(code: string, seen: Light[]) {
  const towns = spotsIn(code), blend = blendOf(code), lamps = seen.map((l) => ({ lat: l.lat, lon: l.lon, reach: reachOf(l) })).sort((a, b) => b.reach - a.reach);
  const lit = towns.filter(([lat, lon]) => {
    let n = 0;
    // Light only adds up, so a town needs no more once it is lit.
    return lamps.some((l) => (n += pool(km(lat, lon, l.lat, l.lon), l.reach, blend)) > 1);
  });
  return towns.length ? Math.min(1, lit.length / towns.length / ENOUGH) : 1;
}
/** Whether a country is wholly lit, so that light covers even the parts with no towns. */
export const whole = (code: string, lights: Light[]) => isWhole(share(code, lights));

/** Whether this light is what makes its country wholly lit. */
export const completes = (l: Light, lights: Light[]) => whole(l.country, lights) && !whole(l.country, lights.filter((x) => x.id !== l.id));

/** The share of the world's towns that are lit. */
export function worldShare(codes: string[], lights: Light[]): number {
  return codes.reduce((n, c) => n + share(c, lights) * spotsIn(c).length, 0) / townCount();
}
