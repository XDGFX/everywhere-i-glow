import { geoEqualEarth, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomTransform } from "d3-zoom";
import { feature } from "topojson-client";
import { add, nearest, sameArea, settle } from "./areas";
import { STAYS, areaOf, falloff, litShare, type Light } from "./light";
import { exportBackup, openTrips, saveTrips } from "./trips";

declare const __PLACES__: { code: string; name: string; country: boolean }[];
declare const __TOPO__: any;
/** Towns as in data/towns.tsv, gzipped, in base64. */
declare const __TOWNS__: string;
declare const __EXAMPLE__: Light[] | null;

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const countryName = new Map(__PLACES__.map((p) => [p.code, p.name]));
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
type Town = { name: string; key: string; country: string; region: string; lat: number; lon: number; area: boolean };
const unpacked = new Blob([Uint8Array.from(atob(__TOWNS__), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"));
const towns: Town[] = (await new Response(unpacked).text()).split("\n").map((l) => {
  const [name, country, region, lat, lon, area] = l.split("\t");
  return { name, key: fold(name), country, region, lat: +lat, lon: +lon, area: area === "1" };
});
const areas = towns.filter((t) => t.area);
const listed = new Set(__PLACES__.filter((p) => p.country).map((p) => p.code));
const el = (tag: string, cls = "", text = "") => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = text;
  return n;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The map an import replaced, offered back beside every message until the next change. */
let replaced: Light[] | undefined;
function say(t: string) {
  $("#status").replaceChildren(t);
  if (replaced) {
    const undo = el("button", "btn", "Undo import"), before = replaced;
    undo.onclick = () => { lights = before; changed(); };
    $("#status").append(" ", undo);
  }
  if (t) $("#status").scrollIntoView({ block: "nearest" });
}

// Storage
function parse(text: string): Light[] {
  const raw = JSON.parse(text);
  const ok = raw?.version === 1 && Array.isArray(raw.lights) && raw.lights.every((l: any) =>
    typeof l?.id === "string" && typeof l.name === "string" && countryName.has(l.country) &&
    Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180 && STAYS[l.stay]);
  if (!ok) throw new Error("That file isn't a backup of this map.");
  return raw.lights;
}
const backup = () => JSON.stringify({ version: 1, lights }, null, 2);
/** What to say when lights just settled into their areas had to share one. */
function sharedAreas(before: number) {
  const shared = before - lights.length;
  return shared ? `${plural(shared, "place", "places")} shared an area with another, which now stands for both.` : "";
}
let lights: Light[] = settle(__EXAMPLE__ ?? [], areas);
let canSave = !__EXAMPLE__;
const UNREACHABLE = "Your saved map can't be reached, so changes won't be saved. Close Have Been and open it again.";
if (!__EXAMPLE__) try {
  const { trips, trouble } = openTrips(parse);
  lights = settle(trips ?? [], areas);
  if (trips) say(sharedAreas(trips.length));
  if (trouble === "recovered") say("Your map couldn't be opened, so this is how it was before your last change.");
  if (trouble === "lost") say("Your saved map couldn't be read, so this one starts empty. The old one has been kept. If you have a backup, import it.");
} catch (e) {
  // Saving now could replace a map that is still there.
  canSave = false;
  console.error("Could not open the saved map", e);
  say(UNREACHABLE);
}
/** Redraws and saves. False means the change wasn't stored, and the page says so. */
function changed(): boolean {
  let trouble = canSave || __EXAMPLE__ ? "" : UNREACHABLE;
  if (canSave) try { saveTrips(backup()); }
  catch (e) { console.error("Could not save the map", e); trouble = "Your last change couldn't be saved. Export a backup before you close Have Been."; }
  replaced = undefined;
  say(trouble);
  draw(); words();
  return !trouble;
}

// Map
const W = 960, H = 468;
const projection = geoEqualEarth().rotate([-11, 0]).fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" } as any);
const perKm = projection.scale() / 6371;
const shapes = new Map<string, any>();
for (const f of (feature(__TOPO__, __TOPO__.objects.countries) as any).features) {
  const had = shapes.get(f.id);
  if (!had) { shapes.set(f.id, f); continue; }
  const polys = (g: any) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
  shapes.set(f.id, { ...had, geometry: { type: "MultiPolygon", coordinates: [...polys(had.geometry), ...polys(f.geometry)] } });
}
const outlines = new Map([...shapes].map(([id, s]) => [id, new Path2D(geoPath(projection)(s) ?? "")]));
const world = [...shapes.values()].reduce((n, s) => n + areaOf(s), 0);

const LAND = [43, 52, 84], WARM = [255, 184, 77], HOT = [255, 244, 214], COOL = [112, 138, 205];
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c: number[]) => `rgb(${c.map(Math.round).join()})`;
const tone = (v: number, faint?: boolean) =>
  css(faint ? mix(LAND, COOL, v * 0.75) : v < 0.7 ? mix(LAND, WARM, v / 0.7) : mix(WARM, HOT, (v - 0.7) / 0.3));

const canvas = $<HTMLCanvasElement>("#map");
const ctx = canvas.getContext("2d")!;
let view: ZoomTransform = zoomIdentity;
let fit = { s: 1, x: 0, y: 0 };
const toScreen = (l: { lon: number; lat: number }) => {
  const [x, y] = projection([l.lon, l.lat])!;
  return view.apply([x * fit.s + fit.x, y * fit.s + fit.y]);
};
function draw() {
  const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) {
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
  }
  const s = Math.min(r.width / W, r.height / H);
  fit = { s, x: (r.width - W * s) / 2, y: (r.height - H * s) / 2 };
  const k = view.k * s;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#141a33";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (view.x + view.k * fit.x), dpr * (view.y + view.k * fit.y));
  ctx.fillStyle = css(LAND);
  for (const p of outlines.values()) ctx.fill(p);
  for (const [code, group] of Map.groupBy(lights, (l) => l.country)) {
    const outline = outlines.get(code);
    if (!outline) continue;
    ctx.save();
    ctx.clip(outline);
    ctx.globalCompositeOperation = "lighten";
    for (const l of group) {
      const [x, y] = projection([l.lon, l.lat])!, stay = STAYS[l.stay], reach = stay.reach * perKm;
      const g = ctx.createRadialGradient(x, y, 0, x, y, reach);
      for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, tone(stay.glow * falloff(i / 12), l.faint));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, reach, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  ctx.strokeStyle = "#5a669a88";
  ctx.lineWidth = 0.6 / k;
  for (const p of outlines.values()) ctx.stroke(p);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const l of lights) {
    const [x, y] = toScreen(l);
    ctx.beginPath(); ctx.arc(x, y, 1.4 + l.stay * 0.2, 0, 7);
    ctx.fillStyle = l.faint ? "#8fa8f0" : "#fffaf0"; ctx.fill();
    ctx.lineWidth = 0.7; ctx.strokeStyle = "#141a33"; ctx.stroke();
  }
}
const target = select<HTMLCanvasElement, unknown>(canvas);
const zoomer = zoom<HTMLCanvasElement, unknown>().scaleExtent([1, 40]).on("zoom", (e) => { view = e.transform; requestAnimationFrame(draw); });
new ResizeObserver(() => {
  const r = canvas.getBoundingClientRect();
  zoomer.extent([[0, 0], [r.width, r.height]]).translateExtent([[0, 0], [r.width, r.height]]);
  draw();
}).observe(canvas);
target.call(zoomer);
$("#zoomin").onclick = () => target.call(zoomer.scaleBy, 2);
$("#zoomout").onclick = () => target.call(zoomer.scaleBy, 0.5);
$("#zoomreset").onclick = () => target.call(zoomer.transform, zoomIdentity);

canvas.onclick = (e) => {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const near = lights.map((l) => ({ l, d: Math.hypot(toScreen(l)[0] - x, toScreen(l)[1] - y) })).sort((a, b) => a.d - b.d)[0];
  if (near && near.d < 14) return edit(near.l, true);
  const [vx, vy] = view.invert([x, y]);
  const mx = (vx - fit.x) / fit.s, my = (vy - fit.y) / fit.s;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const country = [...outlines].find(([, p]) => ctx.isPointInPath(p, mx, my))?.[0];
  if (!country || !countryName.has(country)) return;
  const [lon, lat] = projection.invert!([mx, my])!;
  const town = nearest({ country, lat, lon }, towns);
  if (town) choose(town);
};

// Words
const percent = (v: number) => (v <= 0 ? "0%" : v < 0.001 ? "under 0.1%" : `${(v * 100).toFixed(v < 0.0995 ? 1 : 0)}%`);
function words() {
  const rows = [...Map.groupBy(lights, (l) => l.country)].map(([code, group]) => {
    const shape = shapes.get(code);
    return { code, group, share: shape ? litShare(shape, group) : 0, area: shape ? areaOf(shape) : 0, hasShape: !!shape };
  }).sort((a, b) => b.share - a.share);
  const total = rows.reduce((n, r) => n + r.share * r.area, 0) / world;
  const been = new Set(lights.filter((l) => !l.faint && l.stay > 0 && listed.has(l.country)).map((l) => l.country)).size;
  $("#total").textContent = lights.length ? `${been} of ${listed.size} countries, ${percent(total)} of the world's land lit.` : "Light up where you've been.";
  $("#partly").textContent = lights.length ? `${plural(lights.length, "place", "places")} in ${plural(rows.length, "country or territory", "countries and territories")}.`
    : "Search for a town, or tap the map. The longer you were there, the further the light reaches.";
  $("#list").replaceChildren(...rows.map((r) => {
    const box = el("section", "country"), head = el("div", "head"), bar = el("div", "bar");
    const lit = el("i"); lit.style.width = `${r.share * 100}%`; bar.append(lit);
    head.append(el("h3", "", countryName.get(r.code)), el("span", "tally", r.group.every((l) => l.faint) ? "Don't remember" : r.hasShape ? `${percent(r.share)} lit` : ""));
    const chips = el("div", "chips");
    for (const l of [...r.group].sort((a, b) => b.stay - a.stay)) {
      const b = el("button", "chip" + (l.faint ? " faint" : "")) as HTMLButtonElement;
      b.append(el("span", "", l.name), el("small", "", STAYS[l.stay].name));
      b.onclick = () => edit(l, true);
      chips.append(b);
    }
    box.append(head, bar, chips);
    return box;
  }));
}

// Search
const search = $<HTMLInputElement>("#search");
search.oninput = () => {
  const q = fold(search.value.trim());
  const [town, where] = q.split(",").map((s) => s.trim());
  const pool = q.length < 2 ? [] : towns.filter((c) => c.key.startsWith(town) && (!where || [c.region, countryName.get(c.country)!].some((w) => fold(w).startsWith(where))));
  // A town typed in full always shows, however many better-known ones start the same way.
  const exact = pool.filter((c) => c.key === town), shown = [...exact, ...pool.filter((c) => c.key !== town).slice(0, Math.max(0, 8 - exact.length))];
  $("#results").replaceChildren(...shown.map((c) => {
    const b = el("button", "result") as HTMLButtonElement;
    b.append(el("span", "", c.name), el("small", "", [c.region, countryName.get(c.country)].filter(Boolean).join(", ")));
    b.onclick = () => {
      search.value = ""; $("#results").replaceChildren();
      choose(c);
    };
    return b;
  }), ...(q.length >= 2 && !pool.length ? [el("p", "none", "No town by that name. Zoom in and tap the map instead.")] : []));
};

// Editor
/** Opens the editor for a town: on its own light if it has one, otherwise on a new one for its area. */
function choose(town: Town) {
  const { lat, lon, country } = nearest(town, areas)!;
  const had = lights.find((l) => l.name === town.name && sameArea(l, { lat, lon, country }));
  edit(had ?? { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: town.name, country, lat, lon, stay: -1 }, !!had);
}
const sheet = $<HTMLDialogElement>("#sheet");
let now: Light;
function edit(l: Light, exists: boolean) {
  now = { ...l };
  $("#place").textContent = l.name;
  $("#where").textContent = countryName.get(l.country)!;
  $("#stays").replaceChildren(...STAYS.map((s, i) => {
    const label = el("label", "stay"), input = document.createElement("input"), orb = el("span", "orb");
    Object.assign(input, { type: "radio", name: "stay", checked: l.stay === i });
    input.onchange = () => { now.stay = i; $<HTMLButtonElement>("#save").disabled = false; };
    const size = 8 + i * 5;
    orb.style.cssText = `width:${size}px;height:${size}px;background:${tone(s.glow)};box-shadow:0 0 ${i * 3}px ${tone(s.glow)}`;
    const cell = el("span", "cell"); cell.append(orb);
    label.append(input, cell, el("span", "", s.name), el("small", "", `reaches ${s.reach.toLocaleString("en-AU")} km`));
    return label;
  }));
  $<HTMLInputElement>("#faint").checked = !!l.faint;
  $<HTMLInputElement>("#when").value = l.when ?? "";
  $("#save").textContent = exists ? "Save changes" : "Light it up";
  $<HTMLButtonElement>("#save").disabled = l.stay < 0;
  $<HTMLButtonElement>("#remove").hidden = !exists;
  sheet.showModal();
}
/** What to say when a light is added to an area that `other` already lit, leaving it lit by `now`. */
const shared = (l: Light, other: Light, now: Light) =>
  now.id === l.id ? `${l.name} now lights this area instead of ${other.name}.`
    : `${other.name} already lights up ${l.name}${other.stay > l.stay ? ", from a longer stay" : ""}. ${other.faint && !now.faint ? "It now counts as remembered." : "Nothing changed."}`;
$("#save").onclick = () => {
  const { faint: _f, when: _w, ...rest } = now, when = $<HTMLInputElement>("#when").value.trim();
  const next: Light = { ...rest, ...($<HTMLInputElement>("#faint").checked && { faint: true }), ...(when && { when }) };
  sheet.close();
  if (lights.some((l) => l.id === next.id)) { lights = lights.map((l) => (l.id === next.id ? next : l)); changed(); return; }
  const { lights: all, now: lit, other } = add(lights, next);
  lights = all;
  if (changed() && other) say(shared(next, other, lit));
};
$("#remove").onclick = () => { lights = lights.filter((l) => l.id !== now.id); sheet.close(); changed(); };
$("#cancel").onclick = () => sheet.close();
sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };

// Backup
$("#export").onclick = () => exportBackup(`have-been-${new Date().toLocaleDateString("en-CA")}.json`, backup());
addEventListener("exported", (e) => say((e as CustomEvent<boolean>).detail ? "Backup saved." : "The backup couldn't be saved. Try another folder."));
$<HTMLInputElement>("#import").onchange = async (ev) => {
  const input = ev.target as HTMLInputElement, file = input.files?.[0];
  if (!file) return;
  try {
    const next = parse(await file.text());
    if (!lights.length || confirm(`Replace the ${plural(lights.length, "place", "places")} on your map with this backup?`)) {
      const before = lights;
      lights = settle(next, areas);
      if (changed()) { replaced = before; say(`Your map now has the ${plural(lights.length, "place", "places")} from this backup. ${sharedAreas(next.length)}`.trim()); }
    }
  } catch (e) { say(e instanceof SyntaxError ? "That file isn't a backup of this map." : (e as Error).message); }
  input.value = "";
};
draw(); words();
