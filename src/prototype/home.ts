// PROTOTYPE, throwaway: the app's screens around the globe (#8). Trips are made up and live in memory only.
import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoDistance, geoPath } from "d3-geo";
import { LiveGlobe, outline } from "./globe";
import { Island } from "./island";
import { S, STAYS, beenCount, changed, cities, countryName, exists, find, clearBack, goBack, h, icon, lightFor, onChange, percent, plural, pushBack, remove, rows, save, shapes, stayLabel, toast, total, type City, type Light, type Row } from "./kit";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const app = $("#app"), globeCanvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" }), landCanvas = h("canvas", { className: "isle", role: "img", hidden: true });
const names = h("div", { className: "names", "aria-hidden": "true" }), title = h("div", { className: "title", hidden: true }), shout = h("div", { className: "shout", role: "status" }), panel = h("section", { className: "sheet", hidden: true }), body = h("div", { className: "body" });
panel.append(body); const plus = icon("plus", "Add a place", () => door(), "plus"); app.append(globeCanvas, landCanvas, names, title, shout, panel, plus);
// The keyboard shrinks the page; the globe keeps its size behind it.
const fit = () => { const w = app.clientWidth, was = +globeCanvas.dataset.w!, H = Math.max(w === was ? globeCanvas.clientHeight : 0, app.clientHeight); globeCanvas.dataset.w = String(w); globeCanvas.style.height = `${H}px`; }; fit(); addEventListener("resize", fit);

export const globe = new LiveGlobe(globeCanvas), island = new Island(landCanvas);
onChange(() => globe.relight());

