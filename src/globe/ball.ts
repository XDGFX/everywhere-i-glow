import { RAD, clamp, cross, dot, spot, unit, type V3 } from "./vector";

/** Past this share of the way out, a touch bends round the edge instead of running off it. */
const EDGE = 0.85;
const CLOSEST = 6, LIMIT = 40;

/** A heavy ball: fingers pull the spot they touched, and the ball has to catch up. */
export class Ball {
  /** The screen's right, up and towards you, in earth coordinates. */
  axes: [V3, V3, V3] = [[0, 1, 0], [0, 0, 1], [1, 0, 0]];
  /** 1 is the whole globe. */
  zoom = 1;
  /** How far out it can rest. */
  least = 1;
  /** Movement is kept to a minimum. */
  calm = false;
  private spin: V3 = [0, 0, 0];
  private wanted = 1;
  private zooming = 0;
  private held: { spot: V3; x: number; y: number } | null = null;

  look(lon: number, lat: number, zoom = this.zoom, roll = 0) {
    const o = lon * RAD, l = lat * RAD;
    this.axes = [
      [-Math.sin(o), Math.cos(o), 0],
      [-Math.sin(l) * Math.cos(o), -Math.sin(l) * Math.sin(o), Math.cos(l)],
      [Math.cos(l) * Math.cos(o), Math.cos(l) * Math.sin(o), Math.sin(l)],
    ];
    if (roll) this.turn(this.axes[2].map((v) => v * roll) as V3);
    this.spin = [0, 0, 0];
    this.zoom = this.wanted = zoom;
    this.zooming = 0;
  }

  get grabbed() { return !!this.held; }

  /** What we are looking at, and how far north is off the vertical. */
  pose() {
    const middle = this.axes[2], at = spot(middle), o = at.lon * RAD, east: V3 = [-Math.sin(o), Math.cos(o), 0];
    return { ...at, roll: Math.atan2(dot(cross(east, this.axes[0]), middle), dot(east, this.axes[0])) };
  }

  // Positions on screen are in whole-globe radii from the middle.
  /** The direction under a point on the globe, or nothing if it misses. */
  at(x: number, y: number): V3 | null { return Math.hypot(x, y) / this.zoom < 1 ? this.toEarth(this.under(x, y)) : null; }
  toEarth(v: V3): V3 { return [0, 1, 2].map((i) => this.axes[0][i] * v[0] + this.axes[1][i] * v[1] + this.axes[2][i] * v[2]) as V3; }
  toScreen(w: V3): V3 { return this.axes.map((a) => dot(a, w)) as V3; }

  hold(x: number, y: number) { this.held = { spot: this.toEarth(this.under(x, y)), x, y }; }
  drag(x: number, y: number) { if (this.held) Object.assign(this.held, { x, y }); }
  pinch(by: number) { this.wanted = clamp(this.wanted * by, 0.85 * this.least, LIMIT * 1.15); }
  /** Stops turning and lets go, so zooming goes straight in to the middle. */
  still() {
    this.held = null;
    this.spin = [0, 0, 0];
  }
  release() {
    this.held = null;
    this.wanted = clamp(this.wanted, this.least, LIMIT);
  }

  /** Moves on by some seconds. Returns false once nothing is moving. */
  step(seconds: number) {
    const dt = clamp(seconds, 0.001, 0.05), n = Math.ceil(dt / 0.004);
    let busy = false;
    for (let i = 0; i < n; i++) busy = this.tick(dt / n) || busy;
    // Rounding would slowly bend the axes out of square.
    const c = unit(this.axes[2]), e = unit(cross(this.axes[1], c));
    this.axes = [e, cross(c, e), c];
    return busy;
  }

