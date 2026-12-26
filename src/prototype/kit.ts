// PROTOTYPE, throwaway. Data, drawing and small pieces shared by the three layouts.
import { geoAzimuthalEqualArea, geoCentroid, geoContains, geoEqualEarth, geoMercator, geoOrthographic, geoPath, geoArea } from "d3-geo";
import { feature } from "topojson-client";
import { STAYS, falloff, km, litShare, type Light } from "../light";
import type { Party } from "./party";
export { STAYS, km, type Light };

declare const __PLACES__: { code: string; name: string; continent: string; country: boolean; at: [number, number] }[];
declare const __TOPO__: any;
declare const __TOPO_LOW__: any;
declare const __CITIES__: string;

export const countryName = new Map(__PLACES__.map((p) => [p.code, p.name]));
/** The 195 countries. Everywhere else can be lit, but isn't counted as one. */
export const counted = new Set(__PLACES__.filter((p) => p.country).map((p) => p.code)), continent = new Map(__PLACES__.map((p) => [p.code, p.continent]));
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export type City = { name: string; key: string; country: string; lat: number; lon: number };
export const cities: City[] = __CITIES__.split("\n").map((l) => {
  const [name, country, lat, lon] = l.split("\t");
  return { name, key: fold(name), country, lat: +lat, lon: +lon };
});
const load = (topo: any) => {
  const m = new Map<string, any>();
  const polys = (g: any) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
  for (const f of (feature(topo, topo.objects.countries) as any).features) {
    const had = m.get(f.id);
    m.set(f.id, had ? { ...had, geometry: { type: "MultiPolygon", coordinates: [...polys(had.geometry), ...polys(f.geometry)] } } : f);
  }
  return m;
};
export const shapes = load(__TOPO__), low = load(__TOPO_LOW__);
const world = [...shapes.values()].reduce((n, s) => n + geoArea(s), 0);

// Made-up trips
const at = (name: string, country: string, stay: number, faint = false, when = ""): Light => {
  const c = cities.find((c) => c.name === name && c.country === country);
  if (!c) throw new Error(`No town ${name}`);
  return { id: name, name, country, lat: c.lat, lon: c.lon, stay, ...(faint && { faint }), ...(when && { when }) };
};
const TRIPS = [
  at("Melbourne", "AUS", 5), at("Hobart", "AUS", 3, false, "2021"), at("Perth", "AUS", 2, false, "2019"), at("Cairns", "AUS", 2), at("Adelaide", "AUS", 1),
  at("Dunedin", "NZL", 2, false, "2018"), at("Wellington", "NZL", 2), at("Oxford", "GBR", 4, false, "2014"), at("Edinburgh", "GBR", 2), at("London", "GBR", 2),
  at("Lisbon", "PRT", 3, false, "2016"), at("Porto", "PRT", 2), at("Bergen", "NOR", 2), at("Oslo", "NOR", 1), at("Bologna", "ITA", 2), at("Palermo", "ITA", 3, false, "2022"),
  at("Kyoto", "JPN", 2, false, "2017, 2023"), at("Tokyo", "JPN", 3, false, "2017, 2023"), at("Hanoi", "VNM", 2), at("Da Nang", "VNM", 2), at("Santiago", "CHL", 3), at("Punta Arenas", "CHL", 2),
  at("Marrakesh", "MAR", 2), at("Vancouver", "CAN", 2, true), at("Toronto", "CAN", 1, true), at("Singapore", "SGP", 0), at("Doha", "QAT", 0),
];

