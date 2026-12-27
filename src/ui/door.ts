import { geoDistance } from "d3-geo";
import { base, likely } from "../likely";
import { lightFor, lights } from "../map";
import { closest, drawn, partsOf, rough } from "../outlines";
import { countryName, findCountries, findTowns } from "../places";
import { countries, type Country } from "../tally";
import { lift } from "./country";
import { h } from "./dom";
import { home } from "./home";
import { enterPicks, nothing, row, searchField, small, townRow } from "./pieces";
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

/** The one way in: every country, likeliest first, with search on top. Turning the globe puts the nearest first instead. */
export function door() {
  const list = h("div", { className: "hits" }), lit = new Map(countries(lights).map((c) => [c.code, c]));
  let turn = 0;
  turned = false;
  const go = (code: string) => () => {
    field.blur();
    void lift(code, door);
  };
  const country = (code: string) => {
    const c = lit.get(code), slot = h("span", { className: "slot" });
    slot.dataset.code = code;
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
    list.replaceChildren(...all.map(({ code }) => country(code)));
    fill();
  };
  const field = searchField("Where have you been?", "Search for a country or town", (text) => {
    body.scrollTop = 0;
    if (!text) return order();
    const lands = findCountries(text).filter((c) => known.includes(c)).slice(0, 4), found = findTowns(text, 7);
    list.replaceChildren(...lands.map(country), ...found.map((t) => townRow(t, [t.region, countryName.get(t.country)].filter(Boolean).join(", "), () => {
      field.blur();
      void lift(t.country, door, lightFor(t));
    })), ...(text.length > 1 && !lands.length && !found.length ? [nothing()] : []));
    fill();
  });
  enterPicks(field, list);
  sheet("door", h("div", { className: "find" }, backButton("Close"), field), list);
  order();
  globe.settle();
  void globe.slide(0.27);
  onBack(home);
  globe.onRest = () => { if (showing() === "door" && !field.value && turned && body.scrollTop < 8) order(); };
}
