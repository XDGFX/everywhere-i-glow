import { Globe, GRAIN, MIDDLE } from "../globe/globe";
import { Island } from "../globe/island";
import { lights, onChange, shown, trouble, viewing } from "../map";
import { official } from "../places";
import { countBeen } from "../tally";
import { drawing, h, icon, toast, warn } from "./dom";

export const app = document.querySelector<HTMLElement>("#app")!;
const globeCanvas = h("canvas", { className: "fill", role: "img", "aria-label": `Globe lit up where ${viewing ? "they've" : "you've"} been` });
export const isle = h("canvas", { className: "isle", role: "img", hidden: true });
export const names = h("div", { className: "names", "aria-hidden": "true" });
export const title = h("div", { className: "title", hidden: true });
/** What is said as a place is lit. */
export const shout = h("div", { className: "shout", role: "status" });
export const body = h("div", { className: "body" });
export const panel = h("section", { className: "sheet", hidden: true }, body);

const tip = h("div", { className: "hint", role: "status", hidden: true });
/** Says what to try next, above the plus, until the next screen. One with something to do can be closed instead. */
export function hint(text: string, does?: { name: string; go: () => void; close: () => void }) {
  tip.replaceChildren(...(does ? [h("button", { className: "does", onclick: does.go }, h("span", {}, text), h("b", {}, does.name)),
    icon("close", "Close", () => { hint(""); does.close(); })] : [text]));
  tip.hidden = !text;
}

/** The two buttons over the globe. Screens say what they do. */
const does = { plus: () => {}, tally: () => {} };
export const plus = icon("plus", "Add a place", () => does.plus(), "plus");
plus.hidden = viewing;
const tally = h("button", { className: "tally", onclick: () => does.tally() });
export const onPlus = (f: () => void) => { does.plus = f; };
export const onTally = (f: () => void) => { does.tally = f; };
app.prepend(globeCanvas, isle, names, title, shout, tally, tip, panel, plus);

// The keyboard shrinks the page; the globe keeps its size behind it.
let width = 0;
function fit() {
  const tall = Math.max(app.clientWidth === width ? globeCanvas.clientHeight : 0, app.clientHeight);
  width = app.clientWidth;
  globeCanvas.style.height = `${tall}px`;
  app.style.setProperty("--h", `${tall}px`);
}
fit();
addEventListener("resize", fit);

export const globe = new Globe(globeCanvas, shown);
export const island = new Island(isle, shown);
globe.onEdge = (y) => plus.classList.toggle("over", y > app.clientHeight - 78);

const count = () => tally.replaceChildren(h("b", {}, String(countBeen(lights))), h("span", {}, `of ${official.size} countries`, drawing("M1.5 1 6.5 6 1.5 11", "0 0 8 12")));
onChange(() => {
  globe.relight();
  count();
  warn(trouble);
});
count();

// Back
let back: (() => void) | null = null;
/** Where Back goes from here, or nowhere. */
export const onBack = (f: (() => void) | null) => { back = f; };
export function goBack() {
  const f = back;
  back = null;
  f?.();
  return !!f;
}
/** Android calls this for its own Back, and leaves the app if it returns false. */
Object.assign(window, { goBack });
addEventListener("keydown", (e) => { if (e.key === "Escape") goBack(); });
export const backButton = (label = "Back") => icon("back", label, goBack);

// One sheet, whose contents change as you go deeper.
let step = 0, sliding: Animation | null = null, leaving = false;
/** Where the sheet's top edge rests on the page, once it is up. */
let rest: number | null = null;
const shift = () => new DOMMatrix(getComputedStyle(panel).transform).m42;
export type Screen = "door" | "add" | "pick" | "land" | "stats" | "settings" | "backup" | "import" | "found" | "keep" | "app" | "share" | "sync";
export const showing = (): Screen | "" => (panel.hidden ? "" : (panel.dataset.kind as Screen));
let gone = () => {};
/** Runs once, when the sheet on show gives way to another or is put away. */
export const onGone = (f: () => void) => { gone = f; };
function leftSheet() {
  const f = gone;
  gone = () => {};
  f();
}
/** Puts away the two buttons over the globe. */
export function bare() {
  plus.classList.add("away");
  plus.classList.remove("in");
  tally.classList.add("away");
}
export function sheet(kind: Screen, ...kids: Parameters<typeof h>[2][]) {
  leftSheet();
  toast("");
  hint("");
  step++;
  leaving = false;
  panel.hidden = false;
  panel.dataset.kind = kind;
  bare();
  body.replaceChildren(h("div", {}, ...kids));
  body.scrollTop = 0;
  body.firstElementChild!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
  // Once its lists are filled. A menu as tall as the last one sets off no resize to correct it later.
  queueMicrotask(level);
}
/** Whatever moves the sheet's top edge, be it new contents or the keyboard, it slides from wherever it is now to where it belongs. */
function level() {
  if (panel.hidden) {
    rest = null;
    return;
  }
  const now = panel.offsetTop, settled = !sliding || sliding.id === (leaving ? "leave" : "level");
  if (now === rest && settled) return;
  const from = (rest ?? now + panel.offsetHeight) + shift() - now;
  sliding?.cancel();
  rest = now;
  if (leaving) leave(from);
  else slide([{ transform: `translateY(${from}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.4,0,.15,1)", id: "level" });
}
function slide(frames: Keyframe[], options: KeyframeAnimationOptions, done = () => {}) {
  const a = (sliding = panel.animate(frames, options));
  a.onfinish = () => {
    done();
    a.cancel();
    if (sliding === a) sliding = null;
  };
}
const moved = new ResizeObserver(level);
moved.observe(panel);
moved.observe(app);
/** Puts the sheet away without going anywhere. */
export function tuck() {
  leftSheet();
  step++;
  if (panel.hidden) return;
  const from = shift();
  sliding?.cancel();
  leaving = true;
  leave(from);
}
function leave(from: number) {
  const id = step;
  slide([{ transform: `translateY(${from}px)` }, { transform: "translateY(105%)" }], { duration: 260, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards", id: "leave" }, () => {
    if (id !== step) return;
    panel.hidden = true;
    rest = null;
  });
}
/** Puts the sheet away and brings back the two buttons over the globe. */
export function clear() {
  plus.classList.remove("away", "in");
  tally.classList.remove("away");
  tuck();
}
/** How far to slide the globe up so it sits in the middle of what the sheet leaves showing. */
export const above = () => MIDDLE - (globeCanvas.clientHeight - panel.offsetHeight + 8) / 2 / globeCanvas.clientHeight;

/** The globe's fine tooth, much fainter, for the sheets of paper the menus are on. */
function paper() {
  const n = 256, rough = GRAIN * 0.28, c = Object.assign(document.createElement("canvas"), { width: n, height: n }), x = c.getContext("2d")!, d = x.createImageData(n, n);
  const v = Float32Array.from({ length: n * n }, () => Math.random() - 0.5), at = (i: number, j: number) => v[(j % n) * n + (i % n)];
  // Each speck leans on its neighbours a little, so it is about as coarse as the grain on the globe.
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const g = (at(i, j) + 0.5 * (at(i + 1, j) + at(i, j + 1)) + 0.25 * at(i + 1, j + 1)) * rough;
    d.data.set(g > 0 ? [255, 236, 240, g * 255] : [20, 8, 50, -g * 2 * 255], (j * n + i) * 4);
  }
  x.putImageData(d, 0, 0);
  document.documentElement.style.setProperty("--tooth", `url(${c.toDataURL()}) 0 0/${n / (devicePixelRatio || 1)}px`);
}
paper();
