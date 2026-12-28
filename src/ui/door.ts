import { geoDistance } from "d3-geo";
import { base, likely } from "../likely";
import { lightFor, lights, plural } from "../map";
import { closest, drawn, partsOf, rough } from "../outlines";
import { countryName, findCountries, findTowns } from "../places";
import { countries, type Country } from "../tally";
import { goRound, lift } from "./country";
import { h, icon } from "./dom";
import { home } from "./home";
import { enterPicks, nothing, row, searchField, small, townRow, whereabouts } from "./pieces";
import { backButton, body, globe, onBack, sheet, showing } from "./stage";

const known = drawn.filter((c) => countryName.has(c));
const pictures = new Map<string, Element>(), edges = new Map<string, [number, number][]>();
/** How far a country is from a spot. */
function away(code: string, spot: [number, number]) {
  let edge = edges.get(code);
  if (!edge) edges.set(code, (edge = partsOf(rough().get(code) ?? closest(code)).flat(2) as unknown as [number, number][]));
  return edge.reduce((d, c) => Math.min(d, geoDistance(c, spot)), Infinity);
}
const kind = (c?: Country) => (!c ? "dark" : c.been ? "been" : c.lights.every((l) => l.faint) ? "faint" : "");

/** Whether the globe has been turned by hand since the list opened. */
let turned = false;
globe.canvas.addEventListener("pointerdown", () => { turned = true; });

/** The countries ticked, in order, while choosing several. */
let ticks: Set<string> | null = null;
const done = () => {
  ticks = null;
  home();
};

/**
 * The one way in: every country, likeliest first, with search on top. Turning the globe puts the nearest first instead.
 * Several can be ticked, to go round them one after another.
 */
export function door() {
  const list = h("div", { className: "hits" }), lit = new Map(countries(lights).map((c) => [c.code, c]));
  let turn = 0;
  turned = false;
  const go = (code: string) => () => {
    field.blur();
    void lift(code, door);
  };
  /** Whether something was ticked since the last search, so the next one starts afresh. */
  let ticked = false;
  const start = h("button", { className: "go", onclick: () => goRound([...ticks!], door, done) }), acts = h("div", { className: "acts last" }, start);
  const count = () => {
    many.setAttribute("aria-pressed", String(!!ticks));
    acts.hidden = !ticks;
    start.disabled = !ticks?.size;
    start.textContent = ticks?.size ? `Choose places in ${plural(ticks.size, "country", "countries")}` : "Tick some countries";
  };
  const many = icon("ticks", "Choose several countries", () => {
    ticks = ticks ? null : new Set();
    count();
    search(field.value.trim());
  });
  const tickable = (code: string, slot: Node, note: string, cls: string) => {
    const box = h("input", { type: "checkbox", checked: ticks!.has(code), onchange: () => {
      if (box.checked) ticks!.add(code);
      else ticks!.delete(code);
      ticked = !!field.value;
      field.blur();
      count();
    } });
    // No id, because Cloudflare's analytics can report one.
    return h("label", { className: "top" }, h("span", { className: `row ${cls}` }, slot, h("span", { className: "grow" }, countryName.get(code)!), h("span", { className: "soft num" }, note)), box);
  };
  const country = (code: string, why = "") => {
    const c = lit.get(code), slot = h("span", { className: "slot" });
    slot.dataset.code = code;
    if (ticks) return tickable(code, slot, why || (c?.been ? c.note.replace(" lit", "") : ""), kind(c));
    return row(slot, countryName.get(code)!, c?.been ? c.note.replace(" lit", "") : "", go(code), kind(c));
  };
  // Outlines take a moment to draw, so they arrive a few at a time.
  const fill = () => {
    const id = ++turn, slots = [...list.querySelectorAll<HTMLElement>(".slot")];
    const some = () => {
      if (id !== turn) return;
      const end = performance.now() + 5;
      while (slots.length && performance.now() < end) {
        const slot = slots.shift()!, code = slot.dataset.code!;
        if (!pictures.has(code)) pictures.set(code, small(code));
        slot.replaceChildren(pictures.get(code)!);
      }
      if (slots.length) requestAnimationFrame(some);
    };
    some();
  };
  const order = () => {
    const from = turned ? globe.aim() : (base() ?? globe.aim()), { lon, lat } = from, over = globe.country(lon, lat);
    const all = known.map((code) => {
      const d = code === over ? -1 : away(code, [lon, lat]);
      return { code, d: turned || d < 0 ? d : -likely(code, d) };
    }).sort((a, b) => a.d - b.d);
    const codes = new Set([...(ticks ?? []), ...all.map(({ code }) => code)]);
    list.replaceChildren(...[...codes].map((code) => country(code)));
    fill();
  };
  const search = (text: string) => {
    body.scrollTop = 0;
    ticked = false;
    if (!text) return order();
    const lands = findCountries(text).filter((c) => known.includes(c)).slice(0, 4), found = findTowns(text, 7), none = text.length > 1 && !lands.length && !found.length ? [nothing()] : [];
    if (ticks) {
      // Only countries are ticked, so a town finds the one it is in.
      const why = new Map(lands.map((c) => [c, ""]));
      for (const t of found) if (!why.has(t.country)) why.set(t.country, t.name);
      list.replaceChildren(...[...why].map(([c, w]) => country(c, w)), ...none);
      return fill();
    }
    list.replaceChildren(...lands.map((c) => country(c)), ...found.map((t) => townRow(t, whereabouts(t), () => {
      field.blur();
      void lift(t.country, door, lightFor(t));
    })), ...none);
    fill();
  };
  const field = searchField("Where have you been?", "Search for a country or town", search);
  const afresh = () => {
    if (!ticked) return;
    field.value = "";
    search("");
  };
  field.onfocus = afresh;
  enterPicks(field, list, () => {
    // Ready for the next to be typed.
    if (!ticks) return;
    field.focus();
    afresh();
  });
  count();
  sheet("door", h("div", { className: "find" }, backButton("Close"), field, many), list, acts);
  order();
  globe.settle();
  void globe.slide(0.27);
  onBack(done);
  globe.onRest = () => { if (showing() === "door" && !field.value && turned && body.scrollTop < 8) order(); };
}
