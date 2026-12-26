// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
import { night } from "./night";
const wake = document.querySelector<HTMLCanvasElement>("#wake")!; night(wake); const from = performance.now();
// The first picture has to be on screen before the globe is made, which holds everything else up for a second.
requestAnimationFrame(() => setTimeout(() => void import("./home").then(({ globe, island, rouse }) => { Object.assign(window, { globe, island, state: S }); setTimeout(rouse, Math.max(0, 1300 - (performance.now() - from))); })
  .catch((e) => { wake.remove(); document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); }), 30));
