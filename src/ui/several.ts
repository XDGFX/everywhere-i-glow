import { sameArea } from "../areas";
import { STAYS, makesBeen, type Light } from "../light";
import { likelyTown } from "../likely";
import { lightFor, lights, places } from "../map";
import { countryName, findCountries, findTowns, type Town } from "../places";
import { country, stayName } from "../tally";
import { h } from "./dom";
import { light } from "./found";
import { fill, known, ordered, slot } from "./lands";
import { nothing, searchField, whereabouts } from "./pieces";
import { above, backButton, body, globe, onBack, sheet } from "./stage";

/** A few days, which is what most trips are. */
const USUAL = 2;
/** A place ticked, and what its row says. */
type Pick = { light: Light; name: string; note: string };
/** Kept when leaving without lighting them, so a long list is never lost to a stray Back. */
let picks: Pick[] = [];

/** Ticking many places in one go. A country on its own stands for the town most people go to. */
export function several(from: () => void) {
  /** The light already there, if it has nothing to gain from being ticked. */
  const lit = (l: Light) => lights.find((x) => makesBeen(x) && sameArea(x, l));
  picks = picks.filter((p) => !lit(p.light));
  const list = h("div", { className: "hits" });
  const go = h("button", { className: "go", onclick: () => {
    const some = picks.map((p) => p.light);
    picks = [];
    light(some, "addition");
  } });
  const count = () => {
    go.textContent = picks.length ? `Light up ${places(picks.length)}` : "Nothing chosen";
    go.disabled = !picks.length;
  };
  /** Whether something was ticked since the last search, so the next one starts afresh. */
  let ticked = false;

  const line = (code: string, name: string, note: string, box?: HTMLInputElement, stay?: HTMLSelectElement) =>
    h("div", { className: "top" }, h("label", { className: "row", htmlFor: box?.id ?? "" }, slot(code), h("span", { className: "grow" }, name, h("small", { className: "soft" }, note))), stay, box);
  const tickable = (pick: Pick) => {
    const had = picks.find((p) => sameArea(p.light, pick.light)), p = had ?? pick;
    if (!had) {
      // Somewhere only passed through, or not remembered, has been gone back to.
      p.light.stay = USUAL;
      delete p.light.faint;
    }
    const stay = h("select", { "aria-label": `How long in ${p.light.name}?`, hidden: !had, onchange: () => { p.light.stay = +stay.value; } },
      ...STAYS.map((s, i) => h("option", { value: String(i) }, s.name)));
    stay.value = String(p.light.stay);
    const box = h("input", { type: "checkbox", id: `tick-${p.light.id}`, checked: !!had, onchange: () => {
      picks = box.checked ? [...picks, p] : picks.filter((x) => x !== p);
      stay.hidden = !box.checked;
      if (field.value) ticked = true;
      field.blur();
      count();
    } });
    return line(p.light.country, pick.name, pick.note, box, stay);
  };
  const land = (code: string) => {
    const c = country(code, lights);
    if (c.been) return line(code, c.name, c.note);
    const town = likelyTown(code);
    return tickable({ light: lightFor(town), name: c.name, note: town.name === c.name ? "" : town.name });
  };
  const place = (t: Town) => {
    const l = lightFor(t), by = lit(l);
    if (by) return line(t.country, t.name, by.name === t.name ? stayName(by) : `Lit up by ${by.name}`);
    return tickable({ light: l, name: t.name, note: whereabouts(t) });
  };
  const all = () => {
    const done = new Set([...lights.filter(makesBeen), ...picks.map((p) => p.light)].map((l) => l.country));
    list.replaceChildren(...picks.map(tickable), ...ordered().filter((c) => !done.has(c)).map(land));
    fill(list);
  };
  const field = searchField("Countries or towns", "Search for a country or town", (text) => {
    body.scrollTop = 0;
    ticked = false;
    if (!text) return all();
    const lands = findCountries(text).filter((c) => known.includes(c)).slice(0, 4), found = findTowns(text, 7)
      // Ticking its country is the same thing.
      .filter((t) => !lands.includes(t.country) || !sameArea(t, likelyTown(t.country)));
    list.replaceChildren(...lands.map(land), ...found.map(place), ...(text.length > 1 && !lands.length && !found.length ? [nothing()] : []));
    fill(list);
  });
  const afresh = () => {
    if (!ticked) return;
    ticked = false;
    field.value = "";
    body.scrollTop = 0;
    all();
  };
  field.onfocus = afresh;
  // Enter ticks the first thing found, ready for the next to be typed.
  field.onkeydown = (e) => {
    const box = list.querySelector<HTMLInputElement>("input");
    if (e.key !== "Enter" || !field.value || !box) return;
    if (!box.checked) box.click();
    ticked = true;
    field.focus();
    afresh();
  };
  count();
  sheet("several", h("div", { className: "find" }, backButton(), field), list, h("div", { className: "acts last" }, go));
  all();
  globe.settle();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(from);
}
