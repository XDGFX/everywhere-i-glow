// PROTOTYPE C, "Reel": the map fills the phone and wraps for ever. Swiping cards flies it; adding is aiming.
import { Flat, STAYS, S, beenCount, countryAt, countryName, exists, find, goBack, h, icon, lightFor, middle, nearest, onChange, orb, percent, plural, pushBack, remembered, remove, rows, save, settings, stayLabel, toast, total, whenField, type Light, type Row } from "./kit";

export function mount(root: HTMLElement) {
  const canvas = h("canvas", { className: "fill", role: "img", "aria-label": "Map lit up where you've been" });
  const map = new Flat(canvas), reel = h("div", { className: "c-reel" }), panel = h("div", { className: "c-panel", hidden: true });
  const plus = icon("plus", "Add a place", () => aim(), "round c-plus");
  const top = h("div", { className: "c-top" }, h("span"), icon("tune", "Settings", () => over("Settings", settings()), "round"));
  root.append(canvas, top, reel, plus, panel);
  let rs: Row[] = [], current = 0, timer: any, quiet = false;
  const REEL = 136;

  function over(title: string, content: Node) {
    const el = h("div", { className: "c-over" }, h("div", { className: "b-top back" }, icon("back", "Back", goBack), h("h1", {}, title)), content);
    root.append(el); pushBack(() => el.remove());
  }
  const go = (i: number) => reel.children[i]?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  const index = () => over("Countries", h("div", {}, ...rs.map((r, i) => h("button", { className: "row", onclick: () => { goBack(); go(i + 1); } }, h("span", {}, r.name), h("span", { className: "soft num" }, r.note)))));
  const country = (r: Row) => over(r.name, h("div", {}, h("p", { className: "soft" }, r.note), ...r.lights.map((l) => h("button", { className: "row", onclick: () => { goBack(); edit({ ...l }); } }, orb(l.stay, l.faint), h("span", {}, l.name), h("span", { className: "soft small" }, stayLabel(l), l.when ? h("br") : null, l.when ?? "")))));

  function cards() {
    rs = rows();
    const line = (a: string, b: string) => h("span", { className: "big" }, h("span", {}, a), h("span", { className: "num" }, b));
    reel.replaceChildren(
      h("button", { className: "c-card", onclick: () => S.lights.length && index() }, S.lights.length ? line("World", `${percent(total(rs))} lit`) : line("Where have you been?", ""),
        h("span", { className: "soft" }, S.lights.length ? `Been to ${plural(beenCount(rs), "country", "countries")}. Swipe through, or tap for a list` : "Press + and put a light somewhere.")),
      ...rs.map((r) => h("button", { className: "c-card", onclick: () => country(r) }, line(r.name, r.been ? `${percent(r.share)} lit` : ""),
        h("span", { className: "soft" }, (r.been ? "" : `${r.note}: `) + r.lights.slice(0, 3).map((l) => l.name).join(", ") + (r.lights.length > 3 ? ` and ${r.lights.length - 3} more` : "")))));
    current = Math.min(current, rs.length);
    quiet = true; reel.scrollLeft = current * step(); setTimeout(() => { quiet = false; }, 80);
  }
  const step = () => { const [a, b] = reel.children as any; return b ? b.offsetLeft - a.offsetLeft : 1; };
  const visit = (i: number) => { if (i === 0) return map.fly({ z: 0, lat: 20, covered: REEL }, 900); const r = rs[i - 1]; map.fly({ ...middle(r.code), z: map.zoomFor(r.code), covered: REEL }, 900); };
  reel.onscroll = () => { if (quiet) return; clearTimeout(timer); timer = setTimeout(() => { const i = Math.round(reel.scrollLeft / step()); if (i !== current) { current = i; visit(i); } }, 60); };

  const mode = (on: boolean) => { panel.hidden = !on; reel.hidden = plus.hidden = on; if (!on) { map.grab = null; map.over = null; S.draft = null; map.redraw(); } };
  /** Slide the map under a fixed target, or search to jump. */
  function aim() {
    mode(true);
    const close = () => { clearInterval(tick); mode(false); quiet = true; reel.scrollLeft = current * step(); quiet = false; visit(current); }; pushBack(close);
    const name = h("h1"), where = h("p", { className: "soft" }), hits = h("div"), btn = h("button", { className: "go", style: "width:100%" }, "Put a light here");
    let town = nearest(map.cam.lon, map.cam.lat)!, seen = "", dirty = true;
    const input = h("input", { className: "input", type: "search", placeholder: "Or search for a town", autocomplete: "off", "aria-label": "Search for a town", oninput: () => hits.replaceChildren(...find(input.value, 4).map((c) => h("button", { className: "row", onclick: () => { input.blur(); clearInterval(tick); goBack(); edit(lightFor(c)); } }, h("span", {}, c.name), h("span", { className: "soft" }, countryName.get(c.country)!)))) });
    const read = () => { const key = `${map.cam.lon.toFixed(2)},${map.cam.lat.toFixed(2)}`; if (key === seen && !dirty) return; seen = key; dirty = false; town = nearest(map.cam.lon, map.cam.lat, countryAt(map.cam.lon, map.cam.lat)) ?? town; name.textContent = town.name; where.textContent = countryName.get(town.country)!; };
    const tick = setInterval(read, 120);
    btn.onclick = () => { read(); goBack(); edit(lightFor(town)); };
    map.over = (ctx, w, my) => { ctx.strokeStyle = "#eef0fb"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, my, 15, 0, 7); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(w / 2 + x * 11, my + y * 11); ctx.lineTo(w / 2 + x * 23, my + y * 23); } ctx.stroke(); };
    panel.replaceChildren(h("div", { className: "a-head" }, h("div", {}, name, where), icon("close", "Cancel", goBack)), h("div", { style: "display:grid;gap:12px;margin-top:12px" }, input, hits, btn));
    read(); map.fly({ covered: panel.offsetHeight, z: Math.max(map.cam.z, map.room() * 0.9) }, 400);
  }
  /** Drag the ring outwards: the light's real reach on the map sets the stay. */
  function edit(l: Light) {
    mode(true); if (l.stay < 0) l.stay = 1;
    pushBack(() => { mode(false); visit(current); });
    const had = exists(l), label = h("b"), sub = h("span", { className: "soft num" });
    const set = (i: number) => { l.stay = Math.max(0, Math.min(STAYS.length - 1, i)); label.textContent = STAYS[l.stay].name; sub.textContent = `reaches ${Math.round(STAYS[l.stay].reach * S.spread)} km`; S.draft = l; map.redraw(); };
    const ring = () => Math.max(26, map.px(l.stay)) + 10;
    const mid = () => [canvas.clientWidth / 2, (canvas.clientHeight - map.covered) / 2];
    map.grab = {
      down: () => true,
      move: (x, y) => { const [mx, my] = mid(), d = Math.hypot(x - mx, y - my) - 10; set(STAYS.map((_, i) => [Math.abs(Math.max(i * 14, map.px(i)) - d), i]).sort((a, b) => a[0] - b[0])[0][1]); },
    };
    map.over = (ctx, w, my) => { const r = ring(); ctx.strokeStyle = "#eef0fb"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, my, r, 0, 7); ctx.stroke(); ctx.fillStyle = "#eef0fb"; ctx.beginPath(); ctx.arc(w / 2 + r * 0.707, my + r * 0.707, 11, 0, 7); ctx.fill(); };
    panel.replaceChildren(h("div", { className: "a-head" }, h("div", {}, h("h1", {}, l.name), h("p", { className: "soft" }, countryName.get(l.country)!)), icon("close", "Cancel", goBack)),
      h("div", { className: "c-step" }, icon("minus", "Shorter stay", () => set(l.stay - 1)), h("div", {}, label, sub), icon("plus", "Longer stay", () => set(l.stay + 1))),
      h("p", { className: "soft small", style: "text-align:center" }, "Drag the ring out for a longer stay"),
      remembered(l, () => map.redraw()), whenField(l),
      h("div", { className: "acts", style: "margin-top:14px" }, had && h("button", { className: "quiet", onclick: () => { remove(l); goBack(); } }, "Remove"),
        h("button", { className: "go", onclick: () => { const note = save(l); const i = rs.findIndex((r) => r.code === l.country); if (i >= 0) current = i + 1; goBack(); go(current); toast(note); } }, had ? "Save" : "Light it up")));
    const covered = panel.offsetHeight, room = Math.min(canvas.clientWidth, canvas.clientHeight - covered) / 2 - 26;
    map.fly({ lon: l.lon, lat: l.lat, covered, z: (room * 6371 * Math.cos((l.lat * Math.PI) / 180)) / (1000 * S.spread) });
    set(l.stay);
  }
  map.onTap = (lon, lat, hit) => {
    if (map.over) return;
    if (hit) return edit({ ...hit });
    const i = rs.findIndex((r) => r.code === countryAt(lon, lat)); if (i >= 0) { if (current === i + 1) visit(i + 1); else go(i + 1); }
  };
  const off = onChange(() => { cards(); map.redraw(); });
  map.covered = REEL; cards(); map.redraw();
  return off;
}
