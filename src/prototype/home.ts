// PROTOTYPE, throwaway: the app's screens around the globe (#8). Trips are made up and live in memory only.
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from "d3-geo";
import { GRAINS, LiveGlobe, outline } from "./globe";
import { MID, here } from "./night";
import { paper } from "./paper";
import { CLOSE, Island } from "./island";
import { party } from "./party";
import { sticker } from "./stickers";
import { S, STAYS, continent, counted, total, type Row, beenCount, cities, countryName, exists, find, clearBack, goBack, h, icon, lightFor, nearest, onChange, percent, plural, pushBack, remove, rows, save, shapes, stayLabel, toast, type City, type Light } from "./kit";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const app = $("#app"), globeCanvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" }), landCanvas = h("canvas", { className: "isle", role: "img", hidden: true });
const names = h("div", { className: "names", "aria-hidden": "true" }), title = h("div", { className: "title", hidden: true }), shout = h("div", { className: "shout", role: "status" }), panel = h("section", { className: "sheet", hidden: true }), body = h("div", { className: "body" });
panel.append(body); const plus = icon("plus", "Add a place", () => adding(), "plus"), tally = h("button", { className: "tally", onclick: () => stats() }); app.append(globeCanvas, landCanvas, names, title, shout, tally, panel, plus);
// The keyboard shrinks the page; the globe keeps its size behind it.
const fit = () => { const w = app.clientWidth, was = +globeCanvas.dataset.w!, H = Math.max(w === was ? globeCanvas.clientHeight : 0, app.clientHeight); globeCanvas.dataset.w = String(w); globeCanvas.style.height = `${H}px`; app.style.setProperty("--h", `${H}px`); }; fit(); addEventListener("resize", fit);

