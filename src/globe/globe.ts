import { geoBounds, geoContains } from "d3-geo";
import { km } from "../distance";
import { BLEND, type Light } from "../light";
import { TINY, coast } from "../outlines";
import { Ball } from "./ball";
import { Lighting } from "./lighting";
import { LOOKS, Painter, pixels, webgl, type Tex } from "./painter";
import { Relief, type View } from "./relief";
import { SHADERS } from "./shaders";
import { Terrain } from "./terrain";
import { tilt } from "./tilt";
import { handle } from "./touch";
import { EARTH, RAD, angle, clamp, ease, lin, smooth, spot, toward } from "./vector";

/** How far down the screen the middle of the globe sits. Just below half, as its glow is brighter above. */
export const MIDDLE = 0.51;
/** How far out the globe's glow and a little clear sky reach, in globe radii. */
const SKY = 1.28;
/** Pixels the country count takes up at the top of the page, and the plus at the bottom. */
const TAKEN = 108;
/** How strong the paper grain is, as a share of the brightness. */
export const GRAIN = 0.12;
/** Where the sun sits by day: low, over the left shoulder. As an angle round from straight in front. */
const DAY = Math.acos(0.56 / Math.hypot(0.62, 0.54, 0.56));
/** Where on the sea the sun glitters, in globe radii from the middle. */
const GLITTER = { x: -0.355, y: 0.309, reach: 0.5 };
/** Lamps are far brighter than anything they light. */
const LAMP = lin(0xffe2b4).map((v) => v * 9), FAINT = lin(0xc8d8ff).map((v) => v * 1.2);
/** Every star: which way it lies, and how bright it is. */
const STARS = (() => {
  let n = 7;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  return new Float32Array(Array.from({ length: 3200 }, () => {
    const z = random() * 2 - 1, a = random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), r * Math.sin(a), z, random()];
  }).flat());
})();

export type Look = { lon: number; lat: number; zoom: number };
type Frame = { w: number; h: number; mid: [number, number]; rad: number };

export class Globe {
  readonly ball = new Ball();
  /** How far up the screen the globe has been moved, as a share of its height. Below about -1 it is out of sight. */
  up = 0;
  /** Where it will be once it has finished sliding. */
  goal = 0;
  onTap: (lon: number, lat: number) => void = () => {};
  /** Which country, if any, a touch here would open. It rises to the finger at once. */
  onPress: (lon: number, lat: number) => string | undefined = () => undefined;
  /** Told how far down the screen the globe reaches, whenever that changes. */
  onEdge: (y: number) => void = () => {};
  /** Called when the globe comes to rest. */
  onRest: () => void = () => {};
  /** A country has come to the middle while the globe turns. */
  onPass: (code: string) => void = () => {};
  private under?: { code?: string; at: number };

  private p: Painter;
  private terrain: Terrain;
  private relief!: Relief;
  private lighting!: Lighting;
  private ready = false;
  private stars: WebGLBuffer;
  /** The picture before it is toned for the screen, and ever smaller copies for the glow round bright things. */
  private stack: Tex[] = [];
  private scout?: Tex;
  private drawn: Frame = { w: 0, h: 0, mid: [0, 0], rad: 1 };
  private edge = 0;

  constructor(readonly canvas: HTMLCanvasElement, private lights: () => Light[]) {
    const gl = webgl(canvas, { alpha: false, powerPreference: "high-performance" });
    if (!gl)
      throw new Error("Everywhere I Glow can't draw its globe here. It needs WebGL 2.");
    this.p = new Painter(gl);
    // Programs are made alongside everything else, if they are all asked for first.
    for (const s of Object.values(SHADERS)) if (s !== SHADERS.island) this.p.prepare(s);
    this.terrain = new Terrain(this.p);
    this.stars = this.p.buffer(STARS);
    this.ball.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const under = (at: [number, number]) => {
      const v = this.ball.at(...at);
      return v && spot(v);
    };
    handle(canvas, this.ball, {
      place: (x, y) => [(x - canvas.clientWidth / 2) / this.radius, (this.middle - y) / this.radius],
      wake: () => this.wake(),
      press: (at) => {
        const s = at && under(at), code = s && this.onPress(s.lon, s.lat);
        if (this.ready) this.relief.pressed = code || "";
        return !!code;
      },
      tap: (at) => {
        const s = under(at);
        if (s) this.onTap(s.lon, s.lat);
      },
    });
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }

