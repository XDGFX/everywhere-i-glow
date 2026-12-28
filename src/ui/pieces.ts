import { geoAzimuthalEqualArea, geoCentroid, geoPath } from "d3-geo";
import type { Light } from "../light";
import { saved } from "../map";
import { closest, inView, partsOf, sketch } from "../outlines";
import { countryName, type Town } from "../places";
import { stayName } from "../tally";
import { drawing, h } from "./dom";
import { sticker } from "./stickers";

/** A line in a list, which can be pressed if there's something to do. */
export const row = (left: Node | null, name: string, note: string, onclick?: () => void, cls = "") =>
  h(onclick ? "button" : "div", { className: `row ${cls}`, ...(onclick && { onclick }) }, left, h("span", { className: "grow" }, name), h("span", { className: "soft num" }, note));
/** A light as a dot: the longer the stay, the bigger. */
export const dot = (l: Light) => h("span", { className: `dot${l.faint ? " cool" : ""}${l.stay === 0 ? " pass" : ""}`, style: `--d:${8 + l.stay * 5}px` }, h("i"));
export const nothing = () => h("p", { className: "soft none" }, "Nothing by that name. Try the nearest bigger town.");
/** The region and country a town is in. */
export const whereabouts = (t: Town) => [t.region, countryName.get(t.country)].filter(Boolean).join(", ");
export function townRow(t: Town, note: string, go: () => void) {
  const l = saved(t);
  return row(l ? dot(l) : null, t.name, l ? stayName(l) : note, go);
}
export function searchField(placeholder: string, label: string, oninput: (text: string) => void) {
  const field = h("input", { className: "field", type: "search", placeholder, autocomplete: "off", "aria-label": label, oninput: () => oninput(field.value.trim()) });
  return field;
}
/** Enter chooses the first thing found, or ticks it. */
export const enterPicks = (field: HTMLInputElement, list: HTMLElement, then = () => {}) => {
  field.onkeydown = (e) => {
    const first = list.querySelector<HTMLElement>("button, input");
    if (e.key !== "Enter" || !field.value || !first) return;
    if (!(first instanceof HTMLInputElement && first.checked)) first.click();
    then();
  };
};

/** A country's outline as a path in a square, without its far-flung scraps, which Gaza is only just too big to be. The square starts `back` before the origin. */
function outline(shape: any, size: number, back = 0) {
  const main: any = { type: "MultiPolygon", coordinates: inView(partsOf(shape), 0.05) }, [lon, lat] = geoCentroid(main), near = 2 - back, far = size - 2 - back;
  return geoPath(geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[near, near], [far, far]], main))(main) ?? "";
}
export const small = (code: string) => drawing(outline(sketch(code), 34), "0 0 34 34", "shape");
export function badge(code: string) {
  const b = document.createElement("template");
  b.innerHTML = sticker(code, countryName.get(code)!, outline(closest(code), 60, 30));
  return b.content.firstElementChild!;
}

/** A name set in thin capitals, sized so its longest word fits. */
export function caps(name: string) {
  const longest = Math.max(...name.split(" ").map((w) => w.length));
  return h("h1", { className: "caps", style: `font-size:${Math.min(38, Math.max(20, 337 / longest))}px` }, name);
}
/** 1 is "first", 2 is "2nd". */
export const nth = (n: number) => (n === 1 ? "first" : `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`);
