import { nearest } from "../areas";
import { clamp } from "../globe/vector";
import type { Light } from "../light";
import { draft, lightFor, lights, places, trouble, viewing } from "../map";
import { drawn } from "../outlines";
import { countryName, towns } from "../places";
import { isWhole } from "../share";
import * as sound from "../sound";
import { countries, country, stayName } from "../tally";
import { add, pick } from "./choose";
import { hurry } from "./celebrate";
import { h, toast } from "./dom";
import { home, sweep } from "./home";
import { caps, dot, row } from "./pieces";
import { FALL, splash } from "./splash";
import { app, backButton, globe, island, isle, names, onBack, onPlus, plus, sheet, showing, title } from "./stage";

/** The country on show, or nothing. */
export let open = "";
/** The one the person opened, which stays among the ones to swipe through even if they haven't been. */
let guest = "";
/** Where leaving goes. */
let from: () => void = () => home();

/** Countries being gone round one after another, and what to do after the last. */
export let round: { codes: string[]; before: number; done: () => void } | null = null;
/** Goes round some countries, choosing places in each. Back from the first leads to `back`. */
export function goRound(codes: string[], back: () => void, done: () => void) {
  round = { codes, before: lights.length, done };
  void lift(codes[0], back);
}
/** On to the next country, or everything lights up after the last. */
export function onward() {
  const { codes, before, done } = round!, to = codes[codes.indexOf(open) + 1];
  return h("button", { className: "go", onclick: () => {
    if (to) return void slideTo(to, -1);
    from = () => {
      const n = lights.length - before;
      done();
      if (n <= 0) return;
      void sweep();
      if (!trouble) toast(`Lit up ${places(n)}.`);
    };
    leave();
  } }, to ? `Next: ${countryName.get(to)}` : "Done");
}
/** Slides to another country from the right, or from the left if `way` is 1. */
let slideTo = async (_to: string, _way: number) => {};

/** How far out of sight the globe goes. */
const AWAY = -1.9;
/** How big a country is on the globe next to its island, and how near and far the globe can be to make it so. */
const SNUG = 0.7, NEAREST = 7, FURTHEST = 1.12;
/** Where the globe has to be for the country on show to fill it nicely. */
export function fitted(nearest = NEAREST) {
  const [lon, lat] = island.middle, whole = globe.where(lon, lat).r / globe.ball.zoom;
  return { lon, lat, zoom: clamp((island.span * SNUG) / whole, FURTHEST, nearest) };
}
/** How close the globe was when a country was lifted off it. */
let closeness = 0;
/** How long a country that has landed takes to give way to the globe's own, as a share of its fall. */
const MELT = 0.12;
type Seat = { x: number; y: number; k: number };
const SIDE: Seat = { x: 0, y: 0, k: 1 };
/** Where the island sits as a piece of the globe: how far from its own place, and how big. */
function nest(up: number): Seat {
  const g = globe.where(...island.middle, up);
  if (!g.front) return { x: 0, y: app.clientHeight * 0.3, k: 0.3 };
  return { x: g.x - isle.clientWidth / 2, y: g.y - isle.offsetTop - isle.clientHeight / 2, k: clamp(g.r / island.span, 0.12, 3) };
}
/** Part of the way from the globe, at 0, to its own place, at 1. */
function seat({ x, y, k }: Seat, e: number) {
  const size = k + (SIDE.k - k) * e;
  isle.style.transform = e === 1 ? "none" : `translate(${x * (1 - e)}px,${y * (1 - e)}px) scale(${size},${size * (1.2 - 0.2 * e)})`;
}
/** Runs something every frame while the same country is open and nothing is being lit. */
function tween(ms: number, f: (t: number) => void) {
  const code = open, start = performance.now(), length = globe.ball.calm ? 1 : ms;
  return new Promise<void>((done) => {
    const go = (now: number) => {
      if (code !== open || hurry) return done();
      const t = clamp((now - start) / length);
      f(t);
      if (t < 1) requestAnimationFrame(go);
      else done();
    };
    requestAnimationFrame(go);
  });
}

