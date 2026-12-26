// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
import { night } from "./night";
const wake = document.querySelector<HTMLCanvasElement>("#wake")!; let soon: any, from = 0;
const start = () => { void import("./home").then(({ globe, island, rouse }) => { Object.assign(window, { globe, island, state: S }); setTimeout(rouse, Math.max(0, 1100 - (performance.now() - from))); })
  .catch((e) => { wake.remove(); document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); }); };
// Android opens the page short and settles its height a moment later, so nothing is drawn until the size has held still.
// Making the globe holds everything else up for a second, so the night has to reach the screen before that starts.
const draw = () => { sized.disconnect(); night(wake); wake.classList.add("up"); from = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(start, 60))); };
const sized = new ResizeObserver(() => { clearTimeout(soon); if (wake.clientWidth && wake.clientHeight) soon = setTimeout(draw, 80); }); sized.observe(wake);
