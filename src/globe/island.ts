import { geoArea, geoAzimuthalEqualArea, geoCentroid, geoPath, type GeoProjection } from "d3-geo";
import { STAYS, makesBeen, type Light } from "../light";
import { blendOf, reachOf } from "../reach";
import { whole } from "../share";
import { ashore, closest, inView, partsOf, polygon, type Ring } from "../outlines";
import { LAYERS } from "../uplands";
import { GRAIN } from "./globe";
import { LOOKS, Painter, grain, pixels, webgl, type Tex } from "./painter";
import { LAMPS, SHADERS, TILT, WIDE } from "./shaders";
import { EARTH, angle, toward } from "./vector";

/** The size of the square each country is cut out of. */
const N = 1024;
/** High ground reads as ranges in a continent-sized country, but only as odd steps in a smaller one. In km². */
const RANGES = 2.5e6;
/** How far the land's top stands above the middle of the island. */
const TOP = 0.09;

/** One light being chosen or lit, as a share of its own size, and how far a new country's colour, or the last of its light, has spread from it. */
export type Pulse = { id: string; reach: number; bead: number; flood: number; fresh: boolean };
export const STILL: Pulse = { id: "", reach: 1, bead: 1, flood: 0, fresh: false };

/** How far from land a tap still counts, in pixels. */
const FINGERTIP = 14;
type Point = [number, number];
const sheet = () => {
  const c = Object.assign(document.createElement("canvas"), { width: N, height: N }), x = c.getContext("2d")!;
  x.fillRect(0, 0, N, N);
  return { c, x };
};
const blurred = (from: HTMLCanvasElement, by: number) => {
  const { c, x } = sheet();
  x.filter = `blur(${by}px)`;
  x.drawImage(from, 0, 0);
  return c;
};

/** One country cut out of the globe as a floating island. */
export class Island {
  code = "";
  /** The middle of the land on show. */
  middle: Point = [0, 0];
  /** How it is turned and moved, in radians and in shares of its own size. */
  yaw = 0;
  bob = 0;
  size = 1;
  /** Moving, so each pixel is looked at once instead of four times. */
  busy = false;
  pulse = STILL;
  private p: Painter;
  private maps: Tex[];
  private grain: WebGLTexture;
  private frame = 0;
  /** Where the looks at a pixel are added up. */
  private sum?: Tex;
  /** Whether what is on screen was drawn while moving. */
  private rushed = false;
  private projection!: GeoProjection;
  /** The land as cut, for telling what is under a finger. */
  private land!: CanvasRenderingContext2D;

  constructor(readonly canvas: HTMLCanvasElement, private lights: () => Light[]) {
    const gl = webgl(canvas, { alpha: true, premultipliedAlpha: true })!;
    this.p = new Painter(gl);
    this.p.prepare(SHADERS.island);
    this.maps = [0, 1, 2].map(() => this.p.tex(N, N, gl.RGBA8, { edged: true }));
    this.grain = grain(gl);
    new ResizeObserver(() => this.redraw()).observe(canvas);
  }

  /** Puts it back as it rests. */
  still() {
    Object.assign(this, { yaw: 0, bob: 0, size: 1, busy: false, pulse: STILL });
    this.redraw();
  }

  /** Cuts a country out. Far-flung scraps are left behind unless something there is lit. */
  show(code: string) {
    this.code = code;
    const parts = partsOf(closest(code)), kept = inView(parts, 0.01);
    const near: any = { type: "MultiPolygon", coordinates: kept };
    const lit = { type: "MultiPoint", coordinates: this.lights().filter((l) => l.country === code).map((l) => ashore(code, [l.lon, l.lat])) };
    this.middle = geoCentroid(near);
    const edge = (N * (1 - 1 / WIDE)) / 2, [lon, lat] = this.middle;
    this.projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).clipAngle(100).precision(0.05)
      .fitExtent([[edge, edge], [N - edge, N - edge]], { type: "GeometryCollection", geometries: [near, lit] } as any);

