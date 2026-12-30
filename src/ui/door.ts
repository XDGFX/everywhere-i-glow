import { geoDistance } from "d3-geo";
import { base, likely } from "../likely";
import { lightFor, lights, plural } from "../map";
import { closest, drawn, partsOf, rough } from "../outlines";
import { continentOf, countryName, findCountries, findTowns, official } from "../places";
import { continents, countries, type Country } from "../tally";
import { goRound, lift } from "./country";
import { calm, h, icon } from "./dom";
import { rise, slide, type Drawer } from "./drawer";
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

/** How many countries to suggest above the continents. */
const SUGGESTED = 4;
/** The one continent whose countries are on show, or nothing. */
let opened = "";

/** The countries ticked, in order, while choosing several. */
let ticks: Set<string> | null = null;
const done = () => {
  ticks = null;
  home();
};

/**
 * The one way in: a few suggestions, then every country by continent, with search on top. Turning the globe suggests the
 * nearest instead. Several can be ticked, to go round them one after another. Coming back to it, it is still scrolled down to `at`.
 */
export function door(at?: number) {
  if (at === undefined) opened = "";
  const list = h("div", { className: "hits" }), lit = new Map(countries(lights).map((c) => [c.code, c]));
  let turn = 0;
  turned = false;
  /** Back to this list as it is now. */
  const again = () => {
    const at = field.value ? 0 : body.scrollTop;
    return () => door(at);
  };
  const go = (code: string) => () => {
    field.blur();
    void lift(code, again());
  };
  /** Whether something was ticked since the last search, so the next one starts afresh. */
  let ticked = false;
  const start = h("button", { className: "go", onclick: () => goRound([...ticks!], again(), done) }), acts = h("div", { className: "acts last" }, start);
  const count = () => {
    many.setAttribute("aria-pressed", String(!!ticks));
    acts.hidden = !ticks;
    start.disabled = !ticks?.size;
    start.textContent = ticks?.size ? `Choose places in ${plural(ticks.size, "country", "countries")}` : "Tick some countries";
  };
  const many = icon("ticks", "Choose several countries", () => {
    ticks = ticks ? null : new Set();
    count();
    if (field.value.trim()) search(field.value.trim());
    else {
      // What they were looking at stays where it is.
      const at = body.scrollTop, was = heading.getBoundingClientRect().top;
      order();
      body.scrollTop = at && at + heading.getBoundingClientRect().top - was;
    }
    if (!ticks || calm()) return;
    const { top, bottom } = body.getBoundingClientRect();
    const boxes = [...list.querySelectorAll("input")].filter((b) => { const r = b.getBoundingClientRect(); return r.bottom > top && r.top < bottom; });
    boxes.forEach((b, i) => b.animate([{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1 }], { duration: 300, delay: i * 24, easing: "cubic-bezier(.3,1.5,.5,1)", fill: "backwards" }));
    acts.animate([{ opacity: 0, transform: "translateY(100%)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.7,.2,1)" });
  });
  const tickable = (code: string, slot: Node, note: string, cls: string) => {
    const box = h("input", { type: "checkbox", value: code, checked: ticks!.has(code), onchange: () => {
      if (box.checked) ticks!.add(code);
      else ticks!.delete(code);
      // A suggestion is also listed under its continent.
      for (const twin of list.querySelectorAll<HTMLInputElement>("input")) if (twin.value === code) twin.checked = box.checked;
      if (!calm()) box.animate([{ scale: 0.75 }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(.3,1.8,.5,1)" });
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
    const id = ++turn, slots = [...list.querySelectorAll<HTMLElement>(".slot:empty")];
    const some = () => {
      if (id !== turn) return;
      const end = performance.now() + 5;
      while (slots.length && performance.now() < end) {
        const slot = slots.shift()!, code = slot.dataset.code!;
        if (!pictures.has(code)) pictures.set(code, small(code));
        slot.replaceChildren(pictures.get(code)!.cloneNode(true));
      }
      if (slots.length) requestAnimationFrame(some);
    };
    some();
  };
  const drawers = new Map<string, Drawer>();
  const continent = ({ name, all, been, lit }: ReturnType<typeof continents>[number]) => {
    const head = row(null, name, all ? `${been} of ${all}` : lit ? "Been" : "", () => {
      const shut = opened;
      opened = shut === name ? "" : name;
      if (opened) stock(name);
      slide(find, drawers.get(opened), drawers.get(shut), () => drawers.get(shut)!.list.replaceChildren());
      fill();
    }, "opens");
    const within = h("div", { hidden: name !== opened }), group = h("div", { className: "group" }, head, within);
    head.setAttribute("aria-expanded", String(name === opened));
    drawers.set(name, { group, head, list: within });
    if (name === opened) stock(name);
    return group;
  };
  /** Puts a continent's countries in its drawer. */
  const stock = (name: string) => {
    const here = known.filter((code) => continentOf.get(code) === name).sort((a, b) => countryName.get(a)!.localeCompare(countryName.get(b)!, "en-AU"));
    const counted = here.filter((code) => official.has(code)), others = here.filter((code) => !official.has(code));
    drawers.get(name)!.list.replaceChildren(...counted.map((code) => country(code)),
      ...(counted.length && others.length ? [h("h2", {}, "Other places")] : []), ...others.map((code) => country(code)));
  };
  /** Heads the continents. */
  const heading = h("h2", {}, "By continent");
  /** What was last suggested. */
  let hinted = "";
  const order = () => {
    const from = turned ? globe.aim() : (base() ?? globe.aim()), { lon, lat } = from, over = globe.country(lon, lat);
    const all = known.map((code) => {
      const d = code === over ? -1 : away(code, [lon, lat]);
      return { code, d: turned || d < 0 ? d : -likely(code, d) };
    }).sort((a, b) => a.d - b.d).map(({ code }) => code);
    // Somewhere they have been is only worth suggesting if they live there, or have turned the globe to it.
    const some = all.filter((code) => !ticks?.has(code) && (turned || code === over || !lit.get(code)?.been)).slice(0, SUGGESTED);
    const part = (name: string, codes: string[]) => (codes.length ? [h("h2", {}, name), ...codes.map((code) => country(code))] : []);
    const hints = part(turned ? "Nearest" : "Suggestions", some), parts = continents(lights).map(continent);
    list.replaceChildren(...part("Chosen", [...(ticks ?? [])]), ...hints, heading, ...parts);
    fill();
    // On the way in everything arrives, and after that only new suggestions do.
    if (!hinted && at === undefined) rise([...hints, heading, ...parts], 120);
    else if (hinted && hinted !== some.join()) rise(hints);
    hinted = some.join();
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
      void lift(t.country, again(), lightFor(t));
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
  const find = h("div", { className: "find" }, backButton("Close"), field, many);
  sheet("door", find, list, acts);
  order();
  body.scrollTop = at ?? 0;
  globe.settle();
  void globe.slide(0.27);
  onBack(done);
  globe.onRest = () => { if (showing() === "door" && !field.value && turned && body.scrollTop < 8) order(); };
}
