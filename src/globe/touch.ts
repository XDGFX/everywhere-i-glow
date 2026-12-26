import type { Ball } from "./ball";

type Point = [number, number];
type Touched = {
  /** A pointer's position in whole-globe radii from the middle, up positive. */
  place(x: number, y: number): Point;
  wake(): void;
  /** A touch that might become a tap. True if tapping there would do something, which then waits to see if a second tap follows. */
  press(at: Point | null): boolean;
  tap(at: Point): void;
};
/** How long to wait for a second tap, and how long the first may take. In milliseconds. */
const SECOND = 230, TAP = 350;

/**
 * Fingers, mouse and wheel to a ball. Drag to turn and pinch to zoom. A second tap close behind the first zooms: by
 * itself a step in, or held and slid down to go in and up to come out.
 */
export function handle(el: HTMLElement, ball: Ball, { place, wake, press, tap }: Touched) {
  const on = new Map<number, Point>();
  let gap = 0, tapping: ReturnType<typeof setTimeout>, letGo: ReturnType<typeof setTimeout>;
  let first: { x: number; y: number; t: number } | null = null, last = { x: 0, y: 0, t: -Infinity };
  let sliding: { y: number; from: number; off: boolean } | null = null;

  const middle = () => {
    const p = [...on.values()].slice(0, 2);
    return place(p.reduce((n, q) => n + q[0], 0) / p.length, p.reduce((n, q) => n + q[1], 0) / p.length);
  };
  const width = () => {
    const [a, b] = [...on.values()];
    return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };
  const grip = () => {
    gap = width();
    if (on.size) ball.hold(...middle());
    else ball.release();
    wake();
  };
  const close = (e: PointerEvent, p: { x: number; y: number }, by: number) => Math.hypot(e.clientX - p.x, e.clientY - p.y) < by;

  el.addEventListener("pointerdown", (e) => {
    clearTimeout(tapping);
    clearTimeout(letGo);
    press(null);
    el.setPointerCapture(e.pointerId);
    on.set(e.pointerId, [e.clientX, e.clientY]);
    const second = on.size === 1 && e.timeStamp - last.t < 300 && close(e, last, 48);
    sliding = second ? { y: e.clientY, from: e.clientY, off: false } : null;
    first = on.size === 1 && !second ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    last.t = -Infinity;
    grip();
    if (sliding) ball.still();
  });

  el.addEventListener("pointermove", (e) => {
    if (!on.has(e.pointerId)) return;
    on.set(e.pointerId, [e.clientX, e.clientY]);
    if (sliding) {
      if (!sliding.off) {
        if (Math.abs(e.clientY - sliding.from) < 10) return;
        sliding = { ...sliding, off: true, y: e.clientY };
      }
      ball.pinch(Math.exp((e.clientY - sliding.y) * 0.0045));
      sliding.y = e.clientY;
    } else {
      const w = width();
      if (gap > 0 && w > 0) ball.pinch(w / gap);
      gap = w;
      ball.drag(...middle());
    }
    wake();
  });

  const end = (e: PointerEvent) => {
    if (!on.delete(e.pointerId)) return;
    const up = e.type === "pointerup", slid = sliding, began = first;
    sliding = first = null;
    if (slid && !slid.off && up) {
      // The spot stays held until the zoom has arrived.
      ball.hold(...place(e.clientX, e.clientY));
      ball.pinch(1.9);
      letGo = setTimeout(grip, 380);
      return wake();
    }
    grip();
    if (!up || !began || e.timeStamp - began.t >= TAP || !close(e, began, 9)) return;
    last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    const at = place(e.clientX, e.clientY);
    if (!press(at)) return tap(at);
    wake();
    tapping = setTimeout(() => {
      last.t = -Infinity;
      tap(at);
      press(null);
    }, SECOND);
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);

  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    ball.pinch(Math.exp(-e.deltaY * 0.002));
    wake();
  }, { passive: false });
}
