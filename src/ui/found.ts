import type { Light } from "../light";
import { stayName } from "../tally";
import { canUndo, gather, lights, offers, places, plural, readBackup, settled, trouble, type Offer, undo as undoMap } from "../map";
import { countryName } from "../places";
import { readTimeline, staysIn } from "../timeline";
import { h, toast } from "./dom";
import { home, sweep } from "./home";
import { dot } from "./pieces";
import { settings } from "./settings";
import { above, backButton, globe, onBack, sheet, showing } from "./stage";

let turn = 0;
/** The app's own files are far smaller than this, in bytes, and Timeline exports are mostly far bigger. */
const SMALL = 5e6;
/** Whether an offer starts ticked: anywhere they did more than pass through. */
const meant = (f: Offer) => f.light.stay > 0;

/** Reads a Timeline export or one of the app's own files, and asks which of its places to light. */
export async function look(file: Blob) {
  const id = ++turn, bar = h("span", { className: "bar", style: "--n:0" }), here = () => id === turn && showing() === "found";
  const say = (text: string) => { if (here()) { settings(); toast(text); } };
  sheet("found", h("header", {}, backButton(), h("h1", {}, "Reading your places")), bar);
  onBack(settings);
  try {
    const own = file.size < SMALL ? readBackup(await file.text()) : null;
    const history = own ? null : await readTimeline(file, (n) => { bar.style.setProperty("--n", String(n)); return here(); });
    if (!here()) return;
    if (!own && !history) return say("That can't be read. It has to be an Everywhere I Glow file, or a complete Timeline export from Android. Ones from an iPhone or Google Takeout are different.");
    const all = own ? settled(own) : staysIn(history!), fresh = offers(all);
    if (!all.length) return say("There are no places in that file.");
    if (!fresh.length) return say("Everywhere in that file is already on your map.");
    choose(fresh, all.length - fresh.length, settings);
  } catch (e) {
    console.error("Could not read the import", e);
    say("That file couldn't be read. Nothing changed.");
  }
}

/** Asks which places to light from a map that arrived by itself. */
export function bring(some: Light[]) {
  turn++;
  const all = settled(some), fresh = offers(all);
  if (!fresh.length) {
    home();
    return toast("Everywhere on that map is already on yours.");
  }
  choose(fresh, all.length - fresh.length, home);
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
}

function choose(fresh: Offer[], had: number, from: () => void) {
  const chosen = new Set(fresh.filter(meant)), groups = Map.groupBy(fresh, (f) => f.light.country);
  const go = h("button", { className: "go", onclick: () => light([...chosen].map((f) => f.light)) });
  const count = () => {
    go.textContent = chosen.size ? `Light up ${places(chosen.size)}` : "Nothing chosen";
    go.disabled = !chosen.size;
  };
  const tick = (label: string, onchange: (on: boolean) => void) => {
    const box = h("input", { type: "checkbox", "aria-label": label, onchange: () => { onchange(box.checked); count(); } });
    return box;
  };
  const group = ([code, some]: [string, Offer[]]) => {
    const name = countryName.get(code)!, list = h("div", { className: "within", hidden: true }), boxes = new Map<Offer, HTMLInputElement>();
    const set = (f: Offer, on: boolean) => { if (on) chosen.add(f); else chosen.delete(f); };
    const tally = h("span", { className: "soft num" });
    const all = tick(name, (on) => {
      // Ticking a country leaves out where they only passed through, unless that is all there is.
      const longer = some.some(meant);
      for (const f of some) set(f, on && (!longer || meant(f)));
      level();
    });
    const level = () => {
      const n = some.filter((f) => chosen.has(f)).length;
      all.checked = n > 0;
      all.indeterminate = n > 0 && n < some.length;
      tally.textContent = `${n} of ${some.length}`;
      for (const [f, box] of boxes) box.checked = chosen.has(f);
    };
    const open = h("button", { className: "row", "aria-expanded": "false", onclick: () => {
      if (!boxes.size) list.append(...some.map((f) => {
        const box = tick(f.light.name, (on) => { set(f, on); level(); });
        boxes.set(f, box);
        return h("label", { className: "row" }, dot(f.light), h("span", { className: "grow" }, f.light.name), h("span", { className: "soft" }, stayName(f.light), f.was && h("small", {}, `was ${stayName(f.was).toLowerCase()}`)), box);
      }));
      list.hidden = !list.hidden;
      open.setAttribute("aria-expanded", String(!list.hidden));
      level();
    } }, h("span", { className: "grow" }, name), tally);
    level();
    return h("div", { className: "group" }, h("div", { className: "top" }, open, all), list);
  };
  const order = [...groups].sort((a, b) => Math.max(...b[1].map((f) => f.light.stay)) - Math.max(...a[1].map((f) => f.light.stay)) || b[1].length - a[1].length);
  for (const [, some] of order) some.sort((a, b) => b.light.stay - a.light.stay || a.light.name.localeCompare(b.light.name));
  count();
  sheet("found", h("header", {}, backButton(), h("h1", {}, "Places to add")),
    h("p", { className: "soft" }, `${places(fresh.length)} in ${plural(groups.size, "country", "countries")}.${had ? ` Another ${had} ${had === 1 ? "is" : "are"} already on your map.` : ""}${fresh.every(meant) ? "" : " Places you only passed through aren't ticked."}`),
    h("div", {}, ...order.map(group)), h("div", { className: "acts last" }, go));
  onBack(from);
}

/** Lights many places at once, and offers to take them back. */
export function light(some: Light[], by: "import" | "addition" = "import") {
  gather(some, by);
  home();
  void sweep();
  if (!trouble) toast(`Lit up ${places(some.length)}.`, canUndo() ? { name: "Undo", go: undo } : undefined);
}
export function undo() {
  undoMap();
  home();
  if (!trouble) toast(`Your map is back to its ${places(lights.length)}.`);
}
