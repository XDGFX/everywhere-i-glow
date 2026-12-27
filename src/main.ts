import { getReady, unpack } from "./places";

const wake = document.querySelector<HTMLElement>("#wake")!, bar = wake.querySelector("i")!;
const progress = (share: number) => bar.style.setProperty("--n", String(share));
/** Lets the page draw before the next thing holds it up. */
const drawn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

async function start() {
  progress(0.05);
  await drawn();
  await unpack();
  progress(0.15);
  await drawn();
  const { open } = await import("./map"), { say, trouble, fresh } = open();
  const { rise } = await import("./ui/opening"), { toast, warn } = await import("./ui/dom");
  const { bare, showing } = await import("./ui/stage"), { welcome } = await import("./ui/welcome");
  if (trouble) warn(say);
  if (fresh) bare();
  await rise((share) => progress(0.15 + 0.85 * share), wake);
  if (!trouble) toast(say);
  if (fresh && !showing()) welcome();
  getReady();
}
start().catch((e) => {
  console.error(e);
  wake.replaceChildren(Object.assign(document.createElement("p"), { textContent: e.message }));
  wake.classList.add("stuck");
});
