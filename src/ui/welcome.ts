import type { Light } from "../light";
import { backup, lights } from "../map";
import { exportBackup } from "../trips";
import { h } from "./dom";
import { door } from "./door";
import { home } from "./home";
import { dot } from "./pieces";
import { settings } from "./settings";
import { above, backButton, globe, onBack, sheet } from "./stage";

/** Whether this is a browser tab on an iPhone or iPad. Only Apple's browsers have `standalone`, and Macs have no touch screen. */
export const inAppleTab = () => (navigator as { standalone?: boolean }).standalone === false && navigator.maxTouchPoints > 0;

function settle() {
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
}

/** What a map is, for someone who has never had one. */
export function welcome() {
  const line = (stay: number, text: string) => h("div", { className: "row" }, dot({ stay } as Light), h("p", { className: "grow" }, text));
  sheet("welcome", h("h1", {}, "Light up where you've been"),
    line(2, "Add a place, and the ground around it lights up."),
    line(5, "The longer you stayed, the further the light reaches."),
    line(0, "Places you only passed through glow, but don't count."),
    h("p", { className: "soft" }, "No account and no tracking."),
    h("div", { className: "acts" }, h("button", { className: "quiet", onclick: settings }, "Import"),
      h("button", { className: "go", onclick: () => (inAppleTab() ? keep(welcome, door) : door()) }, inAppleTab() ? "Next" : "Add a place")));
  settle();
  onBack(home);
}

/** How to add the page to an iPhone or iPad's Home Screen. `skip` is where to go without doing it, if that isn't back. */
export function keep(from: () => void, skip?: () => void) {
  const some = lights.length > 0, step = (text: string) => h("li", {}, h("span", {}, text));
  sheet("keep", h("header", {}, backButton(), h("h1", {}, "Add to your Home Screen")),
    h("p", {}, "Safari can delete your map if you don't use it for a week. On your Home Screen, it's kept."),
    h("ol", {}, some && step("Save a copy of your map, because the Home Screen starts with an empty one."),
      step("Tap Share. If you can't see it, tap the three dots first."),
      step("Choose Add to Home Screen, and leave Open as Web App on."),
      step(some ? "Open Have Been from there, and restore your copy from Settings." : "Open Have Been from there, and start your map.")),
    h("div", { className: "acts" }, some && h("button", { className: "go", onclick: () => exportBackup(`have-been-${new Date().toLocaleDateString("en-CA")}.json`, backup()) }, "Save a copy"),
      skip && h("button", { className: "line", onclick: skip }, "Carry on in this tab")));
  settle();
  onBack(from);
}