  private tick(h: number) {
    const left = Math.log(this.wanted / this.zoom), stiff = this.calm ? 40 : 16;
    this.zooming += (stiff * stiff * left - 2 * stiff * this.zooming) * h;
    this.zoom *= Math.exp(this.zooming * h);
    let busy = Math.abs(left) > 1e-4 || Math.abs(this.zooming) > 1e-3;
    if (this.held) busy = this.pull(this.held, h) || busy;
    else this.coast(h);

    const fast = Math.hypot(...this.spin), top = 3.2 / Math.sqrt(this.zoom);
    if (fast > top) this.spin = this.spin.map((s) => (s * top) / fast) as V3;
    const speed = Math.min(fast, top);
    this.turn(this.spin.map((s) => s * h) as V3);
    this.straighten(speed, h);
    return busy || speed * this.zoom > 2e-3;
  }

  /** Draws the held spot towards the finger. */
  private pull(held: { spot: V3; x: number; y: number }, h: number) {
    const at = this.toScreen(held.spot), to = this.under(held.x, held.y), axis = cross(at, to), s = Math.hypot(...axis);
    const gap = Math.atan2(s, dot(at, to)), k = this.calm ? 40 : 8 + 14 * this.near, by = s > 1e-9 ? gap / s : 0;
    this.spin = this.spin.map((v, i) => v + (k * k * axis[i] * by - 2 * k * v) * h) as V3;
    return gap * this.zoom > 2e-4;
  }

  private coast(h: number) {
    const v = Math.hypot(...this.spin), lasts = this.calm ? 0.02 : 0.5 - 0.22 * this.near;
    const slow = v > 0 ? Math.max(0, v * Math.exp(-h / lasts) - (0.12 / this.zoom) * h) / v : 0, thick = 1 / (1 + h * 1.6 * v * (1 - this.near));
    this.spin = this.spin.map((s) => s * slow * thick) as V3;
    // Zoomed out, a sideways push turns it about its own axis rather than sending it over the shoulder.
    const lean = clamp(this.axes[2][2] / Math.max(0.05, this.axes[1][2]), -1.7, 1.7);
    this.spin[2] += (this.spin[1] * lean * (1 - this.near) - this.spin[2]) * (1 - Math.exp(-h / 0.08));
  }

  /** North finds the top only while something is already moving, and in step with it, so it never shifts by itself. */
  private straighten(speed: number, h: number) {
    const x = this.axes[0][2], y = this.axes[1][2], pace = this.held ? 0.3 + 5 * (1 - this.near) ** 2 : 2.5;
    const moved = (speed * this.zoom * pace + Math.abs(this.zooming) * 1.5) * h * Math.min(1, Math.hypot(x, y) * 2);
    const kept = this.held && this.toScreen(this.held.spot);
    this.turn([0, 0, Math.atan2(x, y) * (1 - Math.exp(-moved))]);
    if (this.held && kept) this.held.spot = this.toEarth(kept);
  }

  /** 0 with the whole globe showing, 1 fully zoomed in. */
  private get near() { return clamp(Math.log(this.zoom) / Math.log(CLOSEST)); }

  /** Screen position to a direction. Past the edge it bends away smoothly instead of stopping. */
  private under(x: number, y: number): V3 {
    x /= this.zoom;
    y /= this.zoom;
    const r = Math.hypot(x, y), z = r < EDGE ? Math.sqrt(1 - r * r) : (Math.sqrt(1 - EDGE * EDGE) * EDGE) / r;
    return unit([x, y, z]);
  }

  private turn(by: V3) {
    const t = Math.hypot(...by);
    if (t < 1e-9) return;
    const k = by.map((v) => v / t) as V3, c = Math.cos(t), s = Math.sin(t);
    for (let i = 0; i < 3; i++) {
      const v: V3 = [this.axes[0][i], this.axes[1][i], this.axes[2][i]], x = cross(k, v), d = dot(k, v) * (1 - c);
      for (let j = 0; j < 3; j++) this.axes[j][i] = v[j] * c + x[j] * s + k[j] * d;
    }
  }
}