// State, in memory only
export const S = { lights: TRIPS as Light[], spread: 1.5, draft: null as Light | null, party: "Birds" as Party };
let listeners: (() => void)[] = [];
export const onChange = (f: () => void) => { listeners.push(f); return () => { listeners = listeners.filter((g) => g !== f); }; };
export const changed = () => listeners.forEach((f) => f());
export const toggleTrips = () => { S.lights = S.lights.length ? [] : TRIPS; changed(); };
export const shown = () => (S.draft ? [...S.lights.filter((l) => l.id !== S.draft!.id), ...(S.draft.stay >= 0 ? [S.draft] : [])] : S.lights);
export const fresh = (c: { name: string; country: string; lat: number; lon: number }): Light =>
  ({ id: Math.random().toString(36).slice(2), name: c.name, country: c.country, lat: c.lat, lon: c.lon, stay: -1 });
/** The existing light for a town, or a new unset one. */
export const lightFor = (c: City) => ({ ...(S.lights.find((l) => l.name === c.name && l.country === c.country) ?? fresh(c)) });
export const exists = (l: Light) => S.lights.some((x) => x.id === l.id);

/** Placeholder for the real areas (#3): anything within 22 km shares one. */
export function save(l: Light): string {
  const rank = (x: Light) => (x.faint ? 0 : 10) + x.stay;
  const clash = S.lights.find((x) => x.id !== l.id && km(x.lat, x.lon, l.lat, l.lon) < 22);
  S.draft = null;
  if (clash && rank(clash) >= rank(l)) { changed(); return `${l.name} is already lit from ${clash.name}. Nothing changed.`; }
  S.lights = [...S.lights.filter((x) => x.id !== l.id && x !== clash), l];
  changed();
  return clash ? `${l.name} now lights this area instead of ${clash.name}.` : "";
}
export const remove = (l: Light) => { S.draft = null; S.lights = S.lights.filter((x) => x.id !== l.id); changed(); };

export const percent = (v: number) => (v <= 0 ? "0%" : v < 0.001 ? "under 0.1%" : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export type Row = { code: string; name: string; lights: Light[]; share: number; been: boolean; note: string };
export function rows(): Row[] {
  return [...Map.groupBy(S.lights, (l) => l.country)].map(([code, ls]) => {
    const share = shapes.has(code) ? litShare(shapes.get(code), ls, S.spread) : 0;
    const been = ls.some((l) => !l.faint && l.stay > 0);
    return { code, name: countryName.get(code)!, lights: [...ls].sort((a, b) => b.stay - a.stay), share, been,
      note: been ? `${percent(share)} lit` : ls.some((l) => !l.faint) ? "Passed through" : "Not remembered" };
  }).sort((a, b) => +b.been - +a.been || b.share - a.share);
}
export const total = (rs: Row[]) => rs.reduce((n, r) => n + (shapes.has(r.code) ? r.share * geoArea(shapes.get(r.code)) : 0), 0) / world;
export const beenCount = (rs: Row[]) => rs.filter((r) => r.been && counted.has(r.code)).length;
export const stayLabel = (l: Light) => STAYS[l.stay].name + (l.faint ? ", not remembered" : "");

export function find(text: string, limit = 8): City[] {
  const q = fold(text.trim());
  if (q.length < 2) return [];
  const [town, where] = q.split(",").map((s) => s.trim());
  return cities.filter((c) => c.key.startsWith(town) && (!where || fold(countryName.get(c.country)!).startsWith(where))).slice(0, limit);
}
export const countryAt = (lon: number, lat: number) => [...low].find(([id, s]) => countryName.has(id) && geoContains(s, [lon, lat]))?.[0];
export function nearest(lon: number, lat: number, country?: string): City | undefined {
  let best = Infinity, city: City | undefined;
  for (const c of cities) if (!country || c.country === country) { const d = km(lat, lon, c.lat, c.lon); if (d < best) { best = d; city = c; } }
  return city;
}

// DOM
type Kid = Node | string | null | false | undefined;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n && k !== "style" ? ((n as any)[k] = v) : v != null && n.setAttribute(k, v);
  n.append(...(kids.filter((k) => k !== null && k !== false && k !== undefined) as (Node | string)[]));
  return n;
}
const ICONS: Record<string, string> = {
  back: "M15 5l-7 7 7 7", close: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  tune: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
};
export function icon(name: keyof typeof ICONS, label: string, onclick: () => void, cls = "") {
  const b = h("button", { className: `icon ${cls}`, onclick, "aria-label": label });
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return b;
}
export function orb(stay: number, faint?: boolean) {
  const size = 7 + stay * 5, c = tone(STAYS[stay].glow, faint);
  return h("span", { className: "orb" }, h("i", { style: `width:${size}px;height:${size}px;background:${c};box-shadow:0 0 ${stay * 2.5}px ${c}` }));
}
let toastTimer: any;
export function toast(text: string) {
  document.querySelector(".toast")?.remove();
  clearTimeout(toastTimer);
  if (!text) return;
  document.querySelector("#app")!.append(h("p", { className: "toast", role: "status" }, text));
  toastTimer = setTimeout(() => document.querySelector(".toast")?.remove(), 5000);
}
export const remembered = (l: Light, on: () => void) => {
  const i = h("input", { type: "checkbox", checked: !!l.faint, onchange: () => { if (i.checked) l.faint = true; else delete l.faint; on(); } });
  return h("label", { className: "switch" }, h("span", {}, "I don't really remember it", h("small", { className: "soft" }, "Glows blue and never counts")), i);
};
export const whenField = (l: Light) =>
  h("input", { className: "input", value: l.when ?? "", placeholder: "When, if you like: 1998, 2019", autocomplete: "off", "aria-label": "When", oninput: (e: any) => { l.when = e.target.value; } });

