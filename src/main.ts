import { getReady, unpack } from "./places";

const wake = document.querySelector<HTMLElement>("#wake")!, bar = wake.querySelector("i")!;
const progress = (share: number) => bar.style.setProperty("--n", String(share));
/** Lets the page draw before the next thing holds it up. */
const drawn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

async function start() {
  // First, so that a sync code is in the address for as short a time as possible.
  const { look, sharedMap } = await import("./link");
  look();
  progress(0.05);
  await drawn();
  await unpack();
  progress(0.15);
  await drawn();
  const { open, view } = await import("./map"), shared = sharedMap();
  if (shared) view(shared);
  const { say, trouble, fresh } = shared ? { say: "", trouble: false } : open();
  const { rise } = await import("./ui/opening"), { toast, warn } = await import("./ui/dom");
  const { bare, showing } = await import("./ui/stage"), { welcome } = await import("./ui/welcome");
  const { land } = await import("./ui/move"), landed = trouble || shared ? undefined : land(!!fresh), { lights } = await import("./map");
  if (shared) (await import("./ui/shared")).mark();
  (await import("./sync")).start();
  if (trouble) warn(say);
  if (fresh && !lights.length) bare();
  await rise((share) => progress(0.15 + 0.85 * share), wake);
  if (!trouble) toast(shared === null ? "That link is broken or was cut short, so this is your own map. Ask for the link again." : say);
  if (landed) landed();
  else if (fresh && !lights.length && !showing()) welcome();
  getReady();
}
start().catch((e) => {
  console.error(e);
  wake.replaceChildren(Object.assign(document.createElement("p"), { textContent: e.message }));
  wake.classList.add("stuck");
});