// One sheet, whose contents change as you go deeper. Back undoes one step.
let step = 0;
function sheet(kind: string, ...kids: Parameters<typeof h>[2][]) {
  toast(""); const id = ++step, was = panel.hidden ? 0 : panel.offsetHeight; panel.hidden = false; plus.classList.add("away"); panel.dataset.kind = kind; body.replaceChildren(...(kids.filter(Boolean) as Node[])); body.scrollTop = 0;
  const now = panel.offsetHeight; panel.animate([{ transform: `translateY(${now - was}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" }); return () => id === step;
}
function shut() { step++; plus.classList.remove("away"); if (panel.hidden) return; const id = step; panel.animate([{ transform: "none" }, { transform: "translateY(105%)" }], { duration: 260, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards" }).finished.then((a) => { if (id === step) panel.hidden = true; a.cancel(); }); }
const back = (label = "Back") => icon("back", label, goBack, "back");
const head = (name: string, sub: string | null = null) => h("header", {}, back(), h("div", {}, h("h1", {}, name), sub && h("p", { className: "soft" }, sub)));
const disc = (stay: number, faint?: boolean) => h("span", { className: `disc${faint ? " cool" : ""}${stay === 0 ? " pass" : ""}`, style: `--d:${8 + stay * 5}px` }, h("i"));
const row = (left: Node | null, name: string, note: string, go: () => void, cls = "") => h("button", { className: `row ${cls}`, onclick: go }, left, h("span", { className: "grow" }, name), h("span", { className: "soft num" }, note));
/** A country's outline, small. */
function shape(code: string, size = 34, cls = "") {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path"), f = outline(code) ?? shapes.get(code); s.setAttribute("viewBox", `0 0 ${size} ${size}`); s.setAttribute("class", `shape ${cls}`); s.setAttribute("aria-hidden", "true"); if (!f) return s;
  const parts: any[] = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates, area = parts.map((c) => geoArea({ type: "Polygon", coordinates: c } as any)), max = Math.max(...area), main: any = { type: "MultiPolygon", coordinates: parts.filter((_, i) => area[i] > max * 0.06) }, [lon, lat] = geoCentroid(main);
  p.setAttribute("d", geoPath(geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[2, 2], [size - 2, size - 2]], main))(main) ?? ""); s.append(p); return s;
}

/** Where Back goes from here. */
const up = (f: () => void) => { clearBack(); pushBack(f); };
// Home: only the globe.
function home() { clearBack(); shut(); globe.slide(0); }

/** The one way in: a place to add, or a look at what is there. */
function door(only?: string, from: () => void = home) {
  const hits = h("div", { className: "hits" }), rs = rows(), been = beenCount(rs), menu = h("nav", {}, rs.length ? row(null, "Countries", been ? `${been}, ${percent(total(rs))} of the world lit` : `${rs.length}`, countries) : null, row(null, "Settings", "", settings));
  const look = (t: string): City[] => {
    if (only) { const q = t.trim(); return q ? find(q, 400).filter((c) => c.country === only).slice(0, 7) : []; }
    const towns = find(t, 7), q = t.trim().toLowerCase(), land = q.length > 2 ? [...countryName].find(([, n]) => n.toLowerCase().startsWith(q))?.[0] : null;
    return land && towns.length < 5 ? [...towns, ...cities.filter((c) => c.country === land && !towns.includes(c)).slice(0, 7 - towns.length)] : towns;
  };
  const field = h("input", { className: "field", type: "search", placeholder: only ? `A town in ${countryName.get(only)}` : "Where have you been?", autocomplete: "off", "aria-label": "Search for a town", oninput: () => {
    const t = field.value, found = look(t); menu.hidden = !!t.trim();
    hits.replaceChildren(...found.map((c) => { const l = S.lights.find((x) => x.name === c.name && x.country === c.country); return row(l ? disc(l.stay, l.faint) : null, c.name, l ? stayLabel(l) : countryName.get(c.country)!, () => { field.blur(); pick(lightFor(c), () => door(only, from)); }); }), ...(t.trim().length > 1 && !found.length ? [h("p", { className: "soft none" }, "No town by that name. Try the nearest bigger one.")] : []));
  } });
  field.onkeydown = (e) => { if (e.key === "Enter") (hits.querySelector("button") as HTMLElement | null)?.click(); };
  sheet("door", h("div", { className: "find" }, back("Close"), field), hits, only ? null : menu); if (only) field.focus();
  if (!only) globe.slide(0.1); up(from);
}

/** Choosing a stay: the light on the globe is the picture of the choice. */
function pick(l: Light, from: () => void) {
  const before = exists(l) ? { ...S.lights.find((x) => x.id === l.id)! } : null, sub = h("p", { className: "say" }, h("b", {}, ""), h("span", { className: "soft num" })), go = h("button", { className: "go" }, before ? "Save" : "Light it up");
  if (l.stay < 0) l.stay = 2;
  const keys = STAYS.map((s, i) => h("button", { role: "radio", "aria-label": s.name, onclick: () => set(i) }, disc(i))), group = h("div", { className: "stays", role: "radiogroup", "aria-label": "How long, all up?" }, ...keys);
  const paint = () => { keys.forEach((k, i) => { k.setAttribute("aria-checked", String(i === l.stay)); k.tabIndex = i === l.stay ? 0 : -1; k.firstElementChild!.classList.toggle("cool", !!l.faint); }); sub.firstElementChild!.textContent = STAYS[l.stay].name; sub.lastElementChild!.textContent = l.faint ? "Glows blue, never counts" : l.stay === 0 ? "Glows, but isn't been" : `Lights up ${Math.round(STAYS[l.stay].reach * S.spread)} km around`; };
  const set = (i: number) => { const was = STAYS[Math.max(0, l.stay)].reach; l.stay = i; S.draft = l; paint(); globe.preview(l, was); };
  group.onkeydown = (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); set(Math.max(0, Math.min(STAYS.length - 1, l.stay + d))); keys[l.stay].focus(); } };
  const faint = h("input", { type: "checkbox", checked: !!l.faint, onchange: () => { if (faint.checked) l.faint = true; else delete l.faint; S.draft = l; paint(); globe.preview(l, STAYS[l.stay].reach); } });
  const when = h("input", { className: "field small", value: l.when ?? "", placeholder: "When, if you like: 1998, 2019", autocomplete: "off", "aria-label": "When", oninput: () => { l.when = when.value; } });
  leaveLand(); sheet("pick", head(l.name, countryName.get(l.country)), h("p", { className: "ask" }, "How long, all up?"), group, sub, h("label", { className: "switch" }, h("span", {}, "I don't really remember it"), faint), when, h("div", { className: "acts" }, before ? h("button", { className: "quiet", onclick: () => { remove(l); globe.settle(); clear(); toast(`${l.name} is dark again.`); } }, "Remove") : null, go));
  S.draft = l; paint(); globe.slide(0.17); globe.fly({ lon: l.lon, lat: l.lat, zoom: 3 }, 1000); globe.preview(l, 0);
  up(() => { S.draft = null; globe.settle(); from(); });
  const clear = () => { home(); globe.fly({ zoom: 1.5 }, 1300); };
  go.onclick = () => {
    const first = !l.faint && l.stay > 0 && !S.lights.some((x) => x.id !== l.id && x.country === l.country && !x.faint && x.stay > 0) && !(before && !before.faint && before.stay > 0), note = save(l);
    if (note.includes("Nothing changed")) { globe.settle(); toast(note); clear(); return; }
    clear(); if (note) toast(note); globe.bloom(l, first); if (first) cheer(l.country);
  };
}
/** A new country says its name once and gets out of the way. */
function cheer(code: string) {
  const r = rows().find((x) => x.code === code)!; shout.replaceChildren(caps(r.name), h("p", {}, `${r.note}. ${plural(beenCount(rows()), "country", "countries")} so far`)); shout.getAnimations().forEach((a) => a.cancel());
  shout.animate([{ opacity: 0, letterSpacing: "0em" }, { opacity: 0, offset: 0.12 }, { opacity: 1, offset: 0.32 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 3800, easing: "ease-out" });
}
const caps = (name: string) => { const long = Math.max(...name.split(" ").map((w) => w.length)); return h("h1", { className: "caps", style: `font-size:${Math.min(38, Math.max(20, 330 / (long * 0.98)))}px` }, name); };

// Countries
function countries() {
  const rs = rows(), part = (name: string, list: Row[]) => list.length ? [h("h2", {}, name), ...list.map((r) => row(shape(r.code, 34, r.been ? "been" : r.note === "Not remembered" ? "cool" : ""), r.name, r.been ? percent(r.share) : "", () => land(r.code, countries)))] : [], been = beenCount(rs);
  sheet("list", h("header", {}, back(), h("div", {}, h("h1", {}, plural(been, "country", "countries")), h("p", { className: "soft num" }, `${percent(total(rs))} of the world's land lit`))), ...part("Been", rs.filter((r) => r.been)), ...part("Passed through", rs.filter((r) => r.note === "Passed through")), ...part("Not remembered", rs.filter((r) => r.note === "Not remembered")));
  globe.slide(0.3); up(() => door());
}

let open = ""; let after = home;
/** Lift one country off the globe. The globe sinks away and leaves it floating in the sky. */
async function land(code: string, from: () => void = home) {
  after = from; open = code; const f = outline(code) ?? shapes.get(code); if (!f) return; const parts: any[] = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates, big = parts.map((c) => ({ type: "Polygon", coordinates: c }) as any).sort((a, b) => geoArea(b) - geoArea(a))[0], [lon, lat] = geoCentroid(big), wide = Math.max(...big.coordinates[0].map((c: any) => geoDistance(c, [lon, lat])));
  about(code); up(() => { leaveLand(); after(); globe.fly({ zoom: 1.3 }, 900); });
  await globe.fly({ lon, lat, zoom: Math.max(1, Math.min(6, 1.0 / Math.sin(Math.min(1.5, wide)))) }, 750); if (open !== code) return;
  landCanvas.style.opacity = "0"; landCanvas.hidden = false; island.show(code); island.busy = true; globe.slide(-1.9, 1100);
  await rise(1000); if (open !== code) return; label();
}
const rise = (ms: number) => tween(ms, (t) => { const e = 1 - (1 - t) ** 3; landCanvas.style.transform = `scale(${0.82 + 0.18 * e})`; landCanvas.style.opacity = String(Math.min(1, t * 3)); island.bob = 0.07 * Math.sin(t * Math.PI * 1.5) * (1 - t); island.yaw = -0.22 * (1 - e); island.busy = t < 1; island.redraw(); });
function tween(ms: number, f: (t: number) => void) { if (globe.ball.calm) ms = 1; const id = open, t0 = performance.now(); return new Promise<void>((done) => { const go = (n: number) => { if (id !== open) return done(); const t = Math.max(0, Math.min(1, (n - t0) / ms)); f(t); t < 1 ? requestAnimationFrame(go) : done(); }; requestAnimationFrame(go); }); }
function leaveLand() { if (!open) return; open = ""; names.replaceChildren(); title.hidden = true; const a = landCanvas.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.86)" }], { duration: 320, easing: "ease-in", fill: "forwards" }); a.finished.then(() => { if (!open) landCanvas.hidden = true; a.cancel(); }); globe.slide(0, 700); }
/** The name above, the stays below. */
function about(code: string) {
  const r = rows().find((x) => x.code === code), name = countryName.get(code)!; title.hidden = false; title.replaceChildren(caps(name), h("p", {}, r ? r.note : "Not been yet"));
  sheet("land", ...(r?.lights.map((l) => row(disc(l.stay, l.faint), l.name, [stayLabel(l), l.when].filter(Boolean).join(", "), () => { const c = open, b = after; pick({ ...l }, () => land(c, b)); })) ?? []), h("button", { className: "row add", onclick: () => { const c = open, b = after; leaveLand(); door(c, () => land(c, b)); } }, h("span", { className: "grow" }, "Add a place here")));
}
function label() {
  const w = landCanvas.clientWidth, taken: number[][] = []; names.replaceChildren();
  for (const l of S.lights.filter((x) => x.country === open).sort((a, b) => b.stay - a.stay).slice(0, 5)) { const [x, y] = island.place(l), n = h("span", {}, l.name), top = landCanvas.offsetTop; names.append(n); const W = n.offsetWidth, left = x + W + 14 > w ? x - W - 10 : x + 10, box = [left, y - 10, left + W, y + 10]; if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) { n.remove(); continue; } taken.push(box); n.style.transform = `translate(${left}px,${top + y - 10}px)`; }
  names.animate([{ opacity: 0 }, { opacity: 1 }], 300);
}
// Swipe sideways to the next country; a short drag just turns the island.
{ let from: { x: number; id: number } | null = null, dx = 0;
  landCanvas.onpointerdown = (e) => { landCanvas.setPointerCapture(e.pointerId); from = { x: e.clientX, id: e.pointerId }; dx = 0; names.replaceChildren(); island.busy = true; };
  landCanvas.onpointermove = (e) => { if (!from) return; dx = e.clientX - from.x; island.yaw = Math.max(-0.7, Math.min(0.7, dx / 260)); landCanvas.style.transform = `translateX(${dx * 0.45}px)`; island.redraw(); };
  const end = async () => { if (!from) return; from = null; const list = rows().map((r) => r.code), i = list.indexOf(open), next = list[(i + (dx < 0 ? 1 : -1) + list.length) % list.length], w = landCanvas.clientWidth, y0 = island.yaw, x0 = dx * 0.45;
    if (Math.abs(dx) < 70 || !next || next === open) { await tween(500, (t) => { const k = Math.exp(-5 * t) * Math.cos(t * 7) * (1 - t); island.yaw = y0 * k; landCanvas.style.transform = `translateX(${x0 * k}px)`; island.busy = t < 1; island.redraw(); }); label(); return; }
    const d = Math.sign(dx); await tween(190, (t) => { landCanvas.style.transform = `translateX(${x0 + (d * w * 1.1 - x0) * t * t}px)`; }); open = next; island.show(next); about(next);
    await tween(560, (t) => { const e = 1 - (1 - t) ** 4; landCanvas.style.transform = `translateX(${-d * w * 1.1 * (1 - e)}px)`; island.yaw = -d * 0.6 * (1 - e); island.busy = t < 1; island.redraw(); }); label(); };
  landCanvas.onpointerup = landCanvas.onpointercancel = () => void end(); }

// Settings and backup
function settings() {
  const out = h("output", { className: "num soft" }, `${S.spread}×`), phone = location.hostname === "have-been.invalid", later = () => toast("Files don't work in the phone prototype yet. They do in a browser.");
  const read = (f: (lights: Light[], spread: number) => void) => { if (phone) return later(); const i = h("input", { type: "file", accept: ".json,application/json" }); i.onchange = async () => { try { const raw = JSON.parse(await i.files![0].text()); if (raw?.version !== 1 || !Array.isArray(raw.lights) || !raw.lights.every((l: any) => typeof l?.id === "string" && typeof l.name === "string" && countryName.has(l.country) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180 && STAYS[l.stay])) throw 0; f(raw.lights, raw.spread >= 0.5 && raw.spread <= 4 ? raw.spread : 1.5); } catch { toast("That file isn't a Have Been map. Nothing changed."); } }; i.click(); };
  const show = (text: string) => { home(); globe.sweep(); toast(text); };
  sheet("settings", head("Settings"),
    h("section", {}, h("div", { className: "row still" }, h("span", { className: "grow" }, "How far light spreads"), out), h("input", { type: "range", min: "0.5", max: "4", step: "0.5", value: String(S.spread), "aria-label": "How far light spreads", oninput: (e: any) => { S.spread = +e.target.value; out.textContent = `${S.spread}×`; changed(); } })),
    h("section", {}, h("h2", {}, "Backup"), h("p", { className: "soft" }, "Your map is only on this phone. Save a copy somewhere else now and then."),
      h("div", { className: "acts" }, h("button", { className: "line", onclick: () => { if (phone) return later(); const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ version: 1, spread: S.spread, lights: S.lights }, null, 2)], { type: "application/json" })), download: "have-been-backup.json" }); a.click(); toast(`Saved ${plural(S.lights.length, "place", "places")}.`); } }, "Save a copy"),
        h("button", { className: "line", onclick: () => read((lights, spread) => { const n = S.lights.length; if (n && !confirm(`Replace the ${plural(n, "place", "places")} on your map with the ${lights.length} in this copy?`)) return; S.lights = lights; S.spread = spread; show(`Restored ${plural(lights.length, "place", "places")}.`); }) }, "Restore"))),
    h("section", {}, h("h2", {}, "Add trips from a file"), h("p", { className: "soft" }, "Bring in a list prepared for you. Longer stays win where both have one."),
      h("div", { className: "acts" }, h("button", { className: "line", onclick: () => read((lights) => { const old = new Map(S.lights.map((l) => [l.id, l])), n = lights.filter((l) => !save({ ...l, id: old.has(l.id) ? `${l.id}+` : l.id }).includes("Nothing changed")).length; show(`${plural(n, "place", "places")} added.`); }) }, "Choose a file"), h("button", { className: "line", onclick: () => show("This is what an import looks like.") }, "Show me"))),
    h("section", { className: "credits soft" }, h("p", {}, "Have Been never sends anything anywhere."), h("p", {}, "Towns: GeoNames, CC BY 4.0. Countries: mledoze/countries, ODbL. Borders: Natural Earth. Type: Figtree and Josefin Sans, OFL.")));
  globe.slide(0.3); up(() => door());
}

globe.onTap = (lon, lat) => { if (!panel.hidden) { if (panel.dataset.kind === "door") goBack(); return; } const c = globe.country(lon, lat); if (c && countryName.has(c)) void land(c); };