export function settings() {
  const out = h("output", { className: "num" }, `${S.spread}×`);
  const stub = (t: string) => () => toast(`Prototype: ${t}`);
  return h("div", { className: "settings" },
    h("section", {}, h("div", { className: "row" }, h("h2", {}, "How far light spreads"), out),
      h("input", { type: "range", min: "0.5", max: "4", step: "0.5", value: String(S.spread), "aria-label": "How far light spreads",
        oninput: (e: any) => { S.spread = +e.target.value; out.textContent = `${S.spread}×`; changed(); } })),
    h("section", {}, h("h2", {}, "Backup"),
      h("p", { className: "soft" }, "Your map is only on this phone. Save a backup somewhere else now and then."),
      h("div", { className: "pair" }, h("button", { className: "line", onclick: stub("this would save a backup file.") }, "Save a backup"),
        h("button", { className: "line", onclick: stub("this would open a file and replace your map.") }, "Restore"))),
    h("section", {}, h("h2", {}, "Add trips from a file"),
      h("p", { className: "soft" }, "Bring in a list of trips prepared for you by an agent or script."),
      h("button", { className: "line", onclick: stub("this would open an import file.") }, "Choose a file")),
    h("section", {}, h("h2", {}, "About"),
      h("p", { className: "soft" }, "Have Been never sends anything anywhere."),
      h("p", { className: "soft small" }, "Towns from GeoNames, CC BY 4.0. Countries from mledoze/countries, ODbL. Borders from Natural Earth.")));
}

// Back
const stack: (() => void)[] = [];
export const pushBack = (f: () => void) => { stack.push(f); };
export const dropBack = (f: () => void) => { const i = stack.lastIndexOf(f); if (i >= 0) stack.splice(i, 1); };
export const clearBack = () => { stack.length = 0; };
(window as any).goBack = () => { const f = stack.pop(); f?.(); return !!f; };
export const goBack = () => (window as any).goBack();

// Drawing
const LAND = [43, 52, 84], WARM = [255, 184, 77], HOT = [255, 244, 214], COOL = [112, 138, 205];
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: number[]) => `rgb(${c.map(Math.round).join()})`;
export const tone = (v: number, faint?: boolean) =>
  css(faint ? mix(LAND, COOL, v * 0.75) : v < 0.7 ? mix(LAND, WARM, v / 0.7) : mix(WARM, HOT, (v - 0.7) / 0.3));
