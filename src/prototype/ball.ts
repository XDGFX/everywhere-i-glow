// PROTOTYPE, throwaway. A heavy ball: fingers pull the spot they touched, and the ball has to catch up.
export type V3 = [number, number, number];
const RAD = Math.PI / 180, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const EDGE = 0.85, MAX = 6;

export class Ball {
  /** Rows are the screen's right, up and towards-you, in earth coordinates. */
  m: [V3, V3, V3] = [[0, 1, 0], [0, 0, 1], [1, 0, 0]];
  spin: V3 = [0, 0, 0];
  /** Zoom, 1 is the whole globe. */
  zoom = 1; private want = 1; private vz = 0;
  private held: { spot: V3; x: number; y: number } | null = null; private since = 0;
  calm = false;
  look(lon: number, lat: number, zoom = this.zoom) {
    const o = lon * RAD, l = lat * RAD;
    this.m = [[-Math.sin(o), Math.cos(o), 0], [-Math.sin(l) * Math.cos(o), -Math.sin(l) * Math.sin(o), Math.cos(l)], [Math.cos(l) * Math.cos(o), Math.cos(l) * Math.sin(o), Math.sin(l)]];
    this.spin = [0, 0, 0]; this.zoom = this.want = zoom; this.vz = 0;
  }
  /** 0 with the whole globe showing, 1 fully zoomed in. */
  private get near() { return clamp(Math.log(this.zoom) / Math.log(MAX), 0, 1); }
  /** Screen position, in whole-globe radii from the middle, to a direction. Past the edge it bends away smoothly instead of stopping. */
  private under(x: number, y: number): V3 {
    x /= this.zoom; y /= this.zoom; const r = Math.hypot(x, y), z = r < EDGE ? Math.sqrt(1 - r * r) : (Math.sqrt(1 - EDGE * EDGE) * EDGE) / r, l = Math.hypot(r, z);
    return [x / l, y / l, z / l];
  }
  toEarth(v: V3): V3 { return [0, 1, 2].map((i) => this.m[0][i] * v[0] + this.m[1][i] * v[1] + this.m[2][i] * v[2]) as V3; }
  toScreen(w: V3): V3 { return [dot(this.m[0], w), dot(this.m[1], w), dot(this.m[2], w)]; }
  hold(x: number, y: number) { this.held = { spot: this.toEarth(this.under(x, y)), x, y }; }
  drag(x: number, y: number) { if (this.held) { this.held.x = x; this.held.y = y; } }
  pinch(f: number) { const w = this.want * f; this.want = clamp(w, 0.85, MAX * 1.15); }
  release() { this.held = null; this.since = 0; this.want = clamp(this.want, 1, MAX); }
  private turn(a: V3) {
    const t = Math.hypot(...a); if (t < 1e-9) return; const k = a.map((v) => v / t) as V3, c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < 3; i++) { const v: V3 = [this.m[0][i], this.m[1][i], this.m[2][i]], x = cross(k, v), d = dot(k, v) * (1 - c); for (let j = 0; j < 3; j++) this.m[j][i] = v[j] * c + x[j] * s + k[j] * d; }
  }
  private square() { const n = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }; const c = n(this.m[2]), e = n(cross(this.m[1], c)); this.m = [e, cross(c, e), c]; }
  /** Move on by some seconds. Returns false once nothing is moving. */
  step(dt: number) {
    dt = Math.min(Math.max(dt, 0.001), 0.05); const n = Math.ceil(dt / 0.004), h = dt / n; let busy = false;
    for (let i = 0; i < n; i++) {
      // Zoom has a little mass too.
      const kz = this.calm ? 40 : 16, ez = Math.log(this.want / this.zoom); this.vz += (kz * kz * ez - 2 * kz * this.vz) * h; this.zoom *= Math.exp(this.vz * h);
      if (Math.abs(ez) > 1e-4 || Math.abs(this.vz) > 1e-3) busy = true;
      if (this.held) {
        const at = this.toScreen(this.held.spot), to = this.under(this.held.x, this.held.y), x = cross(at, to), s = Math.hypot(...x), a = Math.atan2(s, dot(at, to)), g = s > 1e-9 ? a / s : 0;
        const k = this.calm ? 40 : 8 + 14 * this.near;
        for (let j = 0; j < 3; j++) this.spin[j] += (k * k * x[j] * g - 2 * k * this.spin[j]) * h;
        if (a * this.zoom > 2e-4) busy = true;
        // With the whole globe showing it hangs on its axis, so north stays near the top even while held.
        const ex = this.m[0][2], ny = this.m[1][2], here = this.toScreen(this.held.spot); this.turn([0, 0, Math.atan2(ex, ny) * (1 - Math.exp((-h / 0.12) * (1 - this.near) ** 3 * Math.min(1, Math.hypot(ex, ny) * 2)))]);
        this.held.spot = this.toEarth(here); // the levelling slides under the finger, or the two would fight for ever
      } else {
        const v = Math.hypot(...this.spin), tau = this.calm ? 0.02 : 1.7 - 1.15 * this.near, slow = v > 0 ? Math.max(0, v * Math.exp(-h / tau) - (0.05 / this.zoom) * h) / v : 0;
        const thick = 1 / (1 + h * 1.6 * v * (1 - this.near));
        this.spin = this.spin.map((s) => s * slow * thick) as V3; this.since += h;
        // Zoomed out, a sideways push turns it about its own axis rather than sending it over the shoulder.
        const lean = clamp(this.m[2][2] / Math.max(0.05, this.m[1][2]), -1.7, 1.7);
        this.spin[2] += (this.spin[1] * lean * (1 - this.near) - this.spin[2]) * (1 - Math.exp(-h / 0.08));
        // North drifts back to the top, less so near the poles where "up" means little.
        const ex = this.m[0][2], ny = this.m[1][2], tilt = Math.atan2(ex, ny), ease = Math.min(1, this.since / 0.8) * Math.min(1, Math.hypot(ex, ny) * 2);
        if (Math.abs(tilt) > 1e-3 && ease > 0.02) { this.turn([0, 0, tilt * (1 - Math.exp((-h / 0.7) * ease))]); busy = true; }
      }
      const v = Math.hypot(...this.spin), top = 3.2 / Math.sqrt(this.zoom); if (v > top) this.spin = this.spin.map((s) => (s * top) / v) as V3;
      if (v * this.zoom > 2e-3) busy = true;
      this.turn(this.spin.map((s) => s * h) as V3);
    }
    this.square(); return busy;
  }
}

/** Fingers and mouse to a ball. `place` gives a pointer's position in whole-globe radii from the middle, up positive. */
export function handle(el: HTMLElement, ball: Ball, place: (x: number, y: number) => [number, number], wake: () => void) {
  const on = new Map<number, [number, number]>(); let gap = 0;
  const mid = () => { const p = [...on.values()].slice(0, 2); return place(p.reduce((a, b) => a + b[0], 0) / p.length, p.reduce((a, b) => a + b[1], 0) / p.length); };
  const width = () => { const [a, b] = [...on.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const again = () => { gap = width(); if (on.size) ball.hold(...mid()); else ball.release(); wake(); };
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); again(); });
  el.addEventListener("pointermove", (e) => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, [e.clientX, e.clientY]); const w = width(); if (gap > 0 && w > 0) ball.pinch(w / gap); gap = w; ball.drag(...mid()); wake(); });
  for (const t of ["pointerup", "pointercancel"] as const) el.addEventListener(t, (e) => { if (on.delete(e.pointerId)) again(); });
  el.addEventListener("wheel", (e) => { e.preventDefault(); ball.pinch(Math.exp(-e.deltaY * 0.002)); wake(); }, { passive: false });
}
