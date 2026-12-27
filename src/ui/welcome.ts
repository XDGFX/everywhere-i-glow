import { km } from "../distance";
import { STAYS, type Light } from "../light";
import { backup, lights, setDraft } from "../map";
import { areas, here } from "../places";
import * as sound from "../sound";
import { exportBackup } from "../trips";
import { h } from "./dom";
import { door } from "./door";
import { home } from "./home";
import { settings } from "./settings";
import { above, app, backButton, bare, clear, globe, onBack, sheet } from "./stage";

/** Whether this is a browser tab on an iPhone or iPad. Only Apple's browsers have `standalone`, and Macs have no touch screen. */
export const inAppleTab = () => (navigator as { standalone?: boolean }).standalone === false && navigator.maxTouchPoints > 0;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
function settle() {
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
}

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
  const ways = h("div", { className: "ways" }, h("button", { className: "go", onclick: next(inAppleTab() ? () => keep(welcome, door) : door) }, "Add your first place"),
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
      sound.tick(stay);
      const reach = STAYS[stay].reach;
      if (stay === 1) await globe.bloom(l, true);
      else await globe.grow(l, was / reach, 900);
      was = reach;
      await wait(450);
    }
  })();
}

/** How to add the page to an iPhone or iPad's Home Screen. `skip` is where to go without doing it, if that isn't back. */
export function keep(from: () => void, skip?: () => void) {
  const some = lights.length > 0, step = (text: string) => h("li", {}, h("span", {}, text));
  sheet("keep", h("header", {}, backButton(), h("h1", {}, "Add to your Home Screen")),
    h("p", {}, "Safari can delete your map if you don't use it for a week. On your Home Screen, it's kept."),
    h("ol", {}, some && step("Save a copy of your map, because the Home Screen starts with an empty one."),
      step("Tap Share. If you can't see it, tap the three dots first."),
      step("Choose Add to Home Screen, and leave Open as Web App on."),
      step(some ? "Open Everywhere I Glow from there, and restore your copy from Settings." : "Open Everywhere I Glow from there, and start your map.")),
    h("div", { className: "acts" }, some && h("button", { className: "go", onclick: () => exportBackup(`everywhere-i-glow-${new Date().toLocaleDateString("en-CA")}.json`, backup()) }, "Save a copy"),
      skip && h("button", { className: "line", onclick: skip }, "Carry on in this tab")));
  settle();
  onBack(from);
}
