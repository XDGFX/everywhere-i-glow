// PROTOTYPE, throwaway: how close can the phone get to the path-traced pictures while spinning? (#8)
import { LiveGlobe } from "./globe";
import { h, onChange } from "./kit";
const root = document.querySelector<HTMLElement>("#app")!, canvas = h("canvas", { className: "fill", role: "img", "aria-label": "Globe lit up where you've been" }), info = h("p", { style: "position:absolute;left:0;right:0;bottom:18px;padding:12px;text-align:center;font-size:12px;color:#fff6ee99" });
root.append(canvas, info);
void (async () => { try { const g = new LiveGlobe(canvas); info.textContent = `Ready in ${Math.round(g.startMs)} ms`; g.onFps = (t) => { info.textContent = `${t} · ${g.look === "cut" ? "cut paper" : "rounded"}, tap to switch`; }; info.onclick = () => { g.swap(); info.textContent = `${g.look === "cut" ? "Cut paper" : "Rounded"}, tap to switch`; }; onChange(() => g.relight()); (window as any).globe = g; g.ball.look(34, 24); g.ball.spin = [0, 0.9, 0]; g.wake(); }
catch (e) { info.style.fontSize = "16px"; info.textContent = String((e as Error).message); console.error(e); } })();
