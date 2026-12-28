import { add, nearest, sameArea, settle, type Spot } from "./areas";
import { STAYS, makesBeen, type Light } from "./light";
import { areas, countryName, type Town } from "./places";
import { openTrips, saveTrips } from "./trips";

declare const __EXAMPLE__: Light[] | null;

const UNREACHABLE = "Your saved map can't be reached, so changes won't be saved. Close Everywhere I Glow and open it again.";
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const places = (n: number) => plural(n, "place", "places");

/** Every light on the map. */
export let lights: Light[] = [];
/** A light being chosen, shown in place of its saved self. */
export let draft: Light | null = null;
/** The map a restore or an import replaced, until the next change. */
let replaced: { map: Light[]; by: "restore" | "import" } | null = null;
let canSave = !__EXAMPLE__;
/** Whether this is a shared map. It stays so until the page is opened again, so a shared map and the person's own never meet. */
export let viewing = false;
const listeners: (() => void)[] = [];

export const shown = () => (draft ? [...lights.filter((l) => l.id !== draft!.id), draft] : lights);
export const setDraft = (l: Light | null) => { draft = l; };
/** Runs whenever the lights change. */
export const onChange = (f: () => void) => { listeners.push(f); };

function parse(text: string): Light[] {
  const raw = JSON.parse(text);
  const ok = raw?.version === 1 && Array.isArray(raw.lights) && raw.lights.every((l: any) =>
    typeof l?.id === "string" && typeof l.name === "string" && countryName.has(l.country) &&
    [l.lat, l.lon, l.stay].every(Number.isFinite) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180 && STAYS[l.stay]);
  if (!ok) throw new Error("Not a map");
  return raw.lights;
}
export const backup = () => JSON.stringify({ version: 1, lights }, null, 2);

/** What to say when lights just settled into their areas had to share one. */
function sharedAreas(before: number) {
  const n = before - lights.length;
  return n ? `${places(n)} shared an area with another, which now stands for both.` : "";
}

/** Shows a shared map instead of the saved one, which isn't even read. */
export function view(shared: Light[]) {
  viewing = true;
  canSave = false;
  lights = settle(shared, areas());
}

/** Opens the saved map. Returns anything the person should know, and whether it is a problem. `fresh` is when nothing has ever been saved. */
export function open(): { say: string; trouble: boolean; fresh?: boolean } {
  if (__EXAMPLE__) {
    lights = settle(__EXAMPLE__, areas());
    return { say: "", trouble: false };
  }
  try {
    const { trips, trouble } = openTrips(parse);
    lights = trips?.length ? settle(trips, areas()) : [];
    if (trouble === "recovered") return { say: "Your map couldn't be opened, so this is how it was before your last change.", trouble: true };
    if (trouble === "lost") return { say: "Your saved map couldn't be read, so this one starts empty. The old one has been kept. If you have a copy, restore it from Settings.", trouble: true };
    return { say: sharedAreas(trips?.length ?? 0), trouble: false, fresh: !trips };
  } catch (e) {
    // Saving now could replace a map that is still there.
    canSave = false;
    console.error("Could not open the saved map", e);
    return { say: UNREACHABLE, trouble: true };
  }
}

/** Why the last change wasn't stored, or nothing. */
export let trouble = "";
function change(next: Light[]) {
  if (viewing) throw new Error("A shared map can't be changed");
  lights = next;
  draft = replaced = null;
  trouble = canSave || __EXAMPLE__ ? "" : UNREACHABLE;
  if (canSave) try { saveTrips(backup()); } catch (e) {
    console.error("Could not save the map", e);
    trouble = "Your last change couldn't be saved. Save a copy from Settings before you close Everywhere I Glow.";
  }
  for (const f of listeners) f();
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** The town's own light if it has one, otherwise a new one for its area, with no stay chosen yet. */
export function lightFor(town: Town): Light {
  const { lat, lon } = nearest(town, areas())!;
  return { ...(saved(town) ?? { id: newId(), name: town.name, country: town.country, lat, lon, stay: -1 }) };
}
/** The light a town already has under its own name. */
export function saved(town: Spot & { name: string }) {
  const named = lights.filter((l) => l.name === town.name && l.country === town.country);
  return named.length ? named.find((l) => sameArea(l, { ...nearest(town, areas())!, country: town.country })) : undefined;
}
export const isSaved = (l: Light) => lights.some((x) => x.id === l.id);

export const replace = (l: Light) => change(lights.map((x) => (x.id === l.id ? l : x)));
export const remove = (l: Light) => change(lights.filter((x) => x.id !== l.id));

/** Lights a place. `now` is its area's light afterwards, or null if nothing changed, and `say` is about any light already there. */
export function put(l: Light): { now: Light | null; say: string } {
  const { lights: next, now, other } = add(lights, l);
  if (other && now.id === other.id && now.faint === other.faint) {
    draft = null;
    return { now: null, say: `${other.name} already lights up ${l.name}${other.stay > l.stay ? ", from a longer stay" : ""}. Nothing changed.` };
  }
  change(next);
  if (!other) return { now, say: "" };
  if (now.id === l.id) return { now, say: `${l.name} now lights this area instead of ${other.name}.` };
  return { now, say: `${other.name} already lights up ${l.name}${other.stay > l.stay ? ", from a longer stay" : ""}. It now counts as remembered.` };
}

/** Reads a backup. Null if the file isn't one. */
export function readBackup(text: string): Light[] | null {
  try { return parse(text); } catch { return null; }
}
/** Puts lights from a file on their areas. */
export const settled = (some: Light[]) => settle(some, areas());
/** Replaces the whole map. */
export function restore(next: Light[]): string {
  const before = lights;
  change(settle(next, areas()));
  if (!trouble) replaced = { map: before, by: "restore" };
  return `Your map now has the ${places(lights.length)} from this backup. ${sharedAreas(next.length)}`.trim();
}
/** What undoing would take back, or nothing. */
export const canUndo = () => replaced?.by;
export const undo = () => { if (replaced) change(replaced.map); };

/** A light an import would add, and the one it would take over from. */
export type Offer = { light: Light; was?: Light };
/** Offers for the lights that would change the map: new places, longer stays, and ones that weren't remembered. Each has to be on its area. */
export const offers = (found: Light[]) => found.flatMap((l): Offer[] => {
  const was = lights.find((x) => sameArea(x, l)), when = was?.when ?? l.when;
  if (!was) return [{ light: { ...l, id: newId() } }];
  if (l.stay <= was.stay && !(was.faint && makesBeen(l))) return [];
  // It keeps its own name and when it was.
  const { faint, ...kept } = was;
  return [{ was, light: { ...kept, stay: Math.max(l.stay, was.stay), ...(when && { when }), ...(faint && !makesBeen(l) && { faint }) } }];
});
/** Adds many lights at once. */
export function gather(some: Light[]) {
  const before = lights;
  change(some.reduce((all, l) => add(all, l).lights, lights));
  if (!trouble) replaced = { map: before, by: "import" };
}
