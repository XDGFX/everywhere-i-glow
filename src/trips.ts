/** Where the map is kept: files the Android app owns, or the browser's storage on the web. */
type Slot = "trips" | "previous";
type Shelf = {
  /** Nothing stored is null in a browser, but undefined from Android. */
  read(slot: Slot): string | null | undefined;
  /** Keeps what was there as "previous". Throws if the map wasn't stored. */
  write(text: string): void;
  /** Moves a map that can't be read out of the way, without deleting it. */
  setAside(slot: Slot): void;
};
/** What can be felt through the phone. */
export type Feel = "tick" | "gather" | "light" | "burst" | "sticker" | "glint" | "lift" | "land" | "dark";
/** The Android side is `Bridge` in MainActivity.kt. */
declare global {
  interface Window { Android?: Shelf & { export(name: string, text: string): void; playing(): boolean; feel(what: Feel, strength: number): void;
    /** Opens the share sheet. */
    share(link: string): void;
    /** What the browser handed over, once: `map=` or `sync=`, as after `#` on the web. */
    arrived(): string | null | undefined } }
}

export const KEYS: Record<Slot, string> = { trips: "have-been.v1", previous: "have-been.v1.previous" };
const browser: Shelf = {
  read: (slot) => localStorage.getItem(KEYS[slot]),
  write(text) {
    const now = localStorage.getItem(KEYS.trips);
    if (now !== null) localStorage.setItem(KEYS.previous, now);
    localStorage.setItem(KEYS.trips, text);
  },
  setAside(slot) {
    localStorage.setItem(`have-been.damaged.${Date.now()}.${slot}`, localStorage.getItem(KEYS[slot])!);
    localStorage.removeItem(KEYS[slot]);
  },
};
// Methods of an Android bridge object only work when called on it, so it is never copied or destructured.
const shelf: Shelf = window.Android ?? browser;

/** "recovered" is the version before the last change; "lost" means neither version could be read. */
type Opened<T> = { trips: T | null; trouble?: "recovered" | "lost" };

export function openTrips<T>(parse: (text: string) => T): Opened<T> {
  let damaged = false;
  for (const slot of ["trips", "previous"] as const) {
    const text = shelf.read(slot);
    if (text == null) continue;
    let trips: T;
    try { trips = parse(text); } catch { shelf.setAside(slot); damaged = true; continue; }
    if (slot === "trips") return { trips };
    shelf.write(text);
    return { trips, trouble: "recovered" };
  }
  return { trips: null, trouble: damaged ? "lost" : undefined };
}
/** Whether there is a map here already, without opening it. */
export const hasTrips = () => { try { return shelf.read("trips") != null; } catch { return false; } };
/** The map as it was last saved, perhaps by another tab. */
export const readTrips = () => shelf.read("trips");
export const saveTrips = (text: string) => shelf.write(text);

/** On Android, a window "exported" event says whether the file was written. */
export function exportBackup(name: string, text: string) {
  if (window.Android) return window.Android.export(name, text);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
