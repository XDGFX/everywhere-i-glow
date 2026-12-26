// PROTOTYPE, throwaway: how close can the phone get to the path-traced pictures while spinning? (#8)
import { LiveGlobe } from "./globe";
import { h, onChange } from "./kit";
const root = document.querySelector<HTMLElement>("#app")!, canvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" }), info = h("p", { style: "position:absolute;left:0;right:0;bottom:30px;text-align:center;font-size:12px;color:#fff6ee99;pointer-events:none" });
root.append(canvas, info);
try { const g = new LiveGlobe(canvas); info.textContent = `Ready in ${Math.round(g.startMs)} ms`; g.onFps = (t) => { info.textContent = t; }; onChange(() => g.relight()); (window as any).globe = g; g.fly({ lon: 6, lat: 24 }, 1200); }
catch (e) { info.style.fontSize = "16px"; info.textContent = String((e as Error).message); console.error(e); }
