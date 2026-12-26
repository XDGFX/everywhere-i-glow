// PROTOTYPE B, "Atlas": pages. Countries come first, each drawn as its own lit portrait.
import { Flat, STAYS, S, beenCount, countryName, exists, find, fresh, goBack, h, icon, lightFor, nearest, onChange, orb, percent, plural, portrait, pushBack, remembered, remove, rows, save, settings, strip, toast, total, whenField, stayLabel, type Light, type Row } from "./kit";

export function mount(root: HTMLElement) {
  const pages: { el: HTMLElement; draw: () => void }[] = [];
  const pop = () => { S.draft = null; pages.pop()!.el.remove(); pages.at(-1)!.el.hidden = false; pages.at(-1)!.draw(); };
  function push(draw: (el: HTMLElement) => void) {
    const el = h("div", { className: "b-page" }), p = { el, draw: () => draw(el) };
    if (pages.length) { pages.at(-1)!.el.hidden = true; pushBack(pop); }
    pages.push(p); root.append(el); p.draw();
  }
  const back = (title: string, right: Node | null = null) => h("div", { className: "b-top back" }, icon("back", "Back", goBack), h("h1", {}, title), right);
  const later = (f: () => void) => requestAnimationFrame(f);

  const home = (el: HTMLElement) => {
    const y = el.scrollTop, rs = rows(), map = h("canvas", { style: "width:100%;height:200px" });
    const cell = (r: Row) => {
      const c = h("canvas", { style: "width:100%;height:136px" }); later(() => portrait(c, r.code));
      return h("button", { onclick: () => push(country(r.code)) }, c, h("span", {}, h("b", { style: "font-weight:500" }, r.name), h("span", { className: "soft num small" }, r.been ? percent(r.share) : "")));
    };
    const been = rs.filter((r) => r.been), not = rs.filter((r) => !r.been);
    el.replaceChildren(
      h("div", { className: "b-top" }, h("h1", {}, S.lights.length ? `${plural(beenCount(rs), "country", "countries")}` : "Where have you been?"), icon("tune", "Settings", () => push((p) => p.replaceChildren(back("Settings"), h("div", { className: "b-pad", style: "padding-top:16px" }, settings()))))),
      h("p", { className: "soft b-pad" }, S.lights.length ? `${percent(total(rs))} of the world's land lit` : "Add a town. The longer you were there, the further its light reaches."),
      h("button", { className: "b-world", style: "width:100%", "aria-label": "Open the world map", onclick: () => push(world) }, map),
      h("div", { className: "b-plate" }, ...been.map(cell)),
      ...(not.length ? [h("h2", { className: "b-sub" }, "Passed through or not remembered"), h("div", { className: "b-plate" }, ...not.map(cell))] : []),
      h("div", { className: "b-dock" }, h("button", { className: "go", onclick: () => push(search()) }, "Add a place")));
    later(() => strip(map)); el.scrollTop = y;
  };
  const world = (el: HTMLElement) => {
    const c = h("canvas", { className: "fill" }), top = back("World"); top.style.cssText = "position:relative;pointer-events:none"; (top.firstChild as HTMLElement).style.pointerEvents = "auto";
    el.replaceChildren(c, top); el.style.overflow = "hidden";
    const f = new Flat(c); f.onTap = (lon, lat, hit) => { if (hit) push(place({ ...hit })); else { const n = nearest(lon, lat); if (n) push(place(lightFor(n))); } };
  };
  const country = (code: string) => (el: HTMLElement) => {
    const r = rows().find((r) => r.code === code); if (!r) { later(goBack); return; }
    const c = h("canvas", { style: "width:100%;height:46vh" });
    let p: ReturnType<typeof portrait> = null;
    c.onclick = (e) => { const b = c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, hit = p?.hit(x, y); if (hit) return push(place({ ...hit })); const g = p?.invert(x, y), n = g && nearest(g[0], g[1], code); if (n) push(place(lightFor(n))); };
    el.replaceChildren(back(r.name), h("div", { className: "b-pic" }, c), h("div", { className: "b-pad" },
      h("p", { style: "font-size:18px;padding:12px 0 4px" }, r.note),
      ...r.lights.map((l) => h("button", { className: "row", onclick: () => push(place({ ...l })) }, orb(l.stay, l.faint), h("span", {}, l.name), h("span", { className: "soft small" }, stayLabel(l), l.when ? h("br") : null, l.when ?? "")))),
      h("div", { className: "b-dock" }, h("button", { className: "go", onclick: () => push(search(code)) }, `Add a place in ${r.name}`)));
    later(() => { p = portrait(c, code, { around: true, names: true, pad: 28 }); });
  };
  const search = (code?: string) => (el: HTMLElement) => {
    const list = h("div", { className: "b-pad" });
    const input = h("input", { className: "input", type: "search", placeholder: "Town or city", autocomplete: "off", "aria-label": "Town or city", oninput: () => {
      const hits = find(input.value, 400).filter((c) => !code || c.country === code).slice(0, 12);
      list.replaceChildren(...hits.map((c) => h("button", { className: "row", onclick: () => push(place(lightFor(c), true)) }, h("span", {}, c.name), h("span", { className: "soft" }, code ? "" : countryName.get(c.country)!))),
        hits.length || input.value.trim().length < 2 ? "" : h("p", { className: "soft", style: "padding-top:16px" }, "No town by that name. Tap the spot on a map instead."));
    } });
    el.replaceChildren(back(code ? `Add a place in ${countryName.get(code)}` : "Add a place"), h("div", { className: "b-pad", style: "padding-top:8px" }, input), list);
    later(() => input.focus());
  };
  const place = (l: Light, viaSearch = false) => (el: HTMLElement) => {
    const had = exists(l), c = h("canvas", { style: "width:100%;height:27vh" }), go = h("button", { className: "go" }, had ? "Save" : "Light it up");
    const list = h("div", { role: "radiogroup", "aria-label": "How long, all up?" }, ...STAYS.map((s, i) => h("button", { className: "b-stay", role: "radio", onclick: () => { l.stay = i; live(); } })));
    const live = () => {
      S.draft = l; go.disabled = l.stay < 0; portrait(c, l.country, { around: true, pad: 16 });
      [...list.children].forEach((b, i) => { b.setAttribute("aria-checked", String(i === l.stay)); b.replaceChildren(orb(i, l.faint), STAYS[i].name, h("small", { className: "soft num" }, `reaches ${Math.round(STAYS[i].reach * S.spread)} km`)); });
    };
    go.onclick = () => { const note = save(l); goBack(); if (viaSearch) goBack(); toast(note); };
    el.replaceChildren(back(l.name, null), h("div", { className: "b-pic" }, c), h("div", { className: "b-pad" }, h("h2", { style: "padding:12px 0 6px" }, `How long in ${l.name}, all up?`), list, remembered(l, live), whenField(l)),
      h("div", { className: "b-dock acts" }, had && h("button", { className: "quiet", onclick: () => { remove(l); goBack(); } }, "Remove"), go));
    later(live);
  };
  push(home);
  const off = onChange(() => { if (pages.length === 1) pages[0].draw(); });
  void fresh;
  return off;
}
