import type { Light } from "../light";
import { isSaved, lights } from "../map";
import { door } from "./door";
import { FALL } from "./splash";
import { clear, globe, hint, onBack, onPlus } from "./stage";

/** A place lit on its island, whose light the globe hasn't shown yet. */
let owed: { light: Light; first: boolean } | null = null;
export const owe = (light: Light, first: boolean) => { owed = { light, first }; };

/** Only the globe. */
export function home() {
  onBack(null);
  onPlus(door);
  clear();
  globe.settle();
  void globe.slide(0);
  globe.onRest = () => {};
  if (!owed || !isSaved(owed.light)) return void (owed = null);
  const { light, first } = owed;
  owed = null;
  setTimeout(() => void globe.bloom(light, first), FALL);
  if (lights.length === 1) hint("Tap a country to see it up close, or your count to see your stickers.");
}
