import { makesBeen } from "../light";
import { lights } from "../map";
import { official } from "../places";
import { worldShare } from "../share";
import { continents, countBeen, countries, percent } from "../tally";
import { lift } from "./country";
import { h, icon } from "./dom";
import { home } from "./home";
import { badge } from "./pieces";
import { settings } from "./settings";
import { above, backButton, globe, onBack, sheet } from "./stage";

/** How much of the world, and a sticker for every country. */
export function stats() {
  const all = countries(lights), seen = lights.filter(makesBeen).sort((a, b) => b.lat - a.lat), parts = continents(lights);
  const fact = (n: string, what: string) => h("div", {}, h("b", {}, n), h("span", {}, what));
  const end = (what: string, name: string) => h("p", {}, h("span", { className: "soft" }, what), name);
  sheet("stats", h("div", { className: "find" }, backButton("Close"), icon("tune", "Settings", settings)),
    h("div", { className: "facts" }, fact(String(countBeen(lights)), `of ${official.size} countries`), fact(String(parts.filter((c) => c.lit).length), `of ${parts.length} continents`), fact(percent(worldShare(all.map((c) => c.code), lights)).replace("under ", "<"), "of towns lit")),
    h("div", { className: "continents" }, ...parts.map((c) => {
      const share = c.all ? c.been / c.all : +c.lit, note = c.all ? `${c.been} of ${c.all}` : c.lit ? "Been" : "";
      return h("div", { className: c.lit ? "" : "soft" }, h("span", {}, c.name), h("span", { className: "bar", style: `--n:${share}` }), h("span", { className: "num soft" }, note));
    })),
    h("div", { className: "stickers" }, ...all.filter((c) => c.been).map((c, i) =>
      h("button", { style: `rotate:${[-3, 2, -1, 3, -2, 1][i % 6]}deg`, onclick: () => void lift(c.code, stats) }, badge(c.code)))),
    seen.length > 1 && h("div", { className: "ends" }, end("Furthest north", seen[0].name), end("Furthest south", seen.at(-1)!.name)));
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(home);
}
