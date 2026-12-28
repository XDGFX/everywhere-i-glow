import { geoEquirectangular, geoPath } from "d3-geo";
import { TINY, borders, drawn, drawnAs, land, middleOf, shelves, studs, type Ring } from "../outlines";
import { LAYERS } from "../uplands";
import { grain, type Painter, type Tex } from "./painter";
import { SHADERS } from "./shaders";
import { angle, dot, toward, unit, type V3 } from "./vector";

/** The biggest canvas used for drawing maps, which are made in tiles of this size. */
const SHEET = { w: 4096, h: 2048 };
/** A smaller map of whose land is where, kept for looking up from here rather than from a shader. */
const WHO = { w: 2048, h: 1024 };

/** What a raised country needs to know about its shape: a sparse outline as directions, its middle, and how far it reaches from there. */
export type Outline = { code: string; rim: Float32Array; middle: V3; wide: number };

/** The maps the globe is drawn from. They never change once made. */
export class Terrain {
  /** Heights of everything, stepped like cut paper, with smaller copies. */
  high!: Tex;
  /** The highest thing near each spot, so that empty air can be skipped. */
  tall!: Tex;
  /** How enclosed each spot is, and borders. */
  hollows!: Tex;
  /** The atmosphere, as a ring: angle across, distance from the middle up. */
  air!: Tex;
  grain!: WebGLTexture;
  /** Which two countries are nearest each spot, by number, and how much of each. */
  ids!: Tex;
  countries: Outline[] = [];
  private who!: Uint8Array;
  private sheet = Object.assign(document.createElement("canvas"), { width: SHEET.w, height: SHEET.h });
  private paths = new Map<string, Path2D>();

  constructor(private p: Painter) {}

  /** The number a country goes by in `ids` and in `at`, or 0. */
  number(code: string) { return this.countries.findIndex((c) => c.code === code) + 1; }

