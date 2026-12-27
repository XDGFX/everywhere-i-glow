import { STAYS, type Light } from "../light";
import { stayName } from "../tally";
import { canUndo, gather, lights, news, places, trouble, undo as undoMap } from "../map";
import { countryName } from "../places";
import { readTimeline, staysIn } from "../timeline";
import { h, toast } from "./dom";
import { home } from "./home";
import { dot } from "./pieces";
import { settings } from "./settings";
import { backButton, globe, onBack, sheet, showing } from "./stage";

const lands = (n: number) => `${n} ${n === 1 ? "country" : "countries"}`;
let turn = 0;

/** Reads a Timeline export and asks which of its places to light. */
export async function look(file: Blob) {
  const id = ++turn, bar = h("span", { className: "bar", style: "--n:0" }), here = () => id === turn && showing() === "found";
  const say = (text: string) => { if (here()) { settings(); toast(text); } };
  sheet("found", h("header", {}, backButton(), h("h1", {}, "Reading your Timeline")), bar);
  onBack(settings);
  try {
    const history = await readTimeline(file, (n) => { bar.style.setProperty("--n", String(n)); return here(); });
    if (!here()) return;
    if (!history) return say("That isn't a whole Timeline export from Android. Nothing changed.");
    const found = staysIn(history), fresh = news(found);
    if (!found.length) return say("There are no places in that Timeline.");
    if (!fresh.length) return say("Everywhere in that Timeline is already on your map.");
    choose(fresh, found.length - fresh.length);
  } catch (e) {
    console.error("Could not read the Timeline", e);
    say("That Timeline couldn't be read. Nothing changed.");
  }
}

function choose(fresh: ReturnType<typeof news>, had: number) {
  const chosen = new Set(fresh.filter((f) => f.light.stay > 0)), groups = Map.groupBy(fresh, (f) => f.light.country);
  const go = h("button", { className: "go", onclick: () => light([...chosen].map((f) => f.light)) });
  const count = () => {
    go.textContent = chosen.size ? `Light up ${places(chosen.size)}` : "Nothing chosen";
    go.disabled = !chosen.size;
  };
  const tick = (label: string, onchange: (on: boolean) => void) => {
    const box = h("input", { type: "checkbox", "aria-label": label, onchange: () => { onchange(box.checked); count(); } });
    return box;
  };
  const group = ([code, some]: [string, typeof fresh]) => {
    const name = countryName.get(code)!, list = h("div", { className: "within", hidden: true }), boxes = new Map<(typeof fresh)[number], HTMLInputElement>();
    const set = (f: (typeof fresh)[number], on: boolean) => { if (on) chosen.add(f); else chosen.delete(f); };
    const tally = h("span", { className: "soft num" });
    const all = tick(name, (on) => {
      // Ticking a country leaves out where they only passed through, unless that is all there is.
      const been = some.filter((f) => f.light.stay > 0);
      for (const f of some) set(f, on && (!been.length || f.light.stay > 0));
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
        return h("label", { className: "row" }, dot(f.light), h("span", { className: "grow" }, f.light.name), h("span", { className: "soft" }, stayName(f.light), f.was && h("small", {}, `was ${STAYS[f.was.stay].name.toLowerCase()}`)), box);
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
  sheet("found", h("header", {}, backButton(), h("h1", {}, "From your Timeline")),
    h("p", { className: "soft" }, `${places(fresh.length)} in ${lands(groups.size)}.${had ? ` Another ${had} ${had === 1 ? "is" : "are"} already on your map.` : ""} Places you only passed through aren't ticked.`),
    h("div", {}, ...order.map(group)), h("div", { className: "acts last" }, go));
  onBack(settings);
}

function light(some: Light[]) {
  gather(some);
  home();
  void globe.sweep();
  if (!trouble) toast(`Lit up ${places(some.length)} from your Timeline.`, canUndo() ? { name: "Undo", go: undo } : undefined);
}
export function undo() {
  undoMap();
  home();
  if (!trouble) toast(`Your map is back to its ${places(lights.length)}.`);
}
