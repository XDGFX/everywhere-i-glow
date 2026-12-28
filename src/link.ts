import { packShared, unpackShared } from "./carry";
import type { Light } from "./light";

const NAME = "see", SITE = "https://everywhereiglow.app/";

/** A link that shows a map to whoever opens it. The Android app, or a page opened from a file, has no address of its own to give. */
export const linkTo = (lights: Light[]) =>
  `${!window.Android && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : SITE}#${NAME}=${packShared(lights)}`;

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
/** Takes the shared map out of the address. */
export const leaveAddress = () => history.replaceState(null, "", location.pathname + location.search);
