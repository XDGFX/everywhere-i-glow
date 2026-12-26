// PROTOTYPE A, "Globe": one screen. A globe you spin, and a sheet that holds everything else.
import { Globe, STAYS, S, beenCount, changed, countryAt, countryName, exists, find, fresh, goBack, h, icon, lightFor, middle, nearest, onChange, orb, percent, plural, pushBack, remembered, remove, rows, save, settings, stayLabel, toast, tone, total, whenField, type Light } from "./kit";

type View = { kind: "home" } | { kind: "country"; code: string } | { kind: "place"; light: Light } | { kind: "settings" };
export function mount(root: HTMLElement) {
  const canvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" });
  const grab = h("div", { className: "a-grab" }), body = h("div", { className: "a-body" }), sheet = h("div", { className: "a-sheet" }, grab, body);
  root.append(canvas, icon("tune", "Settings", () => open({ kind: "settings" }), "a-gear"), sheet);
  const globe = new Globe(canvas);
  const views: View[] = [{ kind: "home" }];
  let snap = 0;
  const heights = () => [views.at(-1)!.kind === "home" ? 178 : 300, Math.round(root.clientHeight * 0.55), root.clientHeight - 20];
  function snapTo(i: number, cam = {}) {
    snap = i; const v = heights()[i]; sheet.style.height = `${v}px`;
    globe.fly({ covered: Math.min(v, heights()[1]), ...cam });
  }
  // Drag the handle
  let y0 = 0, h0 = 0, dy = 0;
  grab.onpointerdown = (e) => { if ((e.target as HTMLElement).closest("button,input")) return; grab.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = sheet.clientHeight; dy = 0; sheet.classList.add("drag"); };
  grab.onpointermove = (e) => { if (!grab.hasPointerCapture(e.pointerId)) return; dy = y0 - e.clientY; sheet.style.height = `${Math.max(120, Math.min(root.clientHeight - 20, h0 + dy))}px`; };
  grab.onpointerup = grab.onpointercancel = () => {
    if (!sheet.classList.contains("drag")) return;
    sheet.classList.remove("drag");
    if (Math.abs(dy) < 6) return snapTo(snap === 0 ? 1 : 0);
    const hs = heights(), now = h0 + dy + Math.sign(dy) * 90;
    snapTo(hs.map((v, i) => [Math.abs(v - now), i]).sort((a, b) => a[0] - b[0])[0][1]);
  };

  const close = () => { S.draft = null; views.pop(); const v = views.at(-1)!; render(); if (v.kind === "home") snapTo(1, { z: 1 }); else show(v); };
  function open(v: View) { views.push(v); pushBack(close); render(); show(v); }
  function show(v: View) {
    if (v.kind === "settings") snapTo(2);
    if (v.kind === "country") snapTo(1, { ...middle(v.code), z: globe.zoomFor(v.code) });
    if (v.kind === "place") snapTo(1, { lon: v.light.lon, lat: v.light.lat, z: canvas.clientWidth * 1.1 });
  }
  const place = (l: Light) => open({ kind: "place", light: { ...l } });
  const title = (text: string, sub: string) => h("div", { className: "a-head" }, icon("back", "Back", goBack), h("div", {}, h("h1", {}, text), h("p", { className: "soft" }, sub)));

  function render() {
    const v = views.at(-1)!;
    body.scrollTop = 0;
    if (v.kind === "home") {
      const rs = rows(), list = h("div");
      const input = h("input", { className: "input", type: "search", placeholder: "Add a town or city", autocomplete: "off", "aria-label": "Add a town or city", onfocus: () => snapTo(2),
        oninput: () => {
          const hits = find(input.value);
          if (input.value.trim().length < 2) return countries();
          list.replaceChildren(...hits.map((c) => h("button", { className: "row", onclick: () => { input.blur(); place(lightFor(c)); } }, h("span", {}, c.name), h("span", { className: "soft" }, countryName.get(c.country)!))),
            hits.length ? "" : h("p", { className: "soft" }, "No town by that name. Spin the globe and tap the spot instead."));
        } });
      const countries = () => list.replaceChildren(...rs.map((r) => h("button", { className: "row", onclick: () => open({ kind: "country", code: r.code }) },
        h("span", {}, r.name, h("br"), h("span", { className: "soft small" }, r.lights.slice(0, 3).map((l) => l.name).join(", ") + (r.lights.length > 3 ? ` and ${r.lights.length - 3} more` : ""))),
        h("span", { className: `num ${r.been ? "" : "soft"}` }, r.note))));
      countries();
      grab.replaceChildren(h("h1", {}, S.lights.length ? `Been to ${plural(beenCount(rs), "country", "countries")}` : "Where have you been?"),
        h("p", { className: "soft", style: "margin:2px 0 12px" }, S.lights.length ? `${percent(total(rs))} of the world's land lit` : "The longer you were there, the further the light reaches."), input);
      body.replaceChildren(list);
    }
    if (v.kind === "country") {
      const r = rows().find((r) => r.code === v.code);
      grab.replaceChildren(title(countryName.get(v.code)!, r?.note ?? "Not lit yet"));
      body.replaceChildren(...(r?.lights ?? []).map((l) => h("button", { className: "row", onclick: () => place(l) }, orb(l.stay, l.faint), h("span", {}, l.name), h("span", { className: "soft small" }, stayLabel(l), l.when ? h("br") : null, l.when ?? ""))));
    }
    if (v.kind === "settings") { grab.replaceChildren(title("Settings", "")); body.replaceChildren(settings()); }
    if (v.kind === "place") {
      const l = v.light, had = exists(l), read = h("div", { className: "a-read" }), go = h("button", { className: "go" }, had ? "Save" : "Light it up");
      const pick = h("div", { className: "a-stays", role: "radiogroup", "aria-label": "How long, all up?" }, ...STAYS.map((s, i) => h("button", { role: "radio", "aria-label": s.name, onclick: () => { l.stay = i; live(); } }, h("i"))));
      const live = () => {
        S.draft = l; globe.redraw(); go.disabled = l.stay < 0;
        [...pick.children].forEach((b, i) => { b.setAttribute("aria-checked", String(i === l.stay)); const n = 8 + i * 5, c = tone(STAYS[i].glow, l.faint); (b.firstChild as HTMLElement).style.cssText = `width:${n}px;height:${n}px;background:${c};box-shadow:0 0 ${i * 2.5}px ${c}`; });
        read.replaceChildren(h("b", {}, l.stay < 0 ? "How long, all up?" : STAYS[l.stay].name), h("span", { className: "soft num" }, l.stay < 0 ? "" : `reaches ${Math.round(STAYS[l.stay].reach * S.spread)} km`));
      };
      const leave = () => { while (views.length > 1) { goBack(); } };
      go.onclick = () => { const note = save(l); goBack(); toast(note); };
      grab.replaceChildren(title(l.name, countryName.get(l.country)!));
      body.replaceChildren(read, pick, remembered(l, live), whenField(l), h("div", { className: "acts", style: "margin-top:14px" }, had && h("button", { className: "quiet", onclick: () => { remove(l); leave(); } }, "Remove"), go));
      live();
    }
  }
  globe.onTap = (lon, lat, hit) => {
    if (views.at(-1)!.kind === "settings") return goBack();
    if (hit && exists(hit)) return place(hit);
    const code = countryAt(lon, lat); if (!code) return;
    const zoomed = globe.cam.z > canvas.clientWidth * 0.9;
    if (!zoomed && S.lights.some((l) => l.country === code)) return open({ kind: "country", code });
    const c = nearest(lon, lat, code); if (c) place(lightFor(c)); else place(fresh({ name: countryName.get(code)!, country: code, lat, lon }));
  };
  const off = onChange(() => { if (views.at(-1)!.kind === "home" || views.at(-1)!.kind === "country") render(); globe.redraw(); });
  render(); snapTo(0); void changed;
  return off;
}
