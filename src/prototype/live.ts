// PROTOTYPE, throwaway: the phone app, screens and all (#8).
import { S, h } from "./kit";
void import("./home").then(({ globe, island }) => { Object.assign(window, { globe, island, state: S }); globe.ball.look(34, 24); globe.ball.spin = [0, 0.9, 0]; globe.wake(); })
  .catch((e) => { document.querySelector("#app")!.append(h("p", { className: "toast" }, String(e.message))); console.error(e); });