type Ctx = CanvasRenderingContext2D;
function glow(ctx: Ctx, l: Light, r: number) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, tone(STAYS[l.stay].glow * falloff(i / 12), l.faint));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
}
const reachKm = (l: Light) => STAYS[l.stay].reach * S.spread;
function dot(ctx: Ctx, x: number, y: number, l: Light) {
  ctx.beginPath(); ctx.arc(x, y, 1.6 + l.stay * 0.25, 0, 7);
  ctx.fillStyle = l.faint ? "#a9bcf5" : "#fffaf0"; ctx.fill();
  ctx.lineWidth = 0.8; ctx.strokeStyle = "#141a33"; ctx.stroke();
}
function names(ctx: Ctx, pts: { l: Light; x: number; y: number }[]) {
  const taken: number[][] = [];
  ctx.font = "500 13px Roboto, system-ui, sans-serif"; ctx.lineJoin = "round";
  for (const { l, x, y } of [...pts].sort((a, b) => b.l.stay - a.l.stay)) {
    const w = ctx.measureText(l.name).width, box = [x + 6, y - 9, x + 12 + w, y + 9];
    if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
    taken.push(box);
    ctx.lineWidth = 3.5; ctx.strokeStyle = "#141a33cc"; ctx.strokeText(l.name, x + 8, y + 4.5);
    ctx.fillStyle = "#fff"; ctx.fillText(l.name, x + 8, y + 4.5);
  }
}
function size(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth, H = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr); }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, H);
  return { ctx, w, H, dpr };
}

/** One country drawn to fit, with its lights. Returns the inverse projection for taps. */
export function portrait(canvas: HTMLCanvasElement, code: string, o: { pad?: number; around?: boolean; names?: boolean } = {}) {
  const { ctx, w, H } = size(canvas), shape = shapes.get(code), ls = shown().filter((l) => l.country === code), pad = o.pad ?? 6;
  if (!w || !shape) return null;
  const parts = shape.geometry.type === "Polygon" ? [shape.geometry.coordinates] : shape.geometry.coordinates;
  const areas = parts.map((c: any) => geoArea({ type: "Polygon", coordinates: c } as any)), max = Math.max(...areas);
  // Ignore far-flung scraps when framing, unless something there is lit.
  const main = { type: "GeometryCollection", geometries: [{ type: "MultiPolygon", coordinates: parts.filter((_: any, i: number) => areas[i] > max * 0.03) }, { type: "MultiPoint", coordinates: ls.map((l) => [l.lon, l.lat]) }] } as any;
  const [lon, lat] = geoCentroid(main.geometries[0]);
  const p = geoAzimuthalEqualArea().rotate([-lon, -lat]).clipAngle(70).fitExtent([[pad, pad], [w - pad, H - pad]], main);
  if (p.scale() > 60000) p.scale(60000);
  const path = geoPath(p, ctx);
  if (o.around) for (const [id, s] of low) if (id !== code) { ctx.beginPath(); path(s); ctx.fillStyle = "#1c2442"; ctx.fill(); }
  ctx.beginPath(); path(shape); ctx.fillStyle = css(LAND); ctx.fill();
  ctx.save(); ctx.clip(); ctx.globalCompositeOperation = "lighten";
  for (const l of ls) { const [x, y] = p([l.lon, l.lat])!; ctx.save(); ctx.translate(x, y); glow(ctx, l, (reachKm(l) / 6371) * p.scale()); ctx.restore(); }
  ctx.restore();
  const pts = ls.map((l) => { const [x, y] = p([l.lon, l.lat])!; return { l, x, y }; });
  if (o.around) for (const q of pts) dot(ctx, q.x, q.y, q.l);
  if (o.names) names(ctx, pts);
  return { invert: (x: number, y: number) => p.invert!([x, y])!, hit: (x: number, y: number) => pts.find((q) => Math.hypot(q.x - x, q.y - y) < 22)?.l };
}
export function strip(canvas: HTMLCanvasElement) {
  const { ctx, w, H } = size(canvas);
  if (!w) return;
  const land = { type: "FeatureCollection", features: [...low].filter(([id]) => id !== "ATA").map(([, s]) => s) } as any;
  const p = geoEqualEarth().rotate([-11, 0]).fitExtent([[8, 4], [w - 8, H - 4]], land), path = geoPath(p, ctx);
  for (const f of land.features) { ctx.beginPath(); path(f); ctx.fillStyle = css(LAND); ctx.fill(); }
  for (const [code, group] of Map.groupBy(shown(), (l) => l.country)) {
    if (!shapes.has(code)) continue;
    ctx.save(); ctx.beginPath(); path(shapes.get(code)); ctx.clip(); ctx.globalCompositeOperation = "lighten";
    for (const l of group) { const [x, y] = p([l.lon, l.lat])!; ctx.save(); ctx.translate(x, y); glow(ctx, l, (reachKm(l) / 6371) * p.scale()); ctx.restore(); }
    ctx.restore();
  }
}

