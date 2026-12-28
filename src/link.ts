import { packShared, unpackShared } from "./carry";
import type { Light } from "./light";

const NAME = "see", SYNC = "sync", SITE = "https://everywhereiglow.app/";
/** The Android app, or a page opened from a file, has no address of its own to give. */
const base = () => (!window.Android && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : SITE);

/** A link that shows a map to whoever opens it. */
export const linkTo = (lights: Light[]) => `${base()}#${NAME}=${packShared(lights)}`;
/** A link that syncs whatever opens it with this device. */
export const syncLink = (code: string) => `${base()}#${SYNC}=${code}`;

const text = () => new URLSearchParams(location.hash.slice(1)).get(NAME);
export const hasSharedMap = () => text() !== null;
/** The shared map in the page's address, which stays there so that opening the page again shows it again. Null if it can't be read, and undefined if there isn't one. */
export function sharedMap(): Light[] | null | undefined {
  const packed = text();
  if (packed === null) return;
  const lights = unpackShared(packed);
  if (!lights) leaveAddress();
  return lights;
}
/** Takes what follows # out of the address. */
export const leaveAddress = () => history.replaceState(null, "", location.pathname + location.search);

/** What has arrived and hasn't been dealt with: a map or a sync code, still as text. */
let came: { map?: string; sync?: string } = {};
/** Looks for something new in the address, or handed to the Android app. It is taken out of the address straight away. */
export function look() {
  const found = new URLSearchParams((window.Android ? window.Android.arrived() : location.hash.slice(1)) ?? ""), map = found.get("map"), sync = found.get(SYNC);
  if (map) came.map = map;
  if (sync) came.sync = sync;
  if ((map || sync) && !window.Android) leaveAddress();
}
/** Takes what has arrived, once. */
export function arrived() {
  const all = came;
  came = {};
  return all;
}
