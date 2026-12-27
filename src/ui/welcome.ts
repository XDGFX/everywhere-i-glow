import { km } from "../distance";
import { STAYS, type Light } from "../light";
import { setDraft } from "../map";
import { areas, here } from "../places";
import { h } from "./dom";
import { door } from "./door";
import { home } from "./home";
import { settings } from "./settings";
import { app, bare, clear, globe, onBack } from "./stage";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Goes on from the welcome, which takes its light with it. */
let part = () => {};
export const leaveWelcome = () => part();

/** Where the light is shown to someone whose time zone has no town of its own. */
const SOMEWHERE = { lat: 48.86, lon: 2.35 };

/** For someone who has never had a map: a light where they probably live, growing as a stay there gets longer. */
export function welcome() {
  part();
  clear();
  bare();
  globe.onRest = () => {};
  const at = here() ?? SOMEWHERE, town = areas().reduce((a, b) => (km(at.lat, at.lon, b.lat, b.lon) < km(at.lat, at.lon, a.lat, a.lon) ? b : a));
  const l: Light = { id: "welcome", name: town.name, country: town.country, lat: town.lat, lon: town.lon, stay: 1 };
  const tag = h("span", { hidden: true }), next = (go: () => void) => () => { part(); go(); };
  const title = h("div", { className: "title" }, h("h1", { className: "caps" }, "Light up where you've been"), h("p", {}, "The longer you stayed, the further it reaches"));
  const ways = h("div", { className: "ways" }, h("button", { className: "go", onclick: next(door) }, "Add your first place"),
    h("button", { className: "plain", onclick: next(settings) }, "Import a map"));
  const page = h("div", { className: "welcome" }, title, h("div", { className: "names", "aria-hidden": "true" }, tag), ways);
  app.append(page);

  let on = true;
  part = () => {
    on = false;
    part = () => {};
    page.remove();
    sized.disconnect();
    globe.whole();
    setDraft(null);
    globe.relight();
  };
  onBack(next(home));
  // The words are read against the sky, so the globe stays between them however they wrap.
  let ms = 2800;
  const sized = new ResizeObserver(() => {
    void globe.between(title.offsetTop + title.offsetHeight, ways.offsetTop, { lon: l.lon, lat: l.lat - 3 }, ms);
    ms = 400;
  });
  for (const el of [page, title, ways]) sized.observe(el);
  const follow = () => {
    if (!on) return;
    const { x, y, front } = globe.where(l.lon, l.lat);
    tag.style.transform = `translate(${x}px,${y + 22}px) translateX(-50%)`;
    tag.style.visibility = front ? "" : "hidden";
    requestAnimationFrame(follow);
  };
  follow();
  void (async () => {
    // By then the sun is up.
    await wait(2600);
    let was = 0;
    for (let stay = 1; on && stay < STAYS.length; stay++) {
      l.stay = stay;
      setDraft(l);
      tag.textContent = STAYS[stay].name;
      tag.hidden = false;
      const reach = STAYS[stay].reach;
      if (stay === 1) await globe.bloom(l, true);
      else await globe.grow(l, was / reach, 900);
      was = reach;
      await wait(450);
    }
  })();
}