// Gestures
type Hands = { pan(dx: number, dy: number): void; zoom(f: number, x: number, y: number): void; tap(x: number, y: number): void; fling?(vx: number, vy: number): void; down?(x: number, y: number): boolean; move?(x: number, y: number): void };
function hands(el: HTMLElement, g: Hands) {
  const pts = new Map<number, [number, number]>();
  let moved = 0, multi = false, grabbed = false, v = [0, 0], last = 0;
  const pos = (e: PointerEvent | WheelEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  el.addEventListener("pointerdown", (e) => {
    el.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
    if (pts.size === 1) { moved = 0; multi = false; v = [0, 0]; last = e.timeStamp; grabbed = !!g.down?.(...pos(e)); } else multi = true;
  });
  el.addEventListener("pointermove", (e) => {
    const was = pts.get(e.pointerId); if (!was) return;
    const now = pos(e), dx = now[0] - was[0], dy = now[1] - was[1];
    if (pts.size === 1) {
      moved += Math.hypot(dx, dy);
      if (grabbed) { g.move?.(...now); pts.set(e.pointerId, now); return; }
      if (moved > 6 || multi) g.pan(dx, dy);
      const dt = Math.max(1, e.timeStamp - last); last = e.timeStamp;
      v = [v[0] * 0.6 + (dx / dt) * 0.4, v[1] * 0.6 + (dy / dt) * 0.4];
    } else {
      const other = [...pts].find(([id]) => id !== e.pointerId)![1];
      g.zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      g.pan(dx / 2, dy / 2);
    }
    pts.set(e.pointerId, now);
  });
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId) || pts.size || grabbed) return;
    if (e.type === "pointerup" && moved <= 6 && !multi) g.tap(...pos(e));
    else if (!multi && e.timeStamp - last < 60 && Math.hypot(v[0], v[1]) > 0.15) g.fling?.(v[0], v[1]);
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("wheel", (e) => { e.preventDefault(); g.zoom(Math.exp(-e.deltaY / 400), ...pos(e)); }, { passive: false });
}

