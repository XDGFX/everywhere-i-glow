import { geoDistance } from "d3-geo";
import { base, likely } from "../likely";
import { closest, drawn, partsOf, rough } from "../outlines";
import { countryName } from "../places";
import { h } from "./dom";
import { small } from "./pieces";
import { globe } from "./stage";

/** Every country that can be opened. */
export const known = drawn.filter((c) => countryName.has(c));
const pictures = new Map<string, Element>(), edges = new Map<string, [number, number][]>();
/** How far a country is from a spot. */
function away(code: string, spot: [number, number]) {
  let edge = edges.get(code);
  if (!edge) edges.set(code, (edge = partsOf(rough().get(code) ?? closest(code)).flat(2) as unknown as [number, number][]));
  return edge.reduce((d, c) => Math.min(d, geoDistance(c, spot)), Infinity);
}
/** Every country, likeliest first, or nearest to the middle of the globe first. */
export function ordered(byGlobe = false) {
  const { lon, lat } = byGlobe ? globe.aim() : (base() ?? globe.aim()), over = globe.country(lon, lat);
  return known.map((code) => {
    const d = code === over ? -1 : away(code, [lon, lat]);
    return { code, d: byGlobe || d < 0 ? d : -likely(code, d) };
  }).sort((a, b) => a.d - b.d).map(({ code }) => code);
}

/** Room for a country's outline, for `fill` to draw. */
export function slot(code: string) {
  const s = h("span", { className: "slot" });
  s.dataset.code = code;
  return s;
}
const turns = new WeakMap<HTMLElement, number>();
/** Outlines take a moment to draw, so they arrive a few at a time. */
export function fill(list: HTMLElement) {
  const id = (turns.get(list) ?? 0) + 1, slots = [...list.querySelectorAll<HTMLElement>(".slot")];
  turns.set(list, id);
  const some = () => {
    if (id !== turns.get(list)) return;
    const end = performance.now() + 5;
    while (slots.length && performance.now() < end) {
      const s = slots.shift()!, code = s.dataset.code!;
      if (!pictures.has(code)) pictures.set(code, small(code));
      // One country can be on the list twice.
      s.replaceChildren(pictures.get(code)!.cloneNode(true));
    }
    if (slots.length) requestAnimationFrame(some);
  };
  some();
}