  /** Which country, by number, is under a direction. 0 is sea. */
  under(v: ArrayLike<number>) {
    const x = Math.floor((Math.atan2(v[1], v[0]) / (2 * Math.PI) + 0.5) * WHO.w) % WHO.w;
    const y = Math.min(WHO.h - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, v[2]))) / Math.PI + 0.5) * WHO.h));
    return this.who[y * WHO.w + x];
  }
  /** The countries in a box on the map or just outside it, by number. In shares of the map from its bottom left. */
  within(x: number, y: number, wide: number, high: number) {
    const all = new Set<number>(), { who } = this;
    let last = 0;
    for (let j = Math.max(0, Math.floor(y * WHO.h) - 1); j <= Math.min(WHO.h - 1, Math.ceil((y + high) * WHO.h)); j++)
      for (let i = Math.floor(x * WHO.w) - 1; i <= Math.ceil((x + wide) * WHO.w); i++) {
        const id = who[j * WHO.w + ((i + WHO.w) % WHO.w)];
        if (id && id !== last) all.add((last = id));
      }
    return all;
  }

  /** Country outlines as paths on the full map. */
  path(code: string) {
    let p = this.paths.get(code);
    if (!p) {
      const flat = this.flat(this.high.w);
      this.paths.set(code, (p = new Path2D(drawnAs(code).map((g) => flat(g) ?? "").join(""))));
    }
    return p;
  }
  flat(width: number) { return geoPath(geoEquirectangular().scale(width / (2 * Math.PI)).translate([width / 2, width / 4]).precision(0.1)); }

  /** Spreads a map out over some km. */
  soften(from: Tex, spare: Tex, to: Tex, km: number) {
    for (const [src, out, x, y] of [[from, spare, 1, 0], [spare, to, 0, 1]] as const) {
      const u = this.p.use(SHADERS.blur);
      this.p.into(out);
      u.tex("src", src);
      u.f("dir", x, y);
      u.f("km", km);
      this.p.fill();
    }
  }

  /** Makes everything, a step at a time, saying how far along it is from 0 to 1. */
  *make(): Generator<number, void> {
    const { p } = this, { gl } = p, big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= SHEET.w * 2 ? 2 : 1, W = SHEET.w * big, H = SHEET.h * big;
    const cut = p.tex(W, H, gl.R8), spare = p.tex(W, H, gl.R16F);
    const cutOut = (shape: any, stroke = 0, km = 9) => {
      const out = p.tex(W, H, gl.R16F);
      this.chart(cut, shape, stroke);
      this.soften(cut, spare, out, km);
      return out;
    };
    const shore = cutOut(land);
    yield 0.12;
    const line = cutOut(borders, 0.85 * big, 4);
    yield 0.16;
    const stud = cutOut(studs, 0, 6);
    yield 0.2;
    const steps: Tex[] = [];
    for (const layer of [...LAYERS, shelves]) {
      steps.push(cutOut(layer));
      yield 0.2 + steps.length * 0.05;
    }

    this.high = p.tex(W, H, gl.R16F, { mips: 8 });
    let u = p.use(SHADERS.build);
    p.into(this.high);
    u.tex("shore", shore);
    ["in1", "in2", "in3", "shelf"].forEach((n, i) => u.tex(n, steps[i]));
    u.tex("line", line);
    u.tex("stud", stud);
    p.fill();
    gl.bindTexture(gl.TEXTURE_2D, this.high.t);
    gl.generateMipmap(gl.TEXTURE_2D);
    yield 0.42;

    const half = p.tex(WHO.w, H, gl.R16F);
    this.tall = p.tex(WHO.w, WHO.h, gl.R16F);
    for (const [src, out, x, y] of [[this.high, half, 1, 0], [half, this.tall, 0, 1]] as const) {
      u = p.use(SHADERS.tallest);
      p.into(out);
      u.tex("src", src);
      u.f("dir", x, y);
      p.fill();
    }
    this.hollows = p.tex(4096, 2048, gl.RG8);
    u = p.use(SHADERS.ambient);
    p.into(this.hollows);
    u.tex("high", this.high);
    u.f("lod", 1);
    u.tex("line", line);
    p.fill();
    yield 0.46;

    const raw = p.tex(1024, 256, gl.RGBA16F);
    this.air = p.tex(1024, 256, gl.RGBA16F);
    u = p.use(SHADERS.air);
    p.into(raw);
    u.f("sun", ...unit([-0.36, 0.4, -0.84]));
    p.fill();
    u = p.use(SHADERS.ink);
    p.into(this.air);
    u.tex("src", raw);
    p.fill();
    this.grain = grain(gl);
    p.free(cut, spare, shore, line, stud, ...steps, half, raw);
    yield 0.5;
    yield* this.survey();
  }

  /** Draws a shape into a map. Several sets of rings, one inside another, become greys from the outermost and darkest in. */
  private chart(out: Tex, shape: any | Ring[] | Ring[][], stroke: number) {
    const { p } = this, { gl } = p, x = this.sheet.getContext("2d")!, tiles = out.w / SHEET.w;
    const rings = (all: Ring[]) =>
      new Path2D(all.map((r) => `M${r.map(([lon, lat]) => `${((lon + 180) / 360) * out.w},${((90 - lat) / 180) * out.h}`).join("L")}Z`).join(""));
    const nest: Path2D[] = !Array.isArray(shape) ? [new Path2D(this.flat(out.w)(shape) ?? "")]
      : Array.isArray(shape[0][0][0]) ? (shape as Ring[][]).map(rings).reverse() : [rings(shape as Ring[])];
    for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
      this.blank(x, i, j);
      x.strokeStyle = "#fff";
      x.lineWidth = stroke;
      x.lineJoin = "round";
      nest.forEach((path, n) => {
        const grey = Math.round((255 * (n + 1)) / nest.length);
        x.fillStyle = `rgb(${grey},${grey},${grey})`;
        if (stroke) x.stroke(path);
        else x.fill(path);
      });
      p.paste(out, i * SHEET.w, (tiles - 1 - j) * SHEET.h, gl.RED, this.sheet);
    }
  }
  private blank(x: CanvasRenderingContext2D, i: number, j: number) {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = "#000";
    x.fillRect(0, 0, SHEET.w, SHEET.h);
    x.setTransform(1, 0, 0, 1, -i * SHEET.w, -j * SHEET.h);
  }

  /** Numbers every country on the map, and measures each one. */
  private *survey(): Generator<number, void> {
    const { p } = this, { gl } = p, { w: W, h: H } = this.high, x = this.sheet.getContext("2d")!;
    // Numbers are written as colours of 8 bits, and shaders hold a height for each of 256.
    const codes = drawn.slice(0, 254), order = codes.map((code, i) => ({ code, id: i + 1 })).sort((a, b) => +TINY.has(a.code) - +TINY.has(b.code));
    const sheet = p.tex(SHEET.w, SHEET.h, gl.RGBA8, { smooth: false }), raw = p.tex(W, H, gl.R8, { smooth: false }), across = W / SHEET.w, down = H / SHEET.h;
    for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
      this.blank(x, i, j);
      for (const { code, id } of order) {
        x.fillStyle = `rgb(${id},${(id * 89) % 256},${(id * 157) % 256})`;
        x.fill(this.path(code));
      }
      p.paste(sheet, 0, 0, gl.RGBA, this.sheet);
      const u = p.use(SHADERS.sort);
      p.into(raw);
      gl.viewport(i * SHEET.w, H - (j + 1) * SHEET.h, SHEET.w, SHEET.h);
      u.tex("src", sheet);
      p.fill();
      yield 0.5 + (0.2 * (i * down + j + 1)) / (across * down);
    }

    const small = p.tex(WHO.w, WHO.h, gl.RGBA8), px = new Uint8Array(WHO.w * WHO.h * 4);
    let u = p.use(SHADERS.copy);
    p.into(small);
    u.tex("src", raw);
    p.fill();
    gl.readPixels(0, 0, WHO.w, WHO.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    this.who = Uint8Array.from({ length: WHO.w * WHO.h }, (_, i) => px[i * 4]);

    this.ids = p.tex(W, H, gl.RGBA8, { smooth: false });
    u = p.use(SHADERS.pair);
    p.into(this.ids);
    u.tex("src", raw);
    p.fill();
    p.free(small, sheet, raw);
    // Nothing more is drawn on it, and it is big.
    this.sheet.width = this.sheet.height = 0;
    yield 0.74;
    this.countries = codes.map(measure);
    yield 0.8;
  }
}

function measure(code: string): Outline {
  const outers: Ring[] = drawnAs(code).flatMap((g) => {
    const geometry = g.geometry ?? g;
    return (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).map((rings: Ring[]) => rings[0]);
  });
  const rim = outers.flatMap(sparse), middle = toward(centre(code));
  return { code, rim: new Float32Array(rim.flat()), middle, wide: rim.reduce((far, v) => Math.max(far, angle(middle, v)), 0) };
}
const centre = (code: string) => {
  const [lon, lat] = middleOf(code);
  return { lon, lat };
};
/** A ring as directions, without points that crowd together and with more along its long straight sides. */
function sparse(ring: Ring): V3[] {
  const out: V3[] = [];
  let last: V3 | null = null;
  for (const [lon, lat] of ring) {
    const v = toward({ lon, lat });
    if (last) {
      const far = Math.acos(Math.min(1, dot(last, v)));
      if (far < 0.004) continue;
      const n = Math.min(40, Math.ceil(far / 0.02));
      for (let k = 1; k < n; k++) out.push(unit(last.map((q, i) => q + ((v[i] - q) * k) / n) as V3));
    }
    out.push(v);
    last = v;
  }
  return out;
}
