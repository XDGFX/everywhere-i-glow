// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
// Black with a hairline bar until the globe is ready.
requestAnimationFrame(() => document.querySelector<HTMLElement>("#wake i")?.style.setProperty("--n", ".15"));
requestAnimationFrame(() => setTimeout(() => void import("./home").then(({ globe, island, rouse }) => { Object.assign(window, { globe, island, state: S }); return rouse(); })
  .catch((e) => { document.querySelector("#wake")?.remove(); document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); }), 30));