/** How many notes a country is worth. It climbs fastest early on, because most countries only ever have a little lit. */
function notes(code: string) {
  const { lights: some, share } = country(code, lights);
  if (!some.length) return 0;
  return isWhole(share) ? 6 : 1 + Math.floor(4 * Math.sqrt(share));
}
/** Lifts one country off the globe. It leaves from where it lies while the globe sinks away behind it. */
export async function lift(code: string, back: () => void = home, light?: Light) {
  if (!drawn.includes(code)) return;
  from = back;
  if (!open) closeness = globe.ball.zoom;
  open = guest = code;
  globe.stop();
  globe.onRest = () => {};
  island.still();
  island.show(code);
  isle.style.opacity = "0";
  isle.hidden = false;
  const start = nest(globe.up);
  seat(start, 0);
  about(code);
  if (light) pick(light, () => about(code));
  // Cutting it out can take longer than a frame, which would eat into the animation.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  if (open !== code) return;
  void globe.slide(AWAY, 800);
  sound.lift(notes(code));
  await tween(680, (t) => {
    seat(start, 1 - (1 - t) ** 3.2);
    isle.style.opacity = String(Math.min(1, t * 9));
    island.bob = 0.05 * Math.sin(t * Math.PI) * t;
    island.redraw();
  });
  if (open === code) label();
}
/** From the country on show to choosing a stay in another, which leads back to the same place. */
export function cross(light: Light) {
  if (round && !round.codes.includes(light.country)) round.codes.splice(round.codes.indexOf(open) + 1, 0, light.country);
  return lift(light.country, from, light);
}
/** Straight to its own place, for lighting somewhere before the island has arrived. */
export function arrive() {
  seat(SIDE, 1);
  isle.style.opacity = "1";
}
/** Puts it back where it came from, meeting the globe on its way up. */
function leave() {
  if (!open) return;
  const code = open;
  open = "";
  round = null;
  names.replaceChildren();
  title.hidden = true;
  // The globe comes back to where this country fits, but no closer than it was if that is closer than usual.
  const to = fitted(Math.max(NEAREST, closeness));
  globe.stop();
  if (globe.up < -1.5) globe.ball.look(to.lon, to.lat, to.zoom);
  else void globe.fly(to, 620);
  from();
  const start = performance.now();
  let landed = false;
  const go = (now: number) => {
    if (open) return;
    const t = Math.max(0, now - start) / FALL;
    if (globe.ball.calm || t >= 1 + MELT) {
      isle.hidden = true;
      return;
    }
    // Still gathering speed as it lands, so it never seems to stop before the globe's own takes over.
    seat(nest(Math.max(globe.up, globe.goal - 0.3 / Math.max(1, globe.ball.zoom / 6))), 1 - Math.min(1, t) ** 2.4);
    isle.style.opacity = String(clamp(1 - (t - 1) / MELT));
    if (t >= 1 && !landed) {
      landed = true;
      globe.thud(code);
      sound.land();
      splash(code, island.middle, () => !!open);
    }
    requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}

/** Puts it away unseen. */
export function drop() {
  open = "";
  round = null;
  names.replaceChildren();
  isle.hidden = title.hidden = true;
}

/** The name above, the stays below. A country with nothing in it goes straight to choosing a town. */
export function about(code: string) {
  const c = country(code, lights), again = () => {
    about(code);
    label();
  };
  title.hidden = false;
  const at = round?.codes.indexOf(code) ?? -1;
  title.replaceChildren(caps(c.name), h("p", {}, round ? `${at + 1} of ${round.codes.length}` : c.note));
  if (round) return add(at > 0 ? () => void slideTo(round!.codes[at - 1], 1) : leave);
  if (!c.lights.length) return add(leave);
  sheet("land", h("header", {}, backButton(), h("h1", {}, "Stays")), ...c.lights.map((l) => row(dot(l), l.name, [stayName(l), l.when].filter(Boolean).join(", "), viewing ? undefined : () => pick(l, again))));
  onBack(leave);
  if (viewing) return;
  // The same plus stays put, and now adds to this country.
  onPlus(() => add(again));
  plus.classList.remove("away");
  plus.classList.add("in");
}

/** Names the longest stays on the island, or only the one being chosen, where there is room. */
export function label() {
  names.replaceChildren();
  if (hurry) return;
  const taken: { left: number; top: number; right: number; bottom: number }[] = [];
  const all = draft ? [draft] : lights.filter((l) => l.country === open).sort((a, b) => b.stay - a.stay).slice(0, 5);
  for (const l of all) {
    const [x, y] = island.place(l), name = h("span", {}, l.name);
    names.append(name);
    const w = name.offsetWidth, left = x + w + 14 > isle.clientWidth ? x - w - 10 : x + 10, box = { left, right: left + w, top: y - 10, bottom: y + 10 };
    if (taken.some((t) => box.left < t.right && box.right > t.left && box.top < t.bottom && box.bottom > t.top)) {
      name.remove();
      continue;
    }
    taken.push(box);
    name.style.transform = `translate(${left}px,${isle.offsetTop + box.top}px)`;
  }
  names.animate([{ opacity: 0 }, { opacity: 1 }], 300);
}

/**
 * Swipe sideways to the next country been to, drag a little to turn the island, or tap it to pick the nearest town.
 * A drag adds to any movement left from the last one, so the island can be caught mid-flight.
 */
export function swiping() {
  const LEAN = 0.7, FAR = 70;
  let finger: { id: number; x: number; y: number; t: number } | null = null, dx = 0;
  /** Where the island is without the finger's own pull, across the screen and turned. */
  let slip = 0, lean = 0;
  let turn = 0, moving = false, leaving: Promise<boolean> | null = null;
  const put = () => {
    const d = finger ? dx : 0;
    island.yaw = clamp(lean + d / 260, -LEAN, LEAN);
    isle.style.transform = `translateX(${slip + d * 0.45}px)`;
    island.redraw();
  };
  /** Moves by itself for a while. True if nothing newer took over and the same country is still open. */
  const glide = async (ms: number, f: (t: number) => void) => {
    const id = ++turn, code = open;
    moving = true;
    await tween(ms, (t) => {
      if (id !== turn) return;
      f(t);
      put();
    });
    if (id === turn) moving = false;
    return id === turn && open === code;
  };
  const rest = () => {
    if (finger) return;
    label();
  };
  const tap = (e: PointerEvent) => {
    slip = lean = 0;
    put();
    const spot = island.at(e.clientX, e.clientY - isle.offsetTop), code = open, town = spot && nearest({ country: code, lon: spot[0], lat: spot[1] }, towns());
    rest();
    if (town && !viewing) pick(lightFor(town), () => about(code));
  };
  /** Which country a swipe leads to, if any. */
  const next = (far: number) => {
    if (round) return (Math.abs(far) >= FAR && showing() === "add" && round.codes[round.codes.indexOf(open) + (far < 0 ? 1 : -1)]) || "";
    const been = countries(lights).map((c) => c.code), all = been.includes(guest) ? been : [guest, ...been];
    const free = showing() === "land" || (showing() === "add" && !been.includes(open)), to = all.at((all.indexOf(open) + (far < 0 ? 1 : -1)) % all.length)!;
    return Math.abs(far) >= FAR && free && to !== open ? to : "";
  };

  isle.onpointerdown = (e) => {
    if (hurry) return hurry();
    if (finger) return;
    isle.setPointerCapture(e.pointerId);
    if (!moving) slip = lean = 0;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
    dx = 0;
    names.replaceChildren();
  };
  isle.onpointermove = (e) => {
    if (finger?.id !== e.pointerId) return;
    dx = e.clientX - finger.x;
    if (!leaving) put();
  };
  const end = async (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const start = finger, far = dx, still = Math.abs(far) < 8 && Math.abs(e.clientY - start.y) < 8;
    if (e.type === "pointerup" && still && e.timeStamp - start.t < 400) {
      finger = null;
      if (!moving) tap(e);
      return;
    }
    if (leaving) await leaving;
    if (finger !== start) return;
    slip += far * 0.45;
    lean = clamp(lean + far / 260, -LEAN, LEAN);
    finger = null;
    if (!open) return;
    const to = next(far), x0 = slip, lean0 = lean;
    if (!to) {
      const settled = await glide(500, (t) => {
        const k = Math.exp(-5 * t) * Math.cos(t * 7) * (1 - t);
        lean = lean0 * k;
        slip = x0 * k;
      });
      if (settled) rest();
      return;
    }
    await go(to, Math.sign(far), x0, () => !!next(far));
  };
  /** Slides one country off and another on. `still` is whether that is still wanted once the first has gone. */
  const go = async (to: string, way: number, x0: number, still: () => boolean) => {
    const edge = way * isle.clientWidth * 1.1;
    sound.lift(notes(to), 0.7);
    leaving = glide(190, (t) => { slip = x0 + (edge - x0) * t * t; });
    const gone = await leaving;
    leaving = null;
    if (!gone) return;
    // Something else may have been opened meanwhile.
    if (!still()) {
      slip = lean = 0;
      put();
      return rest();
    }
    open = to;
    island.show(to);
    about(to);
    const landed = await glide(560, (t) => {
      const left = (1 - t) ** 4;
      slip = -edge * left;
      lean = -way * 0.6 * left;
    });
    if (landed) rest();
  };
  slideTo = async (to, way) => {
    if (leaving) return;
    const code = open;
    names.replaceChildren();
    await go(to, way, 0, () => open === code);
  };
  isle.onpointerup = isle.onpointercancel = (e) => void end(e);
}