  /** Makes everything the globe is drawn from, a step at a time so the page can show how far along it is. */
  async load(progress: (share: number) => void) {
    let last = performance.now();
    const next = async () => {
      if (performance.now() - last < 80) return;
      await new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));
      last = performance.now();
    };
    for (const share of this.terrain.make()) {
      progress(share);
      await next();
    }
    this.relief = new Relief(this.p, this.terrain);
    this.lighting = new Lighting(this.p, this.terrain, this.lights);
    this.lighting.update();
    progress(0.9);
    await next();
    // Drawn once as if moving, so every program is ready before the first touch.
    this.ready = this.moving = true;
    this.relief.update(this.view, 0);
    this.paint();
    this.moving = false;
    this.p.settle();
    progress(1);
    this.redraw();
  }

  // Where things are
  /** How big the whole globe is on the page. */
  private get radius() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    // On a wide screen the gaps to the count and the plus grow with the globe. A very short window has no room for them, so there it runs behind both.
    return Math.min(w / 2.57, Math.max((h / 2 - TAKEN) / SKY, h / 4));
  }
  private get middle() { return this.canvas.clientHeight * (MIDDLE - this.up); }
  private get view(): View {
    const r = this.radius * this.ball.zoom;
    return { axes: this.ball.axes, zoom: this.ball.zoom, left: this.canvas.clientWidth / 2 / r, bottom: -(this.canvas.clientHeight - this.middle) / r, top: this.middle / r };
  }
  /** Where a place is on screen with the globe moved up by some share, how many pixels a radian covers there, and whether it faces us. */
  where(lon: number, lat: number, up = this.up) {
    const v = this.ball.toScreen(toward({ lon, lat })), r = this.radius * this.ball.zoom;
    return { x: this.canvas.clientWidth / 2 + v[0] * r, y: this.canvas.clientHeight * (MIDDLE - up) - v[1] * r, r, front: v[2] > 0.25 };
  }
  /** The country at a spot, tiny ones first. */
  country(lon: number, lat: number) {
    const tiny = [...TINY.values()].map((t) => ({ code: t.code, d: km(lat, lon, t.lat, t.lon) })).filter((t) => t.d < 45).sort((a, b) => a.d - b.d)[0];
    return tiny?.code ?? [...coast].find(([code, shape]) => {
      const [[w, s], [e, n]] = this.bounds(code);
      return lat >= s && lat <= n && (w <= e ? lon >= w && lon <= e : lon >= w || lon <= e) && geoContains(shape, [lon, lat]);
    })?.[0];
  }
  private boxes = new Map<string, [[number, number], [number, number]]>();
  private bounds(code: string) {
    const box = this.boxes.get(code) ?? geoBounds(coast.get(code));
    this.boxes.set(code, box);
    return box;
  }

  // Movement
  private moving = false;
  /** Whether anything but the glitter is moving. */
  get busy() { return this.moving; }
  private frame = 0;
  private clock = 0;
  private stirred = 0;
  private acts = new Set<(now: number) => boolean>();
  private flight = 0;
  private slides = 0;
  /** Slow movement nobody asked for is drawn at sixty frames a second at most, to spare the battery. */
  private lazy = false;
  /** Where we were before roaming, then while on the way back there. */
  private left: Look | null = null;
  private heading: Look | null = null;
  /** Where the sun is round from the front, then how far the light in the shadows, the air and the sky have come up. */
  private morning: [number, number, number, number] = [DAY, 1, 1, 1];
  /** Light sweeping round the globe: where from, and how far round. */
  private sweeping: [number, number] = [0, 1];

  /** Runs something every frame, 0 to 1 over some milliseconds, until it returns false. */
  private over(ms: number, f: (t: number) => void | false) {
    const length = this.ball.calm ? 1 : ms;
    let from = 0;
    return new Promise<void>((done) => {
      this.acts.add((now) => {
        from ||= now;
        const t = Math.min(1, (now - from) / length), on = f(t) !== false && t < 1;
        if (!on) done();
        return on;
      });
      this.wake();
    });
  }
  slide(up: number, ms = 600) {
    const from = this.up, id = ++this.slides;
    this.goal = up;
    return this.over(ms, (t) => {
      if (id !== this.slides) return false;
      this.up = from + (up - from) * ease(t);
    });
  }
  /** Turns to a place by the shortest way, pulling back a little on long trips. A finger on the globe takes over. */
  fly(to: Look, ms: number) {
    const { ball } = this, was = ball.pose(), zoom = ball.zoom, a = toward(was), b = toward(to), far = angle(a, b), id = ++this.flight, s = Math.sin(far);
    const dip = Math.max(0, far - 0.5) * 0.45 * clamp(Math.log(Math.min(zoom, to.zoom)) + 0.15);
    return this.over(ms * (0.7 + far * 0.35), (t) => {
      if (id !== this.flight || ball.grabbed) return false;
      const e = ease(t), at = s < 1e-4 ? b : a.map((v, i) => (v * Math.sin((1 - e) * far) + b[i] * Math.sin(e * far)) / s), { lon, lat } = spot(at);
      ball.look(lon, lat, Math.max(Math.min(0.8, zoom, to.zoom), Math.exp(Math.log(zoom) * (1 - e) + Math.log(to.zoom) * e - dip * Math.sin(Math.PI * e))), was.roll * (1 - e));
    });
  }
  /** Turns to a place with the whole globe midway between two heights on the page, smaller if it has to be to leave sky at both. */
  between(top: number, bottom: number, at: Omit<Look, "zoom">, ms: number) {
    const zoom = (this.ball.least = Math.min(1, (bottom - top) / 2 / SKY / this.radius));
    void this.slide(MIDDLE - (top + bottom) / 2 / this.canvas.clientHeight, ms);
    return this.fly({ ...at, zoom }, ms);
  }
  /** Back to its usual size, after `between`. */
  whole() {
    this.stop();
    this.ball.least = 1;
    if (!this.ball.grabbed) this.ball.release();
    this.wake();
  }
  /** Stops moving by itself, here. */
  stop() {
    this.flight++;
    this.lazy = false;
    this.left = this.heading = null;
  }
  /** Drifts to a place, turning the way the Earth does: gently away, then ever more slowly. */
  drift(to: Look, ms: number) {
    if (this.ball.calm) return;
    this.stop();
    const id = this.flight, { lon, lat } = this.ball.pose(), zoom = this.ball.zoom, by = ((to.lon - lon + 540) % 360) - 180;
    this.lazy = true;
    void this.over(ms, (t) => {
      if (id !== this.flight) return false;
      const e = 1 - (1 - (t * t * 1.05) / (t + 0.05)) ** 2;
      this.ball.look(lon + by * e, lat + (to.lat - lat) * e, zoom * (to.zoom / zoom) ** (e ** 1.5));
      if (t === 1) this.lazy = false;
    });
  }
  /** Turns like the Earth does, for as long as where we are looking doesn't matter, tilting towards countries been to as they come round. */
  roam() {
    if (this.ball.calm) return;
    const { ball } = this, { lon, lat } = ball.pose(), zoom = ball.zoom, was = this.aim(), along = tilt(this.lights());
    this.stop();
    this.left = was;
    const id = this.flight;
    let from = 0, last = 0, on = lon;
    this.acts.add((now) => {
      if (id !== this.flight) return false;
      if (ball.grabbed) {
        this.stop();
        return false;
      }
      from ||= last ||= now;
      const t = (now - from) / 1000, e = ease(Math.min(1, t / 3));
      on += ((now - last) / 1000) * 4 * Math.min(1, t / 2);
      last = now;
      this.lazy = t > 3;
      ball.look(on, lat + (along(on) - lat) * e, zoom ** (1 - e));
      return true;
    });
    this.wake();
  }
  /** Goes back to where we were before roaming. */
  settle() {
    const to = this.left;
    if (!to) return;
    this.stop();
    this.heading = to;
    void this.fly(to, 900).then(() => { if (this.heading === to) this.heading = null; });
  }
  /** What we are looking at, or on the way back to. */
  aim(): Look { return this.left ?? this.heading ?? { ...this.ball.pose(), zoom: Math.max(1, this.ball.zoom) }; }

  /** Before sunrise, with the sun straight behind the Earth. */
  dark() {
    this.morning = [Math.PI, 0, 0, 0];
    this.redraw();
  }
  /** How far the sun has come round, from behind the Earth at 0 to its place by day at 1. */
  private rise(t: number) {
    this.morning = [Math.PI + (DAY - Math.PI) * smooth(0.04, 1, t), smooth(0.34, 0.97, t), smooth(0.16, 0.78, t), smooth(0, 0.95, t)];
  }
  /** The sun comes round from behind. Hurrying gets it over with, for someone who is already tapping. */
  sunrise(ms: number, hurried: () => boolean) {
    // Already on its way, as there is nothing but an outline to see until it is.
    let t = 0.2, was = 0;
    this.acts.add((now) => {
      t = this.ball.calm ? 1 : Math.min(1, t + ((was ? Math.min(50, now - was) : 0) / ms) * (hurried() ? 7 : 1));
      was = now;
      this.rise(t);
      return t < 1;
    });
    this.wake();
  }

  /** One moment of the sun coming up on a country that is finished: how far it has risen, and how far light has spread. */
  finale(at: Look, day: number, l: Light, wide: number, spread: number) {
    this.stop();
    this.ball.look(at.lon, at.lat, at.zoom);
    this.rise(day);
    if (spread !== this.spread) this.lighting.finish(l, wide, (this.spread = spread));
    this.wake();
  }
  private spread = -1;

  // Light
  /** Call when trips change. */
  relight() {
    if (!this.ready) return;
    this.spread = -1;
    this.lighting.update();
    this.redraw();
  }
  /** The moment a place is lit. */
  bloom(l: Light, first: boolean) {
    return this.over(first ? 1700 : 1200, (t) => this.lighting.bloom(l, first, t));
  }
  /** A light reaches further, from some share of how far it reaches now. */
  grow(l: Light, from: number, ms: number) {
    return this.over(ms, (t) => this.lighting.grow(l, from, t));
  }
  /** A country drops into place: knocked down, then back up to where it stands. */
  thud(code: string) {
    this.relief.thud(code);
    this.wake();
  }
  /** Lights everything up in one turn of the globe. */
  async sweep(ms: number) {
    this.stop();
    const { ball } = this, { lat, lon } = ball.pose(), zoom = ball.zoom, from = (lon + 75) * RAD;
    this.sweeping = [from, 0];
    // Light rises just ahead of the middle, and the globe turns to meet it.
    await this.over(ms, (t) => {
      if (ball.grabbed) return false;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      this.sweeping = [from, e];
      ball.look(lon + 360 * e, lat + (18 - lat) * Math.min(1, e * 3), zoom + (1 - zoom) * Math.min(1, t * 4));
    });
    this.sweeping = [0, 1];
    this.redraw();
  }

  // Drawing
  /** Keeps drawing until everything comes to rest. */
  private wake() {
    if (this.moving) return;
    this.moving = true;
    this.clock = performance.now();
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  }
  private tick = (now: number) => {
    if (this.lazy && now - this.clock < 15) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    const dt = Math.max(0, now - this.clock) / 1000;
    this.clock = now;
    for (const act of [...this.acts]) if (!act(now)) this.acts.delete(act);
    const turning = this.ball.step(dt), rising = this.ready && this.relief.rise(Math.min(dt, 0.05), this.view, this.ball.calm);
    if (turning || rising || this.acts.size) this.stirred = now;
    this.moving = now - this.stirred < 140;
    this.pass(now);
    if (this.moving) {
      this.paint();
      this.frame = requestAnimationFrame(this.tick);
    } else {
      this.sharpen(0);
      this.onRest();
    }
  };
  /** Takes one look a frame, so that a touch never waits for all of them. The last moving picture stays up meanwhile. */
  private sharpen(look: number) {
    this.paint([look]);
    if (look < LOOKS.length - 1) this.frame = requestAnimationFrame(() => this.sharpen(look + 1));
  }
  /** Looks for a new country in the middle, a few times a second. */
  private pass(now: number) {
    if (this.up < -0.5 || this.sweeping[1] < 1 || (this.under && now - this.under.at < 150)) return;
    const { lon, lat } = this.ball.pose(), code = this.country(lon, lat), was = this.under;
    this.under = { code, at: now };
    if (code && was && code !== was.code) this.onPass(code);
  }
  redraw() {
    if (this.moving) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.paint());
  }

  /** Draws a moving picture with one look at each pixel. At rest it takes four, which can be spread over several calls. */
  private paint(looks = [...LOOKS.keys()]) {
    // The glitter mustn't be laid on a picture that is only part drawn.
    clearTimeout(this.lap);
    const { p, canvas, terrain, relief, lighting } = this, { gl } = p, { w, h, scale } = pixels(canvas);
    if (!this.ready || !w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      // Which wipes it, so there is no picture to leave up.
      Object.assign(canvas, { width: w, height: h });
      looks = [...LOOKS.keys()];
    }
    this.fit(w, h);
    const rad = this.radius * this.ball.zoom * scale, mid: [number, number] = [w / 2, h * (1 - MIDDLE + this.up)];
    this.drawn = { w, h, mid, rad };
    const lod = clamp(Math.log2(terrain.high.w / (2 * Math.PI * rad)) + 0.6, 0, 5), raised = relief.peak > 0;
    if (raised) relief.update(this.view, lod);

    const { axes } = this.ball;
    const surface = (scouting: boolean, by: number, scouted: boolean, nudge: readonly [number, number] = [0, 0], share = 1) => {
      const u = p.use(scouting ? SHADERS.scout : SHADERS.main);
      u.tex("high", raised ? relief.high : terrain.high);
      u.tex("tall", raised ? relief.tall : terrain.tall);
      u.tex("base_", terrain.high);
      u.f("lod", lod);
      u.f("peak", relief.peak);
      u.tex("area", lighting.area);
      u.f("blend", BLEND / EARTH);
      u.tex("mine", lighting.countries);
      u.tex("near_", lighting.shore);
      u.tex("ao", terrain.hollows);
      u.tex("ring", terrain.air);
      if (scouted) u.tex("scout", this.scout!);
      u.i("scouted", scouted ? 1 : 0);
      u.f("px", w * by, h * by);
      u.f("mid", mid[0] * by, mid[1] * by);
      u.f("rad", rad * by);
      u.turn("turn", axes);
      u.f("nudge", ...nudge);
      u.f("share", share);
      u.f("morning", ...this.morning);
      u.f("flood", ...lighting.flood);
      u.f("filling", ...lighting.filling);
      u.f("dawn", ...this.sweeping);
      p.fill();
    };
    if (this.moving) {
      p.into(this.scout!);
      surface(true, 0.25, false);
      p.into(this.stack[0]);
      surface(false, 1, true);
    } else {
      p.into(this.stack[0]);
      if (looks[0] === 0) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const i of looks) surface(false, 1, false, LOOKS[i], 1 / LOOKS.length);
      gl.disable(gl.BLEND);
      if (looks.at(-1) !== LOOKS.length - 1) return;
    }

    // The picture's alpha says where the sea glitters, so nothing after the surface may touch it.
    gl.colorMask(true, true, true, false);
    gl.enable(gl.BLEND);
    this.paintStars();
    this.paintLamps();
    gl.colorMask(true, true, true, true);
    this.glow();
    const low = (h - mid[1] + rad * 1.02) / scale;
    if (low !== this.edge) this.onEdge((this.edge = low));
    this.finish();
    if (!this.moving) this.lap = setTimeout(this.idle, 33);
  }

  private fit(w: number, h: number) {
    if (this.stack[0]?.w === w && this.stack[0].h === h) return;
    const { p } = this, { gl } = p;
    p.free(...this.stack, ...(this.scout ? [this.scout] : []));
    this.scout = p.tex(Math.ceil(w / 4), Math.ceil(h / 4), gl.RG16F);
    this.stack = Array.from({ length: 8 }, (_, i) => p.tex(Math.max(2, w >> i), Math.max(2, h >> i), i ? gl.R11F_G11F_B10F : gl.RGBA16F, { edged: true }));
  }

  private paintStars() {
    const { p } = this, { gl } = p, { w, h, mid, rad } = this.drawn, u = p.use(SHADERS.star);
    gl.blendFunc(gl.ONE, gl.ONE);
    u.f("px", w, h);
    u.f("mid", ...mid);
    u.f("rad", rad);
    u.f("day", this.morning[3]);
    u.turn("turn", this.ball.axes);
    p.each(this.stars, 4, STARS.length / 4);
  }

  private paintLamps() {
    const { p, lighting } = this, { gl } = p, { w, h, mid, rad } = this.drawn, [from, round] = this.sweeping;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const l of this.lights()) {
      if (round < 1 && ((((l.lon * RAD - from) / (2 * Math.PI)) % 1) + 1) % 1 > round) continue;
      const v = this.ball.toScreen(toward(l));
      if (v[2] < 0.03 || lighting.waiting(l)) continue;
      const u = p.use(SHADERS.bead), high = 1.028 + 0.02 * this.relief.heightOf(l.country), size = 0.0042 + 0.0016 * l.stay;
      u.f("px", w, h);
      u.f("at", mid[0] + v[0] * rad * high, mid[1] + v[1] * rad * high);
      u.f("r", ((size * (l.id === lighting.pulse.id ? lighting.pulse.bead : 1)) / Math.sqrt(this.ball.zoom)) * rad);
      u.f("dim", clamp((v[2] - 0.1) * 3) ** 2 * this.morning[1] ** 2);
      u.f("rgb", ...(l.faint ? FAINT : LAMP));
      p.fill();
    }
  }

  /** Spreads the picture through its smaller copies and back up, as a lens does. */
  private glow() {
    const { p, stack } = this, { gl } = p;
    gl.disable(gl.BLEND);
    for (let i = 1; i < stack.length; i++) {
      const u = p.use(SHADERS.down);
      p.into(stack[i]);
      u.tex("src", stack[i - 1]);
      p.fill();
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = stack.length - 1; i > 1; i--) {
      const u = p.use(SHADERS.up);
      p.into(stack[i - 1]);
      u.tex("src", stack[i]);
      u.f("w", 0.85);
      p.fill();
    }
    gl.disable(gl.BLEND);
  }

  private lap?: ReturnType<typeof setTimeout>;
  /** Puts the finished picture on screen, with the sea's glitter as it is right now. */
  private finish() {
    const { p } = this, { w, h, mid, rad } = this.drawn;
    p.onto(w, h);
    const u = p.use(SHADERS.final);
    u.tex("src", this.stack[0]);
    u.tex("glow", this.stack[1]);
    u.f("amount", 0.05);
    u.volume("grain", this.terrain.grain);
    u.f("rough", GRAIN);
    u.f("dot_", (w / this.canvas.clientWidth) * 0.55);
    u.f("time", (performance.now() / 1000) % 5000);
    u.f("px", w, h);
    u.f("mid", ...mid);
    u.f("rad", rad);
    u.turn("turn", this.ball.axes);
    p.fill();
  }
  /** Between touches only the glitter moves: thirty times a second, and only while it is in view. */
  private idle = () => {
    if (this.moving || this.ball.calm) return;
    const { w, h, mid, rad } = this.drawn, x = mid[0] + GLITTER.x * rad, y = mid[1] + GLITTER.y * rad, far = GLITTER.reach * rad;
    if (x + far < 0 || y - far > h || y + far < 0 || x - far > w) return;
    requestAnimationFrame(() => {
      if (this.moving) return;
      this.finish();
      this.lap = setTimeout(this.idle, 25);
    });
  };
}
