import { lightFor, lights } from "../map";
import { countryName, findCountries, findTowns } from "../places";
import { countries, type Country } from "../tally";
import { lift } from "./country";
import { h } from "./dom";
import { home } from "./home";
import { fill, known, ordered, slot } from "./lands";
import { enterPicks, nothing, row, searchField, townRow, whereabouts } from "./pieces";
import { several } from "./several";
import { backButton, body, globe, onBack, sheet, showing } from "./stage";

const kind = (c?: Country) => (!c ? "dark" : c.been ? "been" : c.lights.every((l) => l.faint) ? "faint" : "");

/** Whether the globe has been turned by hand since the list opened. */
let turned = false;
globe.canvas.addEventListener("pointerdown", () => { turned = true; });

/** The one way in: every country, likeliest first, with search on top. Turning the globe puts the nearest first instead. */
export function door() {
  const list = h("div", { className: "hits" }), lit = new Map(countries(lights).map((c) => [c.code, c]));
  const many = h("button", { className: "row many", onclick: () => several(door) }, "Add several at once");
  turned = false;
  const go = (code: string) => () => {
    field.blur();
    void lift(code, door);
  };
  const country = (code: string) => {
    const c = lit.get(code);
    return row(slot(code), countryName.get(code)!, c?.been ? c.note.replace(" lit", "") : "", go(code), kind(c));
  };
  const order = () => {
    many.hidden = false;
    list.replaceChildren(...ordered(turned).map(country));
    fill(list);
  };
  const field = searchField("Where have you been?", "Search for a country or town", (text) => {
    body.scrollTop = 0;
    if (!text) return order();
    many.hidden = true;
    const lands = findCountries(text).filter((c) => known.includes(c)).slice(0, 4), found = findTowns(text, 7);
    list.replaceChildren(...lands.map(country), ...found.map((t) => townRow(t, whereabouts(t), () => {
      field.blur();
      void lift(t.country, door, lightFor(t));
    })), ...(text.length > 1 && !lands.length && !found.length ? [nothing()] : []));
    fill(list);
  });
  enterPicks(field, list);
  sheet("door", h("div", { className: "find" }, backButton("Close"), field), many, list);
  order();
  globe.settle();
  void globe.slide(0.27);
  onBack(home);
  globe.onRest = () => { if (showing() === "door" && !field.value && turned && body.scrollTop < 8) order(); };
}
