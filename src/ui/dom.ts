/** Whether the person has asked for less movement. */
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Kid = Node | string | null | false | undefined;

/** Makes an element. Anything that isn't one of its properties, such as `aria-label`, becomes an attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in n && k !== "style") (n as any)[k] = v;
    else if (v != null) n.setAttribute(k, String(v));
  }
  n.append(...kids.filter((k): k is Node | string => k instanceof Node || typeof k === "string"));
  return n;
}
/** A picture made of one path. */
export function drawing(d: string, box: string, cls = "") {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", box);
  svg.setAttribute("aria-hidden", "true");
  if (cls) svg.setAttribute("class", cls);
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

const ICONS = {
  back: "M15 5l-7 7 7 7",
  plus: "M12 5v14M5 12h14",
  ticks: "M3 7l2 2 4-4M12 7h9M3 16l2 2 4-4M12 16h9",
  close: "M6 6l12 12M18 6L6 18",
  sync: "M5 10a7.5 7.5 0 0 1 13.5-2.5M19 4v4h-4M19 14a7.5 7.5 0 0 1-13.5 2.5M5 20v-4h4",
  share: "M4 12l16-8-6 16-3-6.5zM11 13.5L20 4",
  bring: "M12 4v11M7.5 10.5L12 15l4.5-4.5M4 16v4h16v-4",
  copy: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
  tune: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
};
export const sign = (name: keyof typeof ICONS) => drawing(ICONS[name], "0 0 24 24");
export const icon = (name: keyof typeof ICONS, label: string, onclick: () => void, cls = "") =>
  h("button", { className: `icon ${cls}`, onclick, "aria-label": label }, sign(name));

const messages = document.querySelector("#messages")!;
let passing: HTMLElement | undefined, timer: ReturnType<typeof setTimeout>;
/** Says something for a few seconds, or until something else is said. Nothing clears it. */
export function toast(text: string, action?: { name: string; go: () => void }) {
  passing?.remove();
  clearTimeout(timer);
  if (!text) return;
  const button = action && h("button", { onclick: () => { toast(""); action.go(); } }, action.name);
  messages.append((passing = h("div", { className: "toast" }, h("p", {}, text), button)));
  timer = setTimeout(() => passing?.remove(), action ? 10000 : 5000);
}
let problem: HTMLElement | undefined;
/** Says something is wrong, until it's touched or put right. Nothing clears it. */
export function warn(text: string) {
  problem?.remove();
  problem = undefined;
  if (text) messages.prepend((problem = h("button", { className: "toast", onclick: () => warn("") }, text)));
}
