// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
// Black until the globe is ready. Making it holds everything up for a second, so nothing that moves can be shown before.
requestAnimationFrame(() => setTimeout(() => void import("./home").then(({ globe, island, rouse }) => { Object.assign(window, { globe, island, state: S }); rouse(); })
  .catch((e) => { document.querySelector("#wake")?.remove(); document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); }), 30));
