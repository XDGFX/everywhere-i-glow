import qrcode from "qrcode-generator";
import { pack, unpackMap } from "../carry";
import { hasSharedMap } from "../link";
import { backup, lights, places, restore, setDraft, trouble, viewing } from "../map";
import { exportBackup } from "../trips";
import { drop, open } from "./country";
import { drawing, h, toast } from "./dom";
import { bring, undo } from "./found";
import { home } from "./home";
import { above, backButton, globe, hint, onBack, onGone, sheet, showing } from "./stage";
import { leaveWelcome } from "./welcome";

const APP = "io.github.xdgfx.everywhereiglow";
export const PLAY = `https://play.google.com/store/apps/details?id=${APP}`;
/** Whether the app is on Google Play yet. Until then, nothing on the web mentions it. */
const ON_PLAY = false;
/** The longest map a QR code still scans easily with, about 140 places. */
const LONGEST = 1000;

/** Only Apple's browsers have `standalone`, and Macs have no touch screen. */
const { standalone } = navigator as { standalone?: boolean };
/** Whether this is a browser tab on an iPhone or iPad. */
export const inAppleTab = () => standalone === false && navigator.maxTouchPoints > 0;
/** Whether the Android app would be news: any browser that isn't Apple's on a phone or tablet. */
export const canGetApp = () => ON_PLAY && !window.Android && !inAppleTab() && !standalone;
export const onAndroid = () => /Android/.test(navigator.userAgent);

export const saveCopy = () => exportBackup(`everywhere-i-glow-${new Date().toLocaleDateString("en-CA")}.json`, backup());

function settle() {
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
}
const bareAddress = () => location.pathname + location.search;

/** How to add the page to an iPhone or iPad's Home Screen, which keeps the address it's added from. So while this shows, the map is in it. */
export function keep(from: () => void) {
  const some = lights.length > 0, step = (text: string) => h("li", {}, h("span", {}, text));
  had = lights.length;
  sheet("keep", h("header", {}, backButton(), h("h1", {}, "Keep your map")),
    h("p", {}, "Safari can delete your map if you don't use it for a week. On your Home Screen, it's kept."),
    h("ol", {}, step("Tap Share. If you can't see it, tap the three dots first."),
      step("Choose Add to Home Screen, and leave Open as Web App on."),
      step(some ? "Open Everywhere I Glow from there. Your map should already be in it." : "Open Everywhere I Glow from there, and start your map.")),
    some && h("p", { className: "soft after" }, "If it ever opens empty, restore a saved copy from Settings."),
    some && h("div", { className: "acts" }, h("button", { className: "line", onclick: saveCopy }, "Save a copy")));
  if (some) {
    history.replaceState(null, "", `#map=${pack(lights)}`);
    onGone(() => history.replaceState(null, "", bareAddress()));
  }
  settle();
  onBack(from);
}

function code(text: string) {
  const qr = qrcode(0, "L"), edge = 4;
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + edge} ${y + edge}h1v1h-1z`;
  return h("div", { className: "code", role: "img", "aria-label": "QR code" }, drawing(d, `0 0 ${n + 2 * edge} ${n + 2 * edge}`));
}

/** Getting the Android app and taking the map there, on this phone or from a computer by QR code. */
export function getApp(from: () => void, name = "Get the Android app") {
  const some = lights.length > 0, packed = some ? pack(lights) : "";
  const top = [h("header", {}, backButton(), h("h1", {}, name)), h("p", {}, "The Android app works offline, and your phone can back up your map.")];
  had = lights.length;
  passed();
  if (onAndroid()) {
    sheet("app", ...top,
      some && h("ol", {}, h("li", {}, h("span", {}, "Install it from Google Play.")), h("li", {}, h("span", {}, "Come back here and tap Bring my map."))),
      h("div", { className: "acts" }, h("a", { className: "go", href: PLAY, rel: "noreferrer" }, "Google Play"),
        // Handed from the browser straight to the app, so it never leaves the phone.
        some && h("a", { className: "line", href: `intent://map/${packed}#Intent;scheme=everywhereiglow;package=${APP};end` }, "Bring my map")));
  } else {
    // A page opened from a file has no address a phone could reach.
    const carries = some && packed.length <= LONGEST && /^https?:$/.test(location.protocol);
    sheet("app", ...top, code(carries ? `${location.origin}${bareAddress()}#map=${packed}` : PLAY),
      h("p", { className: "scan" }, carries ? "Scan with your phone to open your map there." : some ? "Scan with your phone. To move your map, save a copy here and restore it there." : "Scan with your phone."),
      some && !carries && h("div", { className: "acts" }, h("button", { className: "line", onclick: saveCopy }, "Save a copy")));
  }
  settle();
  onBack(from);
}

const PASSED = "have-been.passed";
/** Remembers not to bring it up again. A browser that can't is asked again next time. */
const passed = () => { try { localStorage.setItem(PASSED, "1"); } catch {} };
const isPassed = () => { try { return !!localStorage.getItem(PASSED); } catch { return false; } };

/** How many places there were when this last came up. */
let had = lights.length;
/** Once there's a map worth keeping, suggests somewhere better for it than a browser tab. Returns whether it did. */
export function nudge() {
  const grew = lights.length > had, apple = inAppleTab();
  had = lights.length;
  // Safari's is urgent. The app can wait until they've found their way around.
  if (!grew || isPassed() || !(apple || (canGetApp() && lights.length > 1))) return false;
  if (apple) hint("Safari can delete your map if you're away for a week.", { name: "Keep it on your Home Screen", go: () => keep(home), close: passed });
  else hint("Keep your map on your phone.", { name: "Get the Android app", go: () => getApp(home), close: passed });
  return true;
}

/** A map that came in the link, or was handed to the Android app. Taken once. */
function arrived() {
  const text = window.Android ? window.Android.arrived() : new URLSearchParams(location.hash.slice(1)).get("map");
  if (!text) return null;
  if (!window.Android) history.replaceState(null, "", bareAddress());
  return unpackMap(text);
}
/**
 * Takes in a map that has arrived, straight away if there's nothing here yet. `fresh` is when nothing has ever been saved.
 * Returns what to do once the globe is in view, if there is anything.
 */
export function land(fresh: boolean): (() => void) | undefined {
  const came = arrived();
  if (!came?.length) return;
  // The Home Screen opens the same address every time, so only its first is news.
  if (standalone && !fresh) return;
  if (lights.length) return () => {
    tidy();
    bring(came);
  };
  restore(came);
  return () => {
    if (showing()) tidy();
    if (inAppleTab()) keep(home);
    else if (canGetApp() && onAndroid()) getApp(home);
    else home();
    if (!trouble) toast(`Added ${places(lights.length)}.`, { name: "Undo", go: undo });
  };
}
/** Leaves whatever is on show, for something that can turn up at any time. */
function tidy() {
  setDraft(null);
  leaveWelcome();
  if (open) drop();
}
for (const e of ["arrived", "hashchange"]) addEventListener(e, () => {
  // A shared map and the person's own are never open in the same page.
  if (viewing || hasSharedMap()) return location.reload();
  const then = land(false);
  if (!then) return;
  leaveWelcome();
  then();
});
