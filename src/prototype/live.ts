// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
// The first picture has to be on screen before the globe is made, which holds everything else up for a second.
requestAnimationFrame(() => setTimeout(() => void import("./home").then(({ globe, island, rouse }) => { Object.assign(window, { globe, island, state: S }); rouse(); })
  .catch((e) => { document.querySelector("#wake")?.remove(); document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); }), 30));
