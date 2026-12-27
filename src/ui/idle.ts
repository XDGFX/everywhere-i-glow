import { globe, isle, plus, showing } from "./stage";

/** How long to be left alone first, in milliseconds. */
const IDLE = 30000;

/** Whether only the globe is showing, with nothing being opened, lit or explained. */
const onlyGlobe = () => !showing() && isle.hidden && !plus.classList.contains("away");

/** Left alone with only the globe showing, it roams past the countries been to until the next touch. */
export function idle() {
  let roaming = false, timer: ReturnType<typeof setTimeout>;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!onlyGlobe() || globe.busy) return wait();
      roaming = true;
      globe.roam();
    }, IDLE);
  };
  const touch = () => {
    if (roaming) globe.stop();
    roaming = false;
    wait();
  };
  for (const e of ["pointerdown", "pointerup", "pointercancel", "keydown", "wheel"]) addEventListener(e, touch, { capture: true, passive: true });
  // Coming back to the page counts too, so it never jumps by the time spent away.
  document.addEventListener("visibilitychange", touch);
  // A mouse passing over puts it off, but doesn't stop it.
  addEventListener("pointermove", () => { if (!roaming) wait(); }, { capture: true, passive: true });
  wait();
}