const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const RAD = Math.PI / 180;
export type Cam = { lon: number; lat: number; z: number };
/** Shared camera: a point at the middle, and pixels per radian of the earth's surface there. */
export abstract class Mover {
  cam: Cam = { lon: 135, lat: -12, z: 1 };
  /** How much of the bottom is covered, so the middle sits in what's left. */
  covered = 0;
  moving = false;
  onTap: (lon: number, lat: number, hit?: Light) => void = () => {};
  grab: { down(x: number, y: number): boolean; move(x: number, y: number): void } | null = null;
  protected pts: { l: Light; x: number; y: number }[] = [];
  private frame = 0; private run = 0; private settle: any;
  constructor(readonly canvas: HTMLCanvasElement, protected min: () => number, protected max: number) {
    hands(canvas, {
      pan: (dx, dy) => { this.run++; this.pan(dx, dy); this.touch(); },
      zoom: (f) => { this.run++; this.cam.z = clamp(this.cam.z * f, this.min(), this.max); this.touch(); },
      tap: (x, y) => { const hit = this.pts.filter((p) => Math.hypot(p.x - x, p.y - y) < 20).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]?.l, at = this.invert(x, y); if (at) this.onTap(at[0], at[1], hit); },
      fling: (vx, vy) => {
        if (still.matches) return;
        const id = ++this.run; let t = performance.now();
        const go = (n: number) => { if (id !== this.run) return; const dt = n - t; t = n; const k = Math.exp(-dt / 260); this.pan(vx * dt, vy * dt); vx *= k; vy *= k; this.touch(); if (Math.hypot(vx, vy) > 0.02) requestAnimationFrame(go); };
        requestAnimationFrame(go);
      },
      down: (x, y) => this.grab?.down(x, y) ?? false, move: (x, y) => this.grab?.move(x, y),
    });
    new ResizeObserver(() => { this.cam.z = Math.max(this.cam.z, this.min()); this.redraw(); }).observe(canvas);
  }
  touch() { this.moving = true; this.redraw(); clearTimeout(this.settle); this.settle = setTimeout(() => { this.moving = false; this.redraw(); }, 120); }
  redraw() { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.canvas.isConnected && this.paint()); }
  fly(to: Partial<Cam> & { covered?: number }, ms = 700) {
    const a = { ...this.cam, covered: this.covered }, b = { ...a, ...to }, id = ++this.run, t0 = performance.now();
    b.z = clamp(b.z, this.min(), this.max);
    const dLon = ((((b.lon - a.lon) % 360) + 540) % 360) - 180, far = Math.hypot(dLon, b.lat - a.lat);
    if (still.matches) ms = 0;
    const dip = Math.max(0, Math.min(1.6, far / 60 - 0.2)) * (Math.min(a.z, b.z) > this.min() * 1.6 ? 1 : 0);
    const go = (n: number) => {
      if (id !== this.run) return;
      const u = ms ? clamp((n - t0) / ms, 0, 1) : 1, e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      this.cam = { lon: a.lon + dLon * e, lat: a.lat + (b.lat - a.lat) * e, z: Math.max(this.min(), Math.exp(Math.log(a.z) * (1 - e) + Math.log(b.z) * e - dip * Math.sin(Math.PI * e))) };
      this.covered = a.covered + (b.covered - a.covered) * e;
      this.touch();
      if (u < 1) requestAnimationFrame(go);
    };
    go(ms ? t0 : t0 + 1);
  }
  protected abstract pan(dx: number, dy: number): void;
  protected abstract paint(): void;
  protected abstract invert(x: number, y: number): [number, number] | null;
  /** Zoom that makes a country fill the space. */
  zoomFor(code: string) { return Math.min(this.room() * 0.42 / Math.max(0.02, Math.sqrt(geoArea(shapes.get(code)) / Math.PI)) * 0.62, this.max * 0.25); }
  room() { return Math.min(this.canvas.clientWidth, this.canvas.clientHeight - this.covered); }
}
export const middle = (code: string) => {
  const g = shapes.get(code).geometry;
  const parts = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const big = parts.map((c: any) => ({ type: "Polygon", coordinates: c })).sort((a: any, b: any) => geoArea(b) - geoArea(a))[0];
  const [lon, lat] = geoCentroid(big as any); return { lon, lat };
};

