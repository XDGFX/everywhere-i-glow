import { geoArea } from "d3-geo";
import { BLEND, STAYS, type Light } from "./light";
import { rough } from "./outlines";

/** Light in the smallest countries still has to be big enough to see. */
const LEAST = 0.6;
const known = new Map<string, number>();
/** How much further light carries in a country than it would in the UK. Towns are further apart in a bigger one. */
function scale(code: string): number {
  let k = known.get(code);
  if (k === undefined) {
    const shape = rough().get(code);
    k = shape ? Math.max(LEAST, (geoArea(shape) / geoArea(rough().get("GBR"))) ** 0.25) : LEAST;
    known.set(code, k);
  }
  return k;
}
/** How far a light carries on its own, in km. */
export const reachOf = (l: Light) => STAYS[l.stay].reach * scale(l.country);
/** How readily near lights in a country flow into one another, in km. */
export const blendOf = (code: string) => BLEND * scale(code);
