import type { Light } from "../light";
import { door } from "./door";
import { clear, globe, onBack, onPlus } from "./stage";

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
  if (!owed) return;
  const { light, first } = owed;
  owed = null;
  setTimeout(() => void globe.bloom(light, first), 450);
}