    const land = sheet(), draw = geoPath(this.projection, land.x);
    land.x.fillStyle = "#fff";
    land.x.beginPath();
    for (const r of parts) {
      const [[x0, y0], [x1, y1]] = draw.bounds(polygon(r));
      if (kept.includes(r) || (Math.min(x0, y0) > 30 && Math.max(x1, y1) < N - 30)) draw(polygon(r));
    }
    land.x.fill();
    this.land = land.x;
    const high = sheet();
    if (geoArea(near) * EARTH ** 2 > RANGES) LAYERS.forEach((layer, i) => {
      high.x.fillStyle = `rgb(${(255 * (i + 1)) / LAYERS.length},0,0)`;
      high.x.fill(this.ranges(layer));
    });
    const { gl } = this.p;
    [blurred(land.c, 1.6), blurred(high.c, 1.6), blurred(land.c, 26)].forEach((c, i) => this.p.paste(this.maps[i], 0, 0, gl.RGBA, c));
    this.redraw();
  }
  private ranges(layer: Ring[]) {
    const path = new Path2D(), here = toward({ lon: this.middle[0], lat: this.middle[1] });
    for (const ring of layer) {
      const polar = ring.some(([, lat]) => Math.abs(lat) > 84);
      // A ring that goes round the back would be drawn inside out.
      if ((polar && this.code !== "ATA") || ring.some(([lon, lat]) => angle(toward({ lon, lat }), here) > 1.47)) continue;
      ring.forEach(([lon, lat], i) => {
        const [x, y] = this.projection([lon, Math.max(-90, lat)])!;
        if (i) path.lineTo(x, y);
        else path.moveTo(x, y);
      });
      path.closePath();
    }
    return path;
  }

  /** How many pixels a radian of the Earth covers. */
  get span() { return this.scale * this.unit; }
  /** Pixels to the edge of the land. */
  private get unit() { return this.size * Math.min(this.canvas.clientWidth * 0.43, this.canvas.clientHeight * 0.5); }
  /** The size of a radian, where 1 is the edge of the land. */
  private get scale() { return (this.projection.scale() / (N / 2)) * WIDE; }
  private flat(at: Point): Point {
    const [x, y] = this.projection(at)!;
    return [((2 * x) / N - 1) * WIDE, (1 - (2 * y) / N) * WIDE];
  }

  /** Where a place is on the canvas. */
  place({ lon, lat }: { lon: number; lat: number }): Point {
    const [x, y] = this.flat(ashore(this.code, [lon, lat])), c = Math.cos(this.yaw), s = Math.sin(this.yaw), u = this.unit;
    const across = x * c + y * s, back = -x * s + y * c;
    return [this.canvas.clientWidth / 2 + across * u, this.canvas.clientHeight / 2 - (this.bob + back * Math.cos(TILT) + TOP * Math.sin(TILT)) * u];
  }
  /** Whether a place is in the picture. */
  has({ lon, lat }: { lon: number; lat: number }) {
    const [x, y] = this.flat(ashore(this.code, [lon, lat]));
    return Math.max(Math.abs(x), Math.abs(y)) < 1.1;
  }
  /** The spot under a point on the canvas, if it is on the land or within a fingertip of it. */
  at(px: number, py: number): Point | null {
    const u = this.unit, c = Math.cos(this.yaw), s = Math.sin(this.yaw), across = (px - this.canvas.clientWidth / 2) / u;
    const back = ((this.canvas.clientHeight / 2 - py) / u - this.bob - TOP * Math.sin(TILT)) / Math.cos(TILT);
    const x = ((across * c - back * s) / WIDE + 1) * (N / 2), y = (1 - (across * s + back * c) / WIDE) * (N / 2);
    const slack = Math.round((FINGERTIP / u / WIDE) * (N / 2)), wide = slack * 2 + 1, near = this.land.getImageData(Math.round(x) - slack, Math.round(y) - slack, wide, wide).data;
    return near.some((v, i) => i % 4 === 0 && v > 127) ? this.projection.invert!([x, y]) : null;
  }

  redraw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      const settling = this.rushed && !this.busy;
      this.paint(this.busy || settling);
      if (settling) this.sharpen(0);
    });
  }
  /** Takes one more look a frame, leaving what is on screen up until they are all in. */
  private sharpen(look: number) {
    this.frame = requestAnimationFrame(() => {
      // It may have had to take them all at once, and any more would make it too bright.
      const last = this.paint(false, [look]);
      if (last < LOOKS.length - 1) this.sharpen(last + 1);
    });
  }
  /** Draws it with one look at each pixel if there is no time for more. Otherwise it takes four, which can be spread over several calls. Returns the last one it took. */
  private paint(rush: boolean, looks = [...LOOKS.keys()]): number {
    const { p, canvas, pulse } = this, { gl } = p, { w, h, scale: dpr } = pixels(canvas);
    const last = LOOKS.length - 1;
    if (!this.code || !w || !h) return last;
    if (canvas.width !== w || canvas.height !== h) {
      // Which wipes it, so there is no picture to leave up.
      Object.assign(canvas, { width: w, height: h });
      looks = [...LOOKS.keys()];
    }
    this.rushed = rush;
    if (!rush && (this.sum?.w !== w || this.sum.h !== h)) {
      if (this.sum) p.free(this.sum);
      this.sum = p.tex(w, h, gl.RGBA16F, { edged: true });
      looks = [...LOOKS.keys()];
    }
    // The longest stays matter most, should there be more than it can show, after the one that is changing.
    const lights = this.lights().filter((l) => l.country === this.code).sort((a, b) => +(b.id === pulse.id) - +(a.id === pulse.id) || b.stay - a.stay).slice(0, LAMPS);
    const own = lights.find((l) => l.id === pulse.id), unit = this.unit * dpr, been = lights.some((l) => makesBeen(l) && !(pulse.fresh && l === own));
    const all = this.lights(), full = whole(this.code, all), before = own ? whole(this.code, all.filter((l) => l !== own)) : full;
    if (rush) p.onto(w, h);
    else p.into(this.sum!);
    if (rush || looks[0] === 0) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    const u = p.use(SHADERS.island);
    ["land", "high", "wide"].forEach((n, i) => u.tex(n, this.maps[i]));
    u.volume("grain", this.grain);
    u.f("rough", GRAIN);
    u.f("dot_", 0.55 * dpr);
    u.f("px", w, h);
    u.f("mid", w / 2, h / 2 + this.bob * unit);
    u.f("unit", unit);
    u.f("yaw", this.yaw);
    u.f("blend", (blendOf(this.code) / EARTH) * this.scale);
    u.i("visited", been ? 1 : 0);
    // 2 while the last of the country is still filling in.
    u.i("whole", before ? 1 : full ? 2 : 0);
    u.i("count", lights.length);
    u.f("flood", ...(own ? this.flat([own.lon, own.lat]) : [0, 0]), pulse.flood || -1);
    const lamps = new Float32Array(LAMPS * 4), beads = new Float32Array(LAMPS * 4);
    lights.forEach((l, i) => {
      const reach = (reachOf(l) / EARTH) * this.scale * (l === own ? pulse.reach : 1);
      lamps.set([...this.flat(ashore(this.code, [l.lon, l.lat])), reach, l.faint ? 1 : 0], i * 4);
      beads.set([l === own ? pulse.bead : 1, STAYS[l.stay].heat], i * 4);
    });
    u.four("lamp", lamps);
    u.four("bead_", beads);
    if (rush) {
      u.f("nudge", 0, 0);
      u.f("share", 1);
      p.fill();
      return last;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const i of looks) {
      u.f("nudge", ...LOOKS[i]);
      u.f("share", 1 / LOOKS.length);
      p.fill();
    }
    gl.disable(gl.BLEND);
    if (looks.at(-1) !== last) return looks.at(-1)!;
    p.onto(w, h);
    p.use(SHADERS.copy).tex("src", this.sum!);
    p.fill();
    return last;
  }
}
