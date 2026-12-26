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
  private held: { spot: V3; x: number; y: number } | null = null;
  calm = false;
  look(lon: number, lat: number, zoom = this.zoom, roll = 0) {
    const o = lon * RAD, l = lat * RAD;
    this.m = [[-Math.sin(o), Math.cos(o), 0], [-Math.sin(l) * Math.cos(o), -Math.sin(l) * Math.sin(o), Math.cos(l)], [Math.cos(l) * Math.cos(o), Math.cos(l) * Math.sin(o), Math.sin(l)]];
    if (roll) this.turn(this.m[2].map((v) => v * roll) as V3);
    this.spin = [0, 0, 0]; this.zoom = this.want = zoom; this.vz = 0;
  }
  /** 0 with the whole globe showing, 1 fully zoomed in. */
  private get near() { return clamp(Math.log(this.zoom) / Math.log(MAX), 0, 1); }
  /** Screen position, in whole-globe radii from the middle, to a direction. Past the edge it bends away smoothly instead of stopping. */
  private under(x: number, y: number): V3 {
    x /= this.zoom; y /= this.zoom; const r = Math.hypot(x, y), z = r < EDGE ? Math.sqrt(1 - r * r) : (Math.sqrt(1 - EDGE * EDGE) * EDGE) / r, l = Math.hypot(r, z);
    return [x / l, y / l, z / l];
  }
  get grabbed() { return !!this.held; }
  /** What we are looking at, and how far north is off the vertical. */
  pose() { const c = this.m[2], lat = Math.asin(clamp(c[2], -1, 1)) / RAD, lon = Math.atan2(c[1], c[0]) / RAD, o = lon * RAD, e: V3 = [-Math.sin(o), Math.cos(o), 0]; return { lon, lat, roll: Math.atan2(dot(cross(e, this.m[0]), c), dot(e, this.m[0])) }; }
  /** The direction under a point on the globe, or nothing if it misses. */
  at(x: number, y: number): V3 | null { return Math.hypot(x, y) / this.zoom < 1 ? this.toEarth(this.under(x, y)) : null; }
  toEarth(v: V3): V3 { return [0, 1, 2].map((i) => this.m[0][i] * v[0] + this.m[1][i] * v[1] + this.m[2][i] * v[2]) as V3; }
  toScreen(w: V3): V3 { return [dot(this.m[0], w), dot(this.m[1], w), dot(this.m[2], w)]; }
  hold(x: number, y: number) { this.held = { spot: this.toEarth(this.under(x, y)), x, y }; }
  drag(x: number, y: number) { if (this.held) { this.held.x = x; this.held.y = y; } }
  pinch(f: number) { const w = this.want * f; this.want = clamp(w, 0.85, MAX * 1.15); }
  /** Stop turning and let go, so zooming goes straight in to the middle. */
  still() { this.held = null; this.spin = [0, 0, 0]; }
  release() { this.held = null; this.want = clamp(this.want, 1, MAX); }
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
      } else {
        const v = Math.hypot(...this.spin), tau = this.calm ? 0.02 : 0.5 - 0.22 * this.near, slow = v > 0 ? Math.max(0, v * Math.exp(-h / tau) - (0.12 / this.zoom) * h) / v : 0;
        const thick = 1 / (1 + h * 1.6 * v * (1 - this.near));
        this.spin = this.spin.map((s) => s * slow * thick) as V3;
        // Zoomed out, a sideways push turns it about its own axis rather than sending it over the shoulder.
        const lean = clamp(this.m[2][2] / Math.max(0.05, this.m[1][2]), -1.7, 1.7);
        this.spin[2] += (this.spin[1] * lean * (1 - this.near) - this.spin[2]) * (1 - Math.exp(-h / 0.08));
      }
      const v = Math.hypot(...this.spin), top = 3.2 / Math.sqrt(this.zoom); if (v > top) this.spin = this.spin.map((s) => (s * top) / v) as V3;
      if (v * this.zoom > 2e-3) busy = true;
      this.turn(this.spin.map((s) => s * h) as V3);
      // North finds the top only while something is already moving, and in step with it, so it never shifts by itself.
      const ex = this.m[0][2], ny = this.m[1][2], moved = (v * this.zoom * (this.held ? 0.3 + 5 * (1 - this.near) ** 2 : 2.5) + Math.abs(this.vz) * 1.5) * h * Math.min(1, Math.hypot(ex, ny) * 2);
      const here = this.held && this.toScreen(this.held.spot); this.turn([0, 0, Math.atan2(ex, ny) * (1 - Math.exp(-moved))]); if (this.held && here) this.held.spot = this.toEarth(here);
    }
    this.square(); return busy;
  }
}

/** Fingers and mouse to a ball. `place` gives a pointer's position in whole-globe radii from the middle, up positive. */
export function handle(el: HTMLElement, ball: Ball, place: (x: number, y: number) => [number, number], wake: () => void, tap: (at: [number, number]) => void = () => {}, press: (at: [number, number] | null) => boolean = () => false) {
  // A second tap close behind the first zooms: by itself a step in, or held and slid down to go in and up to come out.
  let last = { x: 0, y: 0, t: -1e9 }, soon: any, still: any, sliding: { y: number; from: number; off: boolean } | null = null;
  const on = new Map<number, [number, number]>(); let gap = 0, first: { x: number; y: number; t: number } | null = null;
  const mid = () => { const p = [...on.values()].slice(0, 2); return place(p.reduce((a, b) => a + b[0], 0) / p.length, p.reduce((a, b) => a + b[1], 0) / p.length); };
  const width = () => { const [a, b] = [...on.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const again = () => { gap = width(); if (on.size) ball.hold(...mid()); else ball.release(); wake(); };
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", (e) => {
    clearTimeout(soon); clearTimeout(still); press(null); el.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]);
    sliding = on.size === 1 && e.timeStamp - last.t < 300 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 48 ? { y: e.clientY, from: e.clientY, off: false } : null; last.t = -1e9;
    first = on.size === 1 && !sliding ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; again(); if (sliding) ball.still(); });
  el.addEventListener("pointermove", (e) => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, [e.clientX, e.clientY]);
    if (sliding) { if (!sliding.off) { if (Math.abs(e.clientY - sliding.from) < 10) return; sliding.off = true; sliding.y = e.clientY; } ball.pinch(Math.exp((e.clientY - sliding.y) * 0.0045)); sliding.y = e.clientY; wake(); return; }
    const w = width(); if (gap > 0 && w > 0) ball.pinch(w / gap); gap = w; ball.drag(...mid()); wake(); });
  for (const t of ["pointerup", "pointercancel"] as const) el.addEventListener(t, (e) => { if (!on.delete(e.pointerId)) return;
    if (sliding && t === "pointerup" && !sliding.off) { ball.hold(...place(e.clientX, e.clientY)); ball.pinch(1.9); still = setTimeout(again, 380); sliding = first = null; wake(); return; } // the spot stays held until the zoom has arrived
    sliding = null; again(); if (t === "pointerup" && first && e.timeStamp - first.t < 350 && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 9) { last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; const at = place(e.clientX, e.clientY); if (press(at)) { wake(); soon = setTimeout(() => { last.t = -1e9; tap(at); press(null); }, 230); } else tap(at); } first = null; });
  el.addEventListener("wheel", (e) => { e.preventDefault(); ball.pinch(Math.exp(-e.deltaY * 0.002)); wake(); }, { passive: false });
}