export class Globe extends Mover {
  constructor(canvas: HTMLCanvasElement) { super(canvas, () => this.room() / 2 - 18, 9000); }
  private get mid() { return [this.canvas.clientWidth / 2, (this.canvas.clientHeight - this.covered) / 2]; }
  private proj(w: number, H: number) {
    return geoOrthographic().rotate([-this.cam.lon, -this.cam.lat]).scale(this.cam.z).translate(this.mid as any).clipAngle(90).precision(0.6).clipExtent([[-20, -20], [w + 20, H + 20]] as any);
  }
  protected pan(dx: number, dy: number) {
    this.cam.lon -= (dx / this.cam.z / Math.max(0.35, Math.cos(this.cam.lat * RAD))) / RAD;
    this.cam.lat = clamp(this.cam.lat + dy / this.cam.z / RAD, -80, 80);
  }
  protected invert(x: number, y: number) {
    const [mx, my] = this.mid;
    if (Math.hypot(x - mx, y - my) > this.cam.z) return null;
    return geoOrthographic().rotate([-this.cam.lon, -this.cam.lat]).scale(this.cam.z).translate([mx, my]).invert!([x, y]) as [number, number];
  }
  protected paint() {
    const { ctx, w, H } = size(this.canvas); if (!w) return;
    const [mx, my] = this.mid, R = this.cam.z, set = this.moving ? low : shapes;
    // clipExtent would replace the horizon clip, so only use it once the horizon is off screen.
    const p = R > Math.hypot(w, H) ? this.proj(w, H) : geoOrthographic().rotate([-this.cam.lon, -this.cam.lat]).scale(R).translate([mx, my]).clipAngle(90).precision(0.6);
    const path = geoPath(p, ctx), look: [number, number] = [this.cam.lon, this.cam.lat];
    ctx.fillStyle = "#0d1228"; ctx.fillRect(0, 0, w, H);
    ctx.beginPath(); ctx.arc(mx, my, R, 0, 7); ctx.fillStyle = "#1a2140"; ctx.fill();
    ctx.beginPath(); for (const s of set.values()) path(s); ctx.fillStyle = css(LAND); ctx.fill();
    this.pts = [];
    for (const [code, group] of Map.groupBy(shown(), (l) => l.country)) {
      const near = group.filter((l) => km(look[1], look[0], l.lat, l.lon) / 6371 < 1.53);
      if (!near.length || !set.has(code)) continue;
      ctx.save(); ctx.beginPath(); path(set.get(code)); ctx.clip(); ctx.globalCompositeOperation = "lighten";
      for (const l of near) {
        const flat = geoOrthographic().rotate([-this.cam.lon, -this.cam.lat]).scale(R).translate([mx, my])([l.lon, l.lat])!;
        const c = km(look[1], look[0], l.lat, l.lon) / 6371, a = reachKm(l) / 6371;
        ctx.save(); ctx.translate(mx + (flat[0] - mx) * Math.cos(a), my + (flat[1] - my) * Math.cos(a));
        ctx.rotate(Math.atan2(flat[1] - my, flat[0] - mx)); ctx.scale(Math.max(0.03, Math.cos(c)), 1);
        glow(ctx, l, R * Math.sin(a)); ctx.restore();
        this.pts.push({ l, x: flat[0], y: flat[1] });
      }
      ctx.restore();
    }
    ctx.beginPath(); for (const s of set.values()) path(s); ctx.strokeStyle = "#6673a877"; ctx.lineWidth = 0.6; ctx.stroke();
    for (const q of this.pts) dot(ctx, q.x, q.y, q.l);
    if (R > w) names(ctx, this.pts);
  }
}

