import type { Light } from "../light";
import { isSaved, lights } from "../map";
import * as sound from "../sound";
import { door } from "./door";
import { nudge } from "./move";
import { FALL } from "./splash";
import { clear, globe, hint, onBack, onPlus, showing } from "./stage";

/** A place lit on its island, whose light the globe hasn't shown yet. */
let owed: { light: Light; first: boolean } | null = null;
export const owe = (light: Light, first: boolean) => { owed = { light, first }; };

/** Whether the hint has been given. */
let taught = false;

/** Only the globe. */
export function home() {
  onBack(null);
  onPlus(door);
  clear();
  globe.settle();
  void globe.slide(0);
  globe.onRest = () => {};
  const nudged = nudge();
  if (!owed || !isSaved(owed.light)) return void (owed = null);
  const { light, first } = owed;
  owed = null;
  setTimeout(() => {
    void globe.bloom(light, first);
    // They may already have opened something else.
    if (!showing()) sound.light(light, 0.4);
  }, FALL);
  if (nudged || taught || lights.length > 2) return;
  taught = true;
  hint("Tap a country to see it up close, or your count to see your stickers.");
}

/** Lights everything up in one turn of the globe, with a bell and a tap for each light, up to a point. */
export async function sweep() {
  const some = Math.min(lights.length, 24), map = lights, ms = 5200;
  let on = true;
  sound.whoosh(0.7, 2);
  void globe.sweep(ms).then(() => { on = false; });
  let i = 0;
  for (; on && lights === map && i < some; i++) {
    sound.glint(1, (i + 1) / some);
    await new Promise((done) => setTimeout(done, ((ms * 0.9) / some) * (0.6 + 0.8 * Math.random())));
  }
  if (i === some && lights === map) sound.feel("light");
}
