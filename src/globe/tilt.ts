import { makesBeen, type Light } from "../light";
import { RAD } from "./vector";

/** Which way we look with nothing been to nearby. */
const LEVEL = 14;
/** How narrowly a place pulls as it comes round, how much company it takes to pull hard, and how far of the way we lean. */
const FOCUS = 4, WEIGHT = 0.15, LEAN = 0.75;

/** The latitude to look along at each longitude as the globe turns, leaning gently towards countries been to. Every country pulls the same, however many places it has. */
export function tilt(lights: Light[]): (lon: number) => number {
  const been = lights.filter(makesBeen), count = new Map<string, number>();
  for (const l of been) count.set(l.country, (count.get(l.country) ?? 0) + 1);
  return (lon) => {
    let pull = 0, sum = 0;
    for (const l of been) {
      const w = Math.exp(FOCUS * (Math.cos((l.lon - lon) * RAD) - 1)) / count.get(l.country)!;
      pull += w;
      sum += w * (l.lat - LEVEL);
    }
    return LEVEL + (LEAN * sum) / (pull + WEIGHT);
  };
}
