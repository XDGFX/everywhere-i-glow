import { makesBeen } from "../light";
import { lights } from "../map";
import { continentOf, official } from "../places";
import { isWhole, worldShare } from "../share";
import { continents, countBeen, countries, percent, type Country } from "../tally";
import { lift } from "./country";
import { h, icon } from "./dom";
import { home } from "./home";
import { badge } from "./pieces";
import { settings } from "./settings";
import { above, backButton, body, globe, onBack, sheet } from "./stage";

/** A country's sticker and how much of it is lit. Coming back from the country returns to the same place in the list. */
function entry(c: Country, i: number) {
  const open = () => {
    const at = body.scrollTop;
    void lift(c.code, () => stats(at));
  };
  return h("button", { style: `rotate:${[-3, 2, -1, 3, -2, 1][i % 6]}deg`, onclick: open }, badge(c.code, c.share),
    h("span", { className: `num ${isWhole(c.share) ? "whole" : "soft"}` }, c.note));
}

/** How much of the world, then each continent with a sticker for every country been. Starts scrolled down to `at`. */
export function stats(at = 0) {
  const all = countries(lights), seen = lights.filter(makesBeen).sort((a, b) => b.lat - a.lat),
    parts = continents(lights).sort((a, b) => b.been - a.been || +b.lit - +a.lit);
  const fact = (n: string, what: string) => h("div", {}, h("b", {}, n), h("span", {}, what));
  const end = (what: string, name: string) => h("p", {}, h("span", { className: "soft" }, what), name);
  sheet("stats", h("div", { className: "find" }, backButton("Close"), icon("tune", "Settings", settings)),
    h("div", { className: "facts" }, fact(String(countBeen(lights)), `of ${official.size} countries`), fact(String(parts.filter((c) => c.lit).length), `of ${parts.length} continents`), fact(percent(worldShare(all.map((c) => c.code), lights)).replace("under ", "<"), "of towns lit")),
    ...parts.map((p) => {
      const share = p.all ? p.been / p.all : +p.lit, note = p.all ? `${p.been} of ${p.all}` : p.lit ? "Been" : "Not yet";
      return h("section", { className: `continent${p.lit ? "" : " soft"}` }, h("h2", {}, p.name), h("span", { className: "num soft" }, note), h("span", { className: "bar", style: `--n:${share}` }),
        p.lit && h("div", { className: "stickers" }, ...all.filter((c) => c.been && continentOf.get(c.code) === p.name).map(entry)));
    }),
    seen.length > 1 && h("div", { className: "ends" }, end("Furthest north", seen[0].name), end("Furthest south", seen.at(-1)!.name)));
  body.scrollTop = at;
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(home);
}
