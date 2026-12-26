// PROTOTYPE, throwaway: what does Have Been look like on a phone, and how do you move around it? (#8)
import * as A from "./a"; import * as B from "./b"; import * as C from "./c";
import { S, clearBack, h, toast, toggleTrips } from "./kit";

const variants = [["A", "Globe", A], ["B", "Atlas", B], ["C", "Reel", C]] as const;
const param = new URLSearchParams(location.search).get("variant");
let i = Math.max(0, variants.findIndex((v) => v[0] === param)), off = () => {};
const app = document.querySelector<HTMLElement>("#app")!, bar = document.querySelector("#proto")!;
const label = h("b"), data = h("button", { className: "data", onclick: () => { toggleTrips(); show(); } });
bar.append(h("button", { onclick: () => step(-1), "aria-label": "Previous layout" }, "◀"), label, h("button", { onclick: () => step(1), "aria-label": "Next layout" }, "▶"), data);
function show() {
  off(); clearBack(); S.draft = null; toast(""); app.replaceChildren();
  label.textContent = `${variants[i][0]}: ${variants[i][1]}`; data.textContent = S.lights.length ? "Try empty" : "Try trips";
  off = variants[i][2].mount(app);
}
function step(d: number) {
  i = (i + d + variants.length) % variants.length;
  try { history.replaceState(null, "", `?variant=${variants[i][0]}`); } catch {}
  show();
}
addEventListener("keydown", (e) => { if ((e.target as HTMLElement).matches("input")) return; if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); if (e.key === "Escape") (window as any).goBack(); });
show();