export const globe = new LiveGlobe(globeCanvas), island = new Island(landCanvas);
onChange(() => globe.relight());
const more = () => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); s.setAttribute("viewBox", "0 0 8 12"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", "M1.500 1 6.500 6 1.500 11"); s.append(p); return s as unknown as Node; };
const count_ = () => { const n = beenCount(rows()); tally.replaceChildren(h("b", {}, String(n)), h("span", {}, `of ${counted.size} countries`, more())); }; count_(); onChange(count_);
paper(); globe.onEdge = (y) => plus.classList.toggle("over", y > app.clientHeight - 78);

// One sheet, whose contents change as you go deeper. Back undoes one step.
let step = 0, adding: () => void = door;
function sheet(kind: string, ...kids: Parameters<typeof h>[2][]) {
  toast(""); const id = ++step; panel.hidden = false; plus.classList.add("away"); plus.classList.remove("in"); tally.classList.add("away"); panel.dataset.kind = kind; body.replaceChildren(...(kids.filter(Boolean) as Node[])); body.scrollTop = 0;
  for (const k of body.children) k.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" }); level(); return () => id === step;
}
/** However the sheet comes to change height, its top edge slides from wherever it is now to where it belongs. */
let tall = 0, sliding: Animation | null = null;
function level() {
  if (panel.hidden) { tall = 0; return; } const now = panel.offsetHeight; if (now === tall && !sliding) return;
  const shown_ = tall && tall - new DOMMatrix(getComputedStyle(panel).transform).m42; if (now === tall && sliding?.id === "level") return; sliding?.cancel(); tall = now;
  const a = (sliding = panel.animate([{ transform: `translateY(${now - shown_}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.4,0,.15,1)", id: "level" })); a.onfinish = () => { if (sliding === a) sliding = null; };
}
new ResizeObserver(level).observe(panel);
/** How far to slide the globe up so it sits in the middle of what the sheet leaves showing. */
const above = () => MID - (globeCanvas.clientHeight - panel.offsetHeight + 8) / 2 / globeCanvas.clientHeight;
function shut() { adding = door; plus.classList.remove("away", "in"); tally.classList.remove("away"); tuck(); }
/** Put the sheet away without coming home. */
function tuck() { step++; if (panel.hidden) return; const id = step, y = new DOMMatrix(getComputedStyle(panel).transform).m42; sliding?.cancel(); const a = (sliding = panel.animate([{ transform: `translateY(${y}px)` }, { transform: "translateY(105%)" }], { duration: 260, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards" })); a.onfinish = () => { if (id === step) { panel.hidden = true; tall = 0; } a.cancel(); if (sliding === a) sliding = null; }; }
const back = (label = "Back") => icon("back", label, goBack, "back");
const head = (name: string, sub: string | null = null) => h("header", {}, back(), h("div", {}, h("h1", {}, name), sub && h("p", { className: "soft" }, sub)));
const disc = (stay: number, faint?: boolean) => h("span", { className: `disc${faint ? " cool" : ""}${stay === 0 ? " pass" : ""}`, style: `--d:${8 + stay * 5}px` }, h("i"));
const row = (left: Node | null, name: string, note: string, go: () => void, cls = "") => h("button", { className: `row ${cls}`, onclick: go }, left, h("span", { className: "grow" }, name), h("span", { className: "soft num" }, note));
/** A country's outline as a path, in a square of some size that starts `back` before the origin. */
function drawn(code: string, size: number, back = 0, f = outline(code) ?? shapes.get(code)) {
  if (!f) return "";
  const parts: any[] = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates, area = parts.map((c) => geoArea({ type: "Polygon", coordinates: c } as any)), max = Math.max(...area), main: any = { type: "MultiPolygon", coordinates: parts.filter((_, i) => area[i] > max * 0.06) }, [lon, lat] = geoCentroid(main);
  return geoPath(geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[2 - back, 2 - back], [size - 2 - back, size - 2 - back]], main))(main) ?? "";
}
/** A country's outline, small. */
function shape(code: string, size = 34) {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path"); s.setAttribute("viewBox", `0 0 ${size} ${size}`); s.setAttribute("class", "shape"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", drawn(code, size)); s.append(p); return s;
}

/** Where Back goes from here. */
const up = (f: () => void) => { clearBack(); pushBack(f); };
// Home: only the globe.
function home() { clearBack(); shut(); globe.settle(); globe.slide(0); globe.onRest = () => {}; if (owed) { const o = owed; owed = null; setTimeout(() => void globe.bloom(o.l, o.first), 450); } }

/** How far a country is from where the globe is looking: 0 if we are over it. */
const rims = new Map<string, [number, number][]>();
const away = (code: string, at: [number, number], over: string | undefined) => {
  if (code === over) return 0; let r = rims.get(code);
  if (!r) { const g = (shapes.get(code) ?? outline(code))?.geometry; rims.set(code, (r = g ? (g.type === "Polygon" ? [g.coordinates] : g.coordinates).flat(2) : [])); }
  let d = 9; for (const c of r!) d = Math.min(d, geoDistance(c, at)); return d;
};
const small = new Map<string, Element>();
/** The one way in: every country, nearest first, with search on top. */
function door() {
  const list = h("div", { className: "hits" }), rs = new Map(rows().map((r) => [r.code, r])), codes = [...countryName.keys()].filter((c) => outline(c) ?? shapes.get(c)); let turn = 0;
  const one = (code: string) => { const r = rs.get(code), slot = h("span", { className: "slot" }); slot.dataset.code = code; return row(slot, countryName.get(code)!, r?.been ? percent(r.share) : "", () => { field.blur(); void land(code, door); }, r ? (r.been ? "been" : r.note === "Not remembered" ? "faint" : "") : "dark"); };
  // Outlines take a moment to draw, so they arrive a few at a time.
  const fill = () => { const id = ++turn, slots = [...list.querySelectorAll<HTMLElement>(".slot")]; const go = () => { if (id !== turn) return; const end = performance.now() + 5; while (slots.length && performance.now() < end) { const s = slots.shift()!, c = s.dataset.code!; if (!small.has(c)) small.set(c, shape(c)); s.replaceChildren(small.get(c)!); } if (slots.length) requestAnimationFrame(go); }; go(); };
  const near = () => { const { lon, lat } = globe.aim(), over = globe.country(lon, lat); list.replaceChildren(...codes.map((c) => [c, away(c, [lon, lat], over)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => one(c))); fill(); };
  const field = h("input", { className: "field", type: "search", placeholder: "Where have you been?", autocomplete: "off", "aria-label": "Search for a country or town", oninput: () => {
    const t = field.value.trim(), q = t.toLowerCase(); body.scrollTop = 0; if (!q) return near();
    const lands = codes.filter((c) => countryName.get(c)!.toLowerCase().split(/[ -]/).some((w, i, all) => all.slice(i).join(" ").startsWith(q))).slice(0, 4), towns = find(t, 7);
    list.replaceChildren(...lands.map(one), ...towns.map((c) => town(c, countryName.get(c.country)!, () => { field.blur(); void land(c.country, door, lightFor(c)); })), ...(q.length > 1 && !lands.length && !towns.length ? [h("p", { className: "soft none" }, "Nothing by that name. Try the nearest bigger town.")] : [])); fill();
  } });
  field.onkeydown = (e) => { if (e.key === "Enter") list.querySelector("button")?.click(); };
  sheet("door", h("div", { className: "find" }, back("Close"), field, icon("tune", "Settings", settings)), list); near();
  globe.settle(); globe.slide(0.27); up(home); globe.onRest = () => { if (panel.dataset.kind === "door" && !panel.hidden && !field.value && body.scrollTop < 8) near(); };
}
const town = (c: City, note: string, go: () => void) => { const l = S.lights.find((x) => x.name === c.name && x.country === c.country); return row(l ? disc(l.stay, l.faint) : null, c.name, l ? stayLabel(l) : note, go); };

/** Choosing a town in the country on show, by name or by tapping the island. */
function add(from: () => void) {
  const code = open, own = cities.filter((c) => c.country === code), list = h("div", { className: "hits" }), show = (cs: City[]) => list.replaceChildren(...cs.map((c) => town(c, "", () => { field.blur(); pick(lightFor(c), () => { field.value = ""; add(from); }); })), ...(cs.length ? [] : [h("p", { className: "soft none" }, "Nothing by that name. Try the nearest bigger town.")]));
  const first = own.filter((c) => !S.lights.some((l) => l.name === c.name && l.country === code)).slice(0, 20);
  const field = h("input", { className: "field", type: "search", placeholder: "Search, or tap the map", autocomplete: "off", "aria-label": "Search for a town", oninput: () => { const q = field.value.trim(); show(q ? find(q, 400).filter((c) => c.country === code).slice(0, 7) : first); } });
  field.onkeydown = (e) => { if (e.key === "Enter") list.querySelector("button")?.click(); };
  sheet("add", h("div", { className: "find" }, back(), field), list); show(first); up(from);
}

/** Choosing a stay. The island shows the choice as the slider moves. */
function pick(l: Light, from: () => void) {
  const before = exists(l) ? { ...S.lights.find((x) => x.id === l.id)! } : null, code = l.country, last = STAYS.length - 1, name = h("b", {}); if (l.stay < 0) l.stay = 2;
  const first = !S.lights.some((x) => x.id !== l.id && x.country === code && !x.faint && x.stay > 0) && !(before && !before.faint && before.stay > 0);
  let at = l.stay, run = 0; const reach = (v: number) => { const i = Math.min(last - 1, Math.floor(v)); return STAYS[i].reach + (STAYS[i + 1].reach - STAYS[i].reach) * (v - i); };
  const input = h("input", { type: "range", min: "0", max: String(last), step: "0.01", value: String(at), "aria-label": "How long?" }), dial = h("div", { className: "dial" }, input, ...STAYS.map((_, i) => h("i", { style: `left:calc(30px + (100% - 60px)*${i / last})` }))); let goal = at;
  const paint = () => {
    l.stay = Math.round(at); S.draft = l; name.textContent = STAYS[l.stay].name; input.value = String(at); input.setAttribute("aria-valuetext", STAYS[l.stay].name); dial.className = `dial${l.faint ? " cool" : ""}`;
    dial.style.setProperty("--at", `calc(30px + (100% - 60px)*${at / last})`); dial.style.setProperty("--r", `${7 + 4.2 * at}px`);
    island.pulse = { id: l.id, reach: Math.max(reach(at) * S.spread, 60) / Math.max(STAYS[l.stay].reach * S.spread, 60), bead: 1.2 + at * 0.12, flood: 0, fresh: first }; island.redraw();
  };
  // The knob only ever rests on a stay. The island is drawn lightly while it moves and once in full when it stops.
  const settle = (to: number) => { goal = to; const id = ++run, a = at, t0 = performance.now(), go = (n: number) => { if (id !== run || S.draft !== l) return; const t = Math.min(1, Math.max(0, (n - t0) / 200)); at = a + (to - a) * (1 - (1 - t) ** 3); island.busy = true; paint(); if (t < 1) return void requestAnimationFrame(go); setTimeout(() => { if (id === run && S.draft === l) { island.busy = false; island.redraw(); } }, 160); }; requestAnimationFrame(go); };
  input.oninput = () => { const to = Math.round(+input.value); input.value = String(at); if (to !== goal) settle(to); };
  input.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); settle(Math.max(0, Math.min(last, goal + d))); } };
  const faint = h("input", { type: "checkbox", checked: !!l.faint, onchange: () => { if (faint.checked) l.faint = true; else delete l.faint; paint(); } });
  const when = h("input", { className: "field small", value: l.when ?? "", placeholder: "When", autocomplete: "off", "aria-label": "When", oninput: () => { l.when = when.value; } });
  const done = () => { run++; S.draft = null; island.busy = false; island.pulse = { id: "", reach: 1, bead: 1, flood: 0, fresh: false }; island.redraw(); };
  sheet("pick", head(l.name), h("p", { className: "say" }, h("span", {}, "How long?"), name), dial, h("label", { className: "switch" }, h("span", {}, "I don't really remember it"), faint), when,
    h("div", { className: "acts" }, before ? h("button", { className: "quiet", onclick: () => { done(); remove(l); about(code); label(); toast(`${l.name} is dark again.`); } }, "Remove") : null, h("button", { className: "go", onclick: () => {
      const was = rows().find((r) => r.code === code)?.share ?? 0, note = save(l);
      if (before || note.includes("Nothing changed")) { done(); about(code); label(); if (note) toast(note); return; }
      void celebrate(l, first && !l.faint && l.stay > 0, was);
    } }, before ? "Save" : "Light it up")));
  paint(); if (!landCanvas.hidden) label(l); up(() => { done(); from(); label(); });
}

let owed: { l: Light; first: boolean } | null = null, hurry: (() => void) | null = null;
/** A place is lit: the island gathers itself, leaps and turns once round, light and paper fly, and a sun comes up behind it. */
async function celebrate(l: Light, first: boolean, was: number) {
  const code = l.country, r = rows().find((x) => x.code === code)!, line = title.querySelector("p")!, count = beenCount(rows()), cool = !!l.faint, k = landCanvas.clientHeight; let on = true, leap = 0, told = false;
  if (landCanvas.hidden) { landCanvas.hidden = false; island.show(code); void globe.slide(-1.9, 500); } // lit before the island had arrived
  owed = { l, first }; clearBack(); pushBack(() => hurry?.()); names.replaceChildren(); landCanvas.style.transform = "none"; landCanvas.style.opacity = "1"; plus.classList.add("away"); tuck(); island.pulse.fresh = first; island.busy = true;
  shout.replaceChildren(caps(l.name), h("p", {}, first && counted.has(code) ? `Your ${nth(count)} country` : first && code === "ATA" ? `Your ${nth(continents(rows()).filter((c) => c.been).length)} continent` : stayLabel(l)));
  const sun = h("div", { className: "sun" }), rings = (cool ? ["#5f6fc0", "#8ea9ec", "#b9d3ff"] : ["#8a4f9e", "#e58a86", "#ffb878"]).map((c, i) => { const n = h("i", { style: `background:${c}` }); sun.append(n); return n; }); landCanvas.before(sun);
  const behind = h("canvas", { className: "party" }), front = h("canvas", { className: "party" }), W = app.clientWidth, Hh = app.clientHeight, fly = globe.ball.calm ? null : party(behind, front, cool, first);
  landCanvas.before(behind); shout.before(front); const won = first && !cool ? h("div", { className: "won" }) : null; if (won) { won.innerHTML = badge(code); shout.append(won); }
  let from = [W / 2, k]; const clamp = (v: number) => Math.max(0, Math.min(1, v)), T = first ? 4.7 : 3.9, soft = (v: number) => { const x = clamp(v); return x * x * x * (x * (6 * x - 15) + 10); }, t0 = performance.now();
  hurry = () => { leap = Math.max(leap, T - 1.1 - (performance.now() - t0) / 1000); };
  await new Promise<void>((end) => { const tick = (now: number) => {
    const s = globe.ball.calm ? T : Math.min(T, Math.max(0, now - t0) / 1000 + leap), a = clamp(s / 0.45), b = Math.max(0, s - 0.45), left = T - s, out = soft((left - 0.25) / 0.6), gather = a * a * (3 - 2 * a);
    const x = clamp(b / 2.3), spin = soft(x ** 0.72), dip = -0.07 * gather * (1 - soft(b / 0.3)), hop = (from: number, over: number) => Math.sin(Math.PI * clamp((b - from) / over)) ** 2, grow = clamp(b / 0.95), pop = b ? 1 + 2.6 * (grow - 1) ** 3 + 1.6 * (grow - 1) ** 2 : 0;
    island.yaw = (2 * Math.PI + 0.18) * spin - 0.18 * gather; island.size = 1 - 0.2 * gather + (b ? 0.2 * soft(1 - left / 1) : 0); island.bob = dip + 0.24 * hop(0, 0.95) + 0.04 * hop(0.9, 0.6);
    island.pulse = { id: l.id, reach: b ? 0.12 + 0.88 * pop : 1 - 0.88 * gather, bead: b ? 1 + 3.2 * (1 - clamp(b / 1.4)) ** 2 : 1 + 3.2 * gather, flood: first && b ? 3.4 * (1 - (1 - clamp(b / 1.5)) ** 2) : 0, fresh: first };
    if (b && on) { on = false; const [x, y] = island.place(l); from = [x, y + landCanvas.offsetTop]; }
    rings.forEach((ring, i) => { const p = clamp((b - 0.05 - (2 - i) * 0.1) / 0.7), e = 1 - (1 - p) ** 3 * (1 - 0.9 * p); const o_ = soft((left - (2 - i) * 0.1) / 0.8); ring.style.transform = `scale(${(1.5 - 0.34 * i) * e * (0.62 + 0.38 * o_)})`; ring.style.opacity = String(p ? o_ * [0.55, 0.6, 0.75][i] : 0); });
    line.textContent = r.been ? `${percent(was + (r.share - was) * (1 - (1 - clamp(b / 1.5)) ** 2))} lit` : r.note; shout.style.opacity = String(Math.min(clamp((b - 0.25) / 0.45), out)); shout.style.transform = `translateY(${14 * (1 - clamp((b - 0.25) / 0.6)) ** 2}px)`;
    fly?.(b, out, from, [W / 2, landCanvas.offsetTop + k * 0.5]); if (won) { const p = clamp((b - 0.9) / 0.5); won.style.transform = `rotate(${-4 + 14 * (1 - p)}deg) scale(${p ? 1 + 2.6 * (p - 1) ** 3 + 1.6 * (p - 1) ** 2 : 0})`; }
    if (left < 0.55 && !told && open === code) { told = true; about(code); } // the sheet comes back up as the island settles
    island.redraw(); if (s < T && open === code) requestAnimationFrame(tick); else end(); }; requestAnimationFrame(tick); });
  hurry = null; sun.remove(); behind.remove(); front.remove(); shout.style.opacity = "0"; Object.assign(island, { yaw: 0, bob: 0, size: 1, busy: false, pulse: { id: "", reach: 1, bead: 1, flood: 0, fresh: false } }); island.redraw(); if (open !== code) return;
  if (!told) about(code); label(S.draft ?? undefined);
}
const nth = (n: number) => (n === 1 ? "first" : `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`);
const caps = (name: string) => { const long = Math.max(...name.split(" ").map((w) => w.length)); return h("h1", { className: "caps", style: `font-size:${Math.min(38, Math.max(20, 330 / (long * 0.98)))}px` }, name); };

let open = "", guest = ""; let after = home;
/** Where the island sits as a piece of the globe: how far from its own place, and how big. */
const nest = (up: number) => { const g = globe.where(...island.mid, up), k = Math.max(0.12, Math.min(3, g.r / island.span)); return g.front ? [g.x - landCanvas.clientWidth / 2, g.y - landCanvas.offsetTop - landCanvas.clientHeight / 2, k] : [0, app.clientHeight * 0.3, 0.3]; };
const seat = ([x, y, k]: number[], e: number) => `translate(${x * (1 - e)}px,${y * (1 - e)}px) scale(${k + (1 - k) * e},${(k + (1 - k) * e) * (1.2 - 0.2 * e)})`;
/** Lift one country off the globe. It leaves from where it lies while the globe sinks away behind it. */
async function land(code: string, from: () => void = home, light?: Light) {
  if (!(outline(code) ?? shapes.get(code))) return; after = from; open = guest = code; globe.stop(); globe.onRest = () => {}; const zoom = Math.max(1.7, globe.ball.zoom);
  island.show(code); landCanvas.style.opacity = "0"; landCanvas.hidden = false; const at = nest(globe.up); landCanvas.style.transform = seat(at, 0); island.busy = true;
  head_(code); if (light) pick(light, () => about(code)); else about(code);
  void globe.slide(-1.9, 800).then(() => { if (open === code && globe.up < -1.8) globe.ball.look(...island.mid, zoom); });
  await tween(680, (t) => { const e = 1 - (1 - t) ** 3.2; landCanvas.style.transform = t < 1 ? seat(at, e) : "none"; landCanvas.style.opacity = String(Math.min(1, t * 9)); island.bob = 0.05 * Math.sin(t * Math.PI) * t; island.busy = t < 1; island.redraw(); }); if (open !== code) return; label(S.draft ?? undefined);
}
/** Put it back where it came from, meeting the globe on its way up. */
const leave = () => {
  if (!open) return; open = ""; names.replaceChildren(); title.hidden = true; if (globe.up < -1.5) globe.ball.look(...island.mid, Math.max(1.7, globe.ball.zoom)); after(); island.busy = true;
  const t0 = performance.now(), go = (now: number) => { if (open) return; const t = globe.ball.calm ? 1 : Math.min(1, Math.max(0, now - t0) / 620); if (t === 1) { landCanvas.hidden = true; return; } landCanvas.style.transform = seat(nest(Math.max(globe.up, globe.goal - 0.3)), 1 - t * t * (3 - 2 * t)); landCanvas.style.opacity = String(Math.min(1, (1 - t) * 5)); requestAnimationFrame(go); }; requestAnimationFrame(go);
};
const head_ = (code: string) => { const r = rows().find((x) => x.code === code); title.hidden = false; title.replaceChildren(caps(countryName.get(code)!), h("p", {}, r ? r.note : "Not been yet")); };
function tween(ms: number, f: (t: number) => void) { if (globe.ball.calm) ms = 1; const id = open, t0 = performance.now(); return new Promise<void>((done) => { const go = (n: number) => { if (id !== open || (hurry && !landCanvas.hidden)) return done(); const t = Math.max(0, Math.min(1, (n - t0) / ms)); f(t); t < 1 ? requestAnimationFrame(go) : done(); }; requestAnimationFrame(go); }); }
/** The name above, the stays below. A country with nothing in it goes straight to choosing a town. */
function about(code: string) {
  const r = rows().find((x) => x.code === code), again = () => { about(code); label(); }; head_(code); if (!r) return add(leave);
  sheet("land", ...r.lights.map((l) => row(disc(l.stay, l.faint), l.name, [stayLabel(l), l.when].filter(Boolean).join(", "), () => pick({ ...l }, again)))); up(leave);
  adding = () => add(again); plus.classList.remove("away"); plus.classList.add("in"); // the same plus stays put, and now adds to this country
}
function label(only?: Light) {
  const w = landCanvas.clientWidth, taken: number[][] = []; names.replaceChildren(); if (hurry) return;
  for (const l of (only ? [only] : S.lights).filter((x) => x.country === open).sort((a, b) => b.stay - a.stay).slice(0, 5)) { const [x, y] = island.place(l), n = h("span", {}, l.name), top = landCanvas.offsetTop; names.append(n); const W = n.offsetWidth, left = x + W + 14 > w ? x - W - 10 : x + 10, box = [left, y - 10, left + W, y + 10]; if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) { n.remove(); continue; } taken.push(box); n.style.transform = `translate(${left}px,${top + y - 10}px)`; }
  names.animate([{ opacity: 0 }, { opacity: 1 }], 300);
}
// Swipe sideways to the next country you've been to, and back to the one you opened even if you haven't; a short drag just turns the island. A drag adds to whatever movement is still going on
// from the last one, so the island can be caught mid-flight. Names wait until it is let go and still.
{ let from: { x: number; y: number; id: number; t: number } | null = null, dx = 0, slip = 0, lean = 0, turn = 0, moving = false, going: Promise<unknown> | null = null;
  const put = () => { const d = from ? dx : 0; island.yaw = Math.max(-0.7, Math.min(0.7, lean + d / 260)); landCanvas.style.transform = `translateX(${slip + d * 0.45}px)`; island.redraw(); };
  /** Move by itself for a while. True if nothing newer took over and the same country is still open. */
  const glide = async (ms: number, f: (t: number) => void) => { const id = ++turn, code = open; moving = true; await tween(ms, (t) => { if (id === turn) { f(t); put(); } }); if (id === turn) moving = false; return id === turn && open === code; };
  const rest = () => { if (from) return; island.busy = false; island.redraw(); label(S.draft ?? undefined); };
  landCanvas.onpointerdown = (e) => { if (hurry) return hurry(); if (from) return; landCanvas.setPointerCapture(e.pointerId); if (!moving) slip = lean = 0; from = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; dx = 0; names.replaceChildren(); island.busy = true; };
  landCanvas.onpointermove = (e) => { if (from?.id !== e.pointerId) return; dx = e.clientX - from.x; if (!going) put(); };
  const end = async (e: PointerEvent) => { if (from?.id !== e.pointerId) return; const start = from, far = dx;
    if (e.type === "pointerup" && Math.abs(far) < 8 && Math.abs(e.clientY - start.y) < 8 && e.timeStamp - start.t < 400) { from = null; if (moving) return; slip = lean = 0; put(); landCanvas.style.transform = "none"; island.busy = false; const g = island.at(e.clientX, e.clientY - landCanvas.offsetTop), c = g && nearest(g[0], g[1], open), code = open; if (c) pick(lightFor(c), () => about(code)); else label(S.draft ?? undefined); return; }
    if (going) await going; if (from !== start) return; slip += far * 0.45; lean = Math.max(-0.7, Math.min(0.7, lean + far / 260)); from = null; if (!open) return;
    const been = rows().map((r) => r.code), list = been.includes(guest) ? been : [guest, ...been], i = list.indexOf(open), next = list[(i + (far < 0 ? 1 : -1) + list.length) % list.length], w = landCanvas.clientWidth, y0 = lean, x0 = slip;
    if (Math.abs(far) < 70 || !(panel.dataset.kind === "land" || (panel.dataset.kind === "add" && !been.includes(open))) || !next || next === open) { if (await glide(500, (t) => { const k = Math.exp(-5 * t) * Math.cos(t * 7) * (1 - t); lean = y0 * k; slip = x0 * k; })) rest(); return; }
    const d = Math.sign(far), gone = (going = glide(190, (t) => { slip = x0 + (d * w * 1.1 - x0) * t * t; })), ok = await gone; going = null; if (!ok) return; open = next; island.show(next); about(next);
    if (await glide(560, (t) => { const e = 1 - (1 - t) ** 4; slip = -d * w * 1.1 * (1 - e); lean = -d * 0.6 * (1 - e); })) rest(); };
  landCanvas.onpointerup = landCanvas.onpointercancel = (e) => void end(e); }

// The counter at the top opens this: how much of the world, and a sticker for every country.
const badge = (code: string) => sticker(code, countryName.get(code)!, drawn(code, 60, 30, CLOSE.get(code)));
const continents = (rs: Row[]) => [...new Set(continent.values())].filter(Boolean).sort().map((name) => { const all = [...counted].filter((c) => continent.get(c) === name), here = rs.filter((r) => r.been && continent.get(r.code) === name); return { name, all: all.length, been: here.filter((r) => counted.has(r.code)).length || (here.length ? 1 : 0) }; });
function stats() {
  const rs = rows(), cs = continents(rs), been = rs.filter((r) => r.been), seen = S.lights.filter((l) => !l.faint && l.stay > 0).sort((a, b) => b.lat - a.lat), fact = (n: string, what: string) => h("div", {}, h("b", {}, n), h("span", {}, what));
  const stickers = h("div", { className: "stickers" }, ...been.map((r, i) => { const b = h("button", { style: `rotate:${[-3, 2, -1, 3, -2, 1][i % 6]}deg`, onclick: () => void land(r.code, stats) }); b.innerHTML = badge(r.code); return b; }));
  sheet("stats", h("div", { className: "find" }, back("Close")), h("div", { className: "facts" }, fact(String(beenCount(rs)), `of ${counted.size} countries`), fact(String(cs.filter((c) => c.been).length), "of 7 continents"), fact(percent(total(rs)), "of land lit")),
    h("div", { className: "lots" }, ...cs.map((c) => h("div", { className: c.been ? "" : "none_" }, h("span", {}, c.name), h("span", { className: "bar", style: `--n:${c.all ? c.been / c.all : c.been}` }), h("span", { className: "num soft" }, c.all ? `${c.been} of ${c.all}` : c.been ? "Been" : "")))), stickers,
    seen.length > 1 && h("div", { className: "ends" }, h("p", {}, h("span", { className: "soft" }, "Furthest north"), seen[0].name), h("p", {}, h("span", { className: "soft" }, "Furthest south"), seen.at(-1)!.name)));
  globe.roam(); globe.slide(above()); globe.onRest = () => {}; up(home);
}

// Settings and backup
function settings() {
  const phone = location.hostname === "have-been.invalid", later = () => toast("Files don't work in the phone prototype yet. They do in a browser.");
  const read = (f: (lights: Light[], spread: number) => void) => { if (phone) return later(); const i = h("input", { type: "file", accept: ".json,application/json" }); i.onchange = async () => { try { const raw = JSON.parse(await i.files![0].text()); if (raw?.version !== 1 || !Array.isArray(raw.lights) || !raw.lights.every((l: any) => typeof l?.id === "string" && typeof l.name === "string" && countryName.has(l.country) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180 && STAYS[l.stay])) throw 0; f(raw.lights, raw.spread >= 0.5 && raw.spread <= 4 ? raw.spread : 1.5); } catch { toast("That file isn't a Have Been map. Nothing changed."); } }; i.click(); };
  const show = (text: string) => { home(); globe.sweep(); toast(text); };
  sheet("settings", head("Settings"),
    h("section", {}, h("h2", {}, "Grain"), h("div", { className: "acts" }, ...(Object.keys(GRAINS) as (keyof typeof GRAINS)[]).map((p) => h("button", { className: S.grain === p ? "line on" : "line", onclick: () => { S.grain = p; paper(); home(); globe.redraw(); } }, p)))),
    h("section", {}, h("h2", {}, "Backup"),
      h("div", { className: "acts" }, h("button", { className: "line", onclick: () => { if (phone) return later(); const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ version: 1, spread: S.spread, lights: S.lights }, null, 2)], { type: "application/json" })), download: "have-been-backup.json" }); a.click(); toast(`Saved ${plural(S.lights.length, "place", "places")}.`); } }, "Save a copy"),
        h("button", { className: "line", onclick: () => read((lights, spread) => { const n = S.lights.length; if (n && !confirm(`Replace the ${plural(n, "place", "places")} on your map with the ${lights.length} in this copy?`)) return; S.lights = lights; S.spread = spread; show(`Restored ${plural(lights.length, "place", "places")}.`); }) }, "Restore"))),
    h("section", {}, h("h2", {}, "Add trips from a file"),
      h("div", { className: "acts" }, h("button", { className: "line", onclick: () => read((lights) => { const old = new Map(S.lights.map((l) => [l.id, l])), n = lights.filter((l) => !save({ ...l, id: old.has(l.id) ? `${l.id}+` : l.id }).includes("Nothing changed")).length; show(`${plural(n, "place", "places")} added.`); }) }, "Choose a file"), h("button", { className: "line", onclick: () => show("This is what an import looks like.") }, "Show me"))),
    h("section", { className: "credits soft" }, h("p", {}, "Have Been never sends anything anywhere."), h("p", {}, "Towns: GeoNames, CC BY 4.0. Countries: mledoze/countries, ODbL. Borders: Natural Earth. Type: Figtree and Josefin Sans, OFL.")));
  globe.roam(); globe.slide(above()); globe.onRest = () => {}; up(door);
}

globe.onPress = (lon, lat) => { const c = panel.hidden ? globe.country(lon, lat) : undefined; return c && countryName.has(c) ? c : undefined; };
globe.onTap = (lon, lat) => { if (!panel.hidden) { if (panel.dataset.kind === "door") goBack(); return; } const c = globe.country(lon, lat); if (c && countryName.has(c)) void land(c); };


/** It starts as night over where they probably are: the stars fade in round the Earth's outline, then the sun comes round from
 *  behind. Until someone touches it, the globe drifts closer. */
export async function rouse() {
  globe.ball.look(here.lon, here.lat, 1); globe.dark(); const bar = document.querySelector<HTMLElement>("#wake i"); await globe.load((n) => bar?.style.setProperty("--n", String(0.15 + 0.85 * n))); document.querySelector("#wake")?.classList.add("made"); await new Promise((r) => setTimeout(r, 420)); let touched = false; const wake = document.querySelector("#wake");
  const begin = () => { globe.sunrise(6500, () => touched); if (!touched) globe.drift({ lon: here.lon, lat: here.lat, zoom: 3.2 }, 48000); setTimeout(() => { app.classList.replace("asleep", "dawn"); setTimeout(() => app.classList.remove("dawn"), 1700); }, touched ? 0 : 3400); };
  requestAnimationFrame(() => requestAnimationFrame(() => { wake?.classList.add("up"); setTimeout(() => wake?.remove(), 1900); setTimeout(begin, 1300); }));
  const stop = () => { touched = true; app.classList.remove("asleep", "dawn"); globe.stop(); }; for (const e of ["pointerdown", "keydown", "wheel"]) addEventListener(e, stop, { once: true, capture: true });
}