const UNIT = 1000, merc = geoMercator().scale(UNIT / (2 * Math.PI)).translate([UNIT / 2, UNIT / 2]);
let flatPaths: Map<string, Path2D> | null = null;
/** Mercator that wraps round for ever. `z` is pixels per radian at the equator. */
export class Flat extends Mover {
  constructor(canvas: HTMLCanvasElement) { super(canvas, () => (canvas.clientHeight - this.covered * 0.8) / 3.55, 9000); flatPaths ??= new Map([...shapes].map(([id, s]) => [id, new Path2D(geoPath(merc)(s) ?? "")])); this.cam = { lon: 135, lat: 20, z: 1 }; }
  private origin() {
    const k = (this.cam.z * 2 * Math.PI) / UNIT, [ux, uy] = merc([0, this.cam.lat])!, H = this.canvas.clientHeight;
    return { k, x: this.canvas.clientWidth / 2 - (ux + (this.cam.lon / 360) * UNIT) * k, y: (H - this.covered) / 2 - uy * k };
  }
  /** Keep the middle within the inhabited world, so the map never runs out at top or bottom when it fits. */
  private hold() {
    const H = this.canvas.clientHeight, half = ((H - this.covered) / 2) / this.cam.z, Y = (d: number) => Math.asinh(Math.tan(d * RAD));
    const top = Y(80) - half, low = Y(-62) + half, y = low > top ? (top + low) / 2 : clamp(Y(this.cam.lat), low, top);
    this.cam.lat = Math.atan(Math.sinh(y)) / RAD;
  }
  protected pan(dx: number, dy: number) {
    this.cam.lon = ((((this.cam.lon - dx / this.cam.z / RAD) + 180) % 360) + 360) % 360 - 180;
    const y = Math.asinh(Math.tan(this.cam.lat * RAD)) + dy / this.cam.z; this.cam.lat = Math.atan(Math.sinh(y)) / RAD; this.hold();
  }
  protected invert(x: number, y: number) {
    const o = this.origin(), [lon, lat] = merc.invert!([0, (y - o.y) / o.k])!; void lon;
    return [(((((x - o.x) / o.k / UNIT) * 360 - 180 + 180) % 360) + 360) % 360 - 180, lat] as [number, number];
  }
  protected paint() {
    const { ctx, w, H, dpr } = size(this.canvas); if (!w) return;
    if (!this.grab) this.hold();
    const o = this.origin(), wide = UNIT * o.k;
    ctx.fillStyle = "#141a33"; ctx.fillRect(0, 0, w, H);
    this.pts = [];
    const groups = Map.groupBy(shown(), (l) => l.country);
    for (let x = o.x - Math.ceil(o.x / wide) * wide; x < w; x += wide) {
      ctx.setTransform(dpr * o.k, 0, 0, dpr * o.k, dpr * x, dpr * o.y);
      ctx.fillStyle = css(LAND); for (const p of flatPaths!.values()) ctx.fill(p);
      for (const [code, group] of groups) {
        const outline = flatPaths!.get(code); if (!outline) continue;
        ctx.save(); ctx.clip(outline); ctx.globalCompositeOperation = "lighten";
        for (const l of group) {
          const [ux, uy] = merc([l.lon, l.lat])!; ctx.save(); ctx.translate(ux, uy);
          glow(ctx, l, (reachKm(l) / 6371 / Math.cos(l.lat * RAD)) * (UNIT / (2 * Math.PI))); ctx.restore();
          this.pts.push({ l, x: x + ux * o.k, y: o.y + uy * o.k });
        }
        ctx.restore();
      }
      ctx.strokeStyle = "#6673a877"; ctx.lineWidth = 0.6 / o.k; for (const p of flatPaths!.values()) ctx.stroke(p);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.pts = this.pts.filter((q) => q.x > -40 && q.x < w + 40);
    for (const q of this.pts) dot(ctx, q.x, q.y, q.l);
    if (this.cam.z > this.min() * 1.7) names(ctx, this.pts);
    this.over?.(ctx, w, (H - this.covered) / 2);
  }
  over: ((ctx: Ctx, w: number, my: number) => void) | null = null;
  /** Pixels a stay's light reaches when it sits in the middle. */
  px(stay: number) { return ((STAYS[stay].reach * S.spread) / 6371 / Math.cos(this.cam.lat * RAD)) * this.cam.z; }
}
