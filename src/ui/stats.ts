import { lights } from "../map";
import { continentOf, official } from "../places";
import { records, type CountryRecord } from "../records";
import { worldShare } from "../share";
import { continents, countBeen, countries, percent, type Country } from "../tally";
import { lift } from "./country";
import { h, icon } from "./dom";
import { home } from "./home";
import { badge, small } from "./pieces";
import { settings } from "./settings";
import { above, backButton, body, globe, onBack, sheet } from "./stage";

const short = (share: number) => percent(share).replace("under ", "<");
const bar = (share: number) => h("span", { className: "bar", style: `--n:${share}` });

/** Opens a country, and comes back to the same spot on this page. */
function openCountry(code: string) {
  const at = body.scrollTop;
  void lift(code, () => stats(at));
}
/** A country's sticker and how much of it is lit. */
function entry(c: Country, i: number) {
  return h("button", { style: `rotate:${[-3, 2, -1, 3, -2, 1][i % 6]}deg`, onclick: () => openCountry(c.code) }, badge(c.code),
    h("span", { className: "share num soft" }, bar(c.share), short(c.share)));
}

const record = (r: CountryRecord) => h("button", { onclick: () => openCountry(r.country) }, small(r.country),
  h("span", {}, h("span", { className: "soft" }, r.what), h("b", {}, r.name), h("span", { className: "soft num" }, r.note)));

/** How much of the world, then each continent with a sticker for every country been, then the records. Starts scrolled down to `at`. */
export function stats(at = 0) {
  const all = countries(lights), held = records(lights),
    parts = continents(lights).sort((a, b) => b.been - a.been || +b.lit - +a.lit);
  const fact = (n: string, what: string) => h("div", {}, h("b", {}, n), h("span", {}, what));
  sheet("stats", h("div", { className: "find" }, backButton("Close"), icon("tune", "Settings", settings)),
    h("div", { className: "facts" }, fact(String(countBeen(lights)), `of ${official.size} countries`), fact(String(parts.filter((c) => c.lit).length), `of ${parts.length} continents`), fact(short(worldShare(all.map((c) => c.code), lights)), "of towns lit")),
    ...parts.map((p) => {
      const share = p.all ? p.been / p.all : +p.lit, note = p.all ? `${p.been} of ${p.all}` : p.lit ? "Been" : "Not yet";
      return h("section", { className: `continent${p.lit ? "" : " soft"}` }, h("h2", {}, p.name), h("span", { className: "num soft" }, note), bar(share),
        p.lit && h("div", { className: "stickers" }, ...all.filter((c) => c.been && continentOf.get(c.code) === p.name).map(entry)));
    }),
    held.length > 0 && h("section", {}, h("h2", { className: "holds" }, "Records from where you've been"), h("div", { className: "records" }, ...held.map(record))));
  body.scrollTop = at;
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(home);
}
