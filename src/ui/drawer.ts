import { clamp } from "../globe/vector";
import { calm } from "./dom";
import { body } from "./stage";

const MS = 480;
const out = (t: number) => 1 - (1 - t) ** 4;

/** Brings things in one after another, each drifting up into place. */
export function rise(things: Element[], wait = 0) {
  if (calm()) return;
  // Any further down are out of sight.
  things.slice(0, 14).forEach((n, i) => n.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }],
    { duration: 380, delay: wait + i * 24, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }));
}

/** A name that stays under `top` while the list below it goes by. The list is hidden while it is shut. */
export type Drawer = { group: HTMLElement; head: HTMLElement; list: HTMLElement };

let finish = () => {};
/**
 * Opens one drawer, shuts another, or both in one movement. The name that was pressed leads: an opening one glides up to
 * `top`, a shutting one stays put, and the page scrolls to suit. `opening` has to be filled already, and `done` empties `shutting`.
 */
export function slide(top: Element, opening: Drawer | undefined, shutting: Drawer | undefined, done: () => void) {
  finish();
  const led = opening ?? shutting;
  if (!led) return;
  const ceiling = top.getBoundingClientRect().bottom, floor = body.getBoundingClientRect().bottom, under = ceiling + led.head.offsetHeight;
  const at = () => led.group.getBoundingClientRect().top;
  const start = opening ? at() : Math.max(at(), ceiling), end = opening ? ceiling : start;
  const steer = (to: number) => { body.scrollTop += at() - to; };

  // Only what can be seen of the shutting list moves. The rest goes at once, and the scrolling makes up for it.
  let cut = 0, seen = 0;
  const first = shutting?.list.firstElementChild as HTMLElement | undefined;
  /** Whether it is above the one opening, so that its rows leave upwards ahead of the name coming up. */
  const ahead = !!opening && !!shutting && shutting.group.getBoundingClientRect().top < start;
  if (shutting) {
    const r = shutting.list.getBoundingClientRect();
    cut = clamp(under - r.top, 0, r.height);
    seen = clamp(floor - r.top, cut, r.height) - cut;
    shutting.list.style.overflow = "hidden";
    shutting.head.setAttribute("aria-expanded", "false");
  }
  if (opening) {
    opening.list.hidden = false;
    opening.list.style.overflow = "hidden";
    opening.head.setAttribute("aria-expanded", "true");
  }
  const room = opening ? Math.min(opening.list.scrollHeight, floor - under) : 0;
  const pose = (e: number) => {
    if (shutting) {
      shutting.list.style.height = `${seen * (1 - e)}px`;
      if (first) first.style.marginTop = `${-cut - (ahead ? seen * e : 0)}px`;
    }
    if (opening) opening.list.style.height = `${room * e}px`;
    steer(start + (end - start) * e);
  };

  let over = false;
  const stop = () => {
    if (over) return;
    over = true;
    finish = () => {};
    if (!led.group.isConnected) return;
    if (shutting) {
      shutting.list.hidden = true;
      shutting.list.removeAttribute("style");
      done();
    }
    opening?.list.removeAttribute("style");
    steer(end);
  };
  finish = stop;
  if (calm()) return stop();
  if (opening) rise([...opening.list.children], 60);
  const began = performance.now();
  const frame = (now: number) => {
    if (over) return;
    const t = clamp((now - began) / MS);
    if (t === 1 || !led.group.isConnected) return stop();
    pose(out(t));
    requestAnimationFrame(frame);
  };
  pose(0);
  requestAnimationFrame(frame);
}
