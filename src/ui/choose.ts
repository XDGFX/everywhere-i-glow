import { clamp } from "../globe/vector";
import { STAYS, makesBeen, type Light } from "../light";
import { draft, isSaved, lightFor, lights, put, remove, replace, saved, setDraft } from "../map";
import { findTowns, towns, type Town } from "../places";
import { isWhole, whole } from "../share";
import * as sound from "../sound";
import { country, stayName } from "../tally";
import { celebrate } from "./celebrate";
import { about, cross, label, onward, open, round } from "./country";
import { h, toast } from "./dom";
import { dot, enterPicks, nothing, row, searchField, townRow, whereabouts } from "./pieces";
import { backButton, island, isle, onBack, sheet } from "./stage";

const orNothing = (rows: HTMLElement[]) => (rows.length ? rows : [nothing()]);

/** Choosing a town in the country on show, by name or by tapping the island. */
export function add(from: () => void) {
  const code = open, list = h("div", { className: "hits" }), again = () => {
    add(from);
    label();
  };
  // Somewhere like Hong Kong may be looked for in the country next to it.
  const elsewhere = (text: string) => findTowns(text, 7).map((t) => townRow(t, whereabouts(t), () => {
    field.blur();
    void cross(lightFor(t));
  }));
  const show = (all: Town[], text = "") => list.replaceChildren(...all.map((t) => townRow(t, t.region, () => {
    field.blur();
    pick(lightFor(t), again);
  })), ...(all.length ? [] : orNothing(elsewhere(text))));
  const known = towns().filter((t) => t.country === code).slice(0, 60).filter((t) => !saved(t)).slice(0, 20);
  const field = searchField("Search, or tap the map", "Search for a town", (text) => (text ? show(findTowns(text, 7, code), text) : rest()));
  enterPicks(field, list);
  /** Before anything is typed. Going round several countries, the stays so far are here too. */
  const rest = () => {
    show(known);
    if (round) list.prepend(...country(code, lights).lights.map((l) => row(dot(l), l.name, stayName(l), () => pick(l, again))));
  };
  sheet("add", h("div", { className: "find" }, backButton(), field), list, round && h("div", { className: "acts last" }, onward()));
  rest();
  onBack(from);
}

/** Choosing a stay. The island shows the choice as the slider moves. */
export function pick(light: Light, from: () => void) {
  const before = isSaved(light), l = { ...light, stay: light.stay < 0 ? 2 : light.stay }, code = l.country, last = STAYS.length - 1;
  /** Whether this would be the first remembered stay here. */
  const first = !lights.some((x) => x.country === code && makesBeen(x));

  // The knob only ever rests on a stay. The island is drawn lightly while it moves and once in full when it stops.
  let at = l.stay, goal = at, run = 0;
  const reach = (v: number) => {
    const i = Math.min(last - 1, Math.floor(v));
    return STAYS[i].reach + (STAYS[i + 1].reach - STAYS[i].reach) * (v - i);
  };
  const name = h("b"), along = (v: number) => `calc(30px + (100% - 60px)*${v / last})`;
  const input = h("input", { type: "range", min: "0", max: String(last), step: "0.01", value: String(at), "aria-label": "How long?" });
  const dial = h("div", {}, input, ...STAYS.map((_, i) => h("i", { style: `left:${along(i)}` })));
  setDraft(l);
  // Somewhere far-flung, like Easter Island, is only in the picture once it is chosen.
  if (!island.has(l)) island.show(code);
  const paint = () => {
    l.stay = Math.round(at);
    setDraft(l);
    name.textContent = STAYS[l.stay].name;
    input.value = String(at);
    input.setAttribute("aria-valuetext", STAYS[l.stay].name);
    dial.className = `dial${l.faint ? " cool" : ""}`;
    dial.style.setProperty("--at", along(at));
    dial.style.setProperty("--r", `${7 + 4.2 * at}px`);
    island.pulse = { id: l.id, reach: reach(at) / STAYS[l.stay].reach, bead: 1.2 + at * 0.12, flood: 0, fresh: first };
    island.redraw();
  };
  const move = (to: number) => {
    if (to !== goal) sound.tick(to, l.faint);
    goal = to;
    const id = ++run, was = at, start = performance.now();
    const go = (now: number) => {
      if (id !== run || draft !== l) return;
      const t = clamp((now - start) / 200);
      at = was + (to - was) * (1 - (1 - t) ** 3);
      island.busy = true;
      paint();
      if (t < 1) return void requestAnimationFrame(go);
      setTimeout(() => {
        if (id !== run || draft !== l) return;
        island.busy = false;
        island.redraw();
      }, 160);
    };
    requestAnimationFrame(go);
  };
  input.oninput = () => {
    const to = Math.round(+input.value);
    input.value = String(at);
    if (to !== goal) move(to);
  };
  input.onkeydown = (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    move(clamp(goal + by, 0, last));
  };

  const faint = h("input", { type: "checkbox", checked: !!l.faint, onchange: () => {
    if (faint.checked) l.faint = true;
    else delete l.faint;
    sound.tick(goal, l.faint);
    paint();
  } });
  const when = h("input", { className: "field small", value: l.when ?? "", placeholder: "When", autocomplete: "off", "aria-label": "When" });
  const done = () => {
    setDraft(null);
    island.still();
  };
  const back = () => {
    done();
    about(code);
    label();
  };
  const save = () => {
    // The button can still be pressed while the sheet slides away.
    if (draft !== l) return;
    // The knob may still be on its way.
    l.stay = goal;
    const text = when.value.trim(), was = country(code, lights).share;
    if (text) l.when = text;
    else delete l.when;
    if (before) {
      replace(l);
      if (!round && !isWhole(was) && whole(code, lights)) return void celebrate(l, false, was, "");
      return back();
    }
    const { now, say } = put(l);
    // Going round several countries, each place is only a moment.
    if (now && round) sound.light(now);
    else if (now) return void celebrate(now, first && makesBeen(now), was, say);
    back();
    toast(say);
  };
  const forget = () => {
    if (draft !== l) return;
    remove(l);
    sound.dark();
    back();
    toast(`${l.name} is dark again.`);
  };
  sheet("pick", h("header", {}, backButton(), h("h1", {}, l.name)), h("p", { className: "say" }, h("span", {}, "How long?"), name), dial,
    h("label", { className: "switch" }, h("span", {}, "I don't really remember it"), faint), when,
    h("div", { className: "acts" }, before && h("button", { className: "quiet", onclick: forget }, "Remove"), h("button", { className: "go", onclick: save }, before ? "Save" : "Light it up")));
  paint();
  if (!isle.hidden) label();
  onBack(() => {
    done();
    from();
    label();
  });
}
