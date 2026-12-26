// PROTOTYPE, throwaway: how close can the phone get to the path-traced pictures while spinning? (#8)
import { LiveGlobe, relief } from "./globe";
import { h, onChange } from "./kit";
const root = document.querySelector<HTMLElement>("#app")!, canvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" }), info = h("p", { style: "position:absolute;left:0;right:0;bottom:30px;text-align:center;font-size:12px;color:#fff6ee99;pointer-events:none" });
root.append(canvas, info);
void (async () => { try { const g = new LiveGlobe(canvas, await relief()); info.textContent = `Ready in ${Math.round(g.startMs)} ms`; g.onFps = (t) => { info.textContent = `${t} · ready in ${Math.round(g.startMs)} ms`; }; onChange(() => g.relight()); (window as any).globe = g; g.ball.look(34, 24); g.ball.spin = [0, 0.9, 0]; g.wake(); }
catch (e) { info.style.fontSize = "16px"; info.textContent = String((e as Error).message); console.error(e); } })();
