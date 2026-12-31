import { geoEquirectangular, geoPath } from "d3-geo";
import { TINY, disc, drawn, drawnAs, far, land, middleOf, owner, type Ring } from "../outlines";
import { grain, type Painter, type Tex } from "./painter";
import { SHADERS } from "./shaders";
import { angle, dot, spot, toward, unit, type V3 } from "./vector";

/** The size of the maps that light is laid out on. */
export const SHEET = { w: 4096, h: 2048 };

/** What a raised country needs to know about its shape: a sparse outline as directions, its middle, and how far it reaches from there. */
export type Outline = {
  code: string; rim: Float32Array; middle: V3; wide: number;
  /** The countries that a small or enclosed one would be lost among if it were lower. */
  among: string[];
};

/** What there is to know about the Earth before anyone goes anywhere. It never changes once made. */
export class Terrain {
  /** Where there is land, a little blurred. */
  land!: Tex;
  /** The atmosphere, as a ring: angle across, distance from the middle up. */
  air!: Tex;
  grain!: WebGLTexture;
  countries: Outline[] = [];
  private numbers = new Map<string, number>();
  private paths = new Map<string, Path2D>();

  constructor(private p: Painter) {}

  /** The number a country goes by in shaders, or 0. */
  number(code: string) { return this.numbers.get(code) ?? 0; }

  /** Country outlines as paths on the full map. */
  path(code: string) {
    let p = this.paths.get(code);
    if (!p) this.paths.set(code, (p = new Path2D(drawnAs(code).map((g) => this.flat(g) ?? "").join(""))));
    return p;
  }
  readonly flat = geoPath(geoEquirectangular().scale(SHEET.w / (2 * Math.PI)).translate([SHEET.w / 2, SHEET.h / 2]).precision(0.1));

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
    const { p } = this, { gl } = p, { w, h } = SHEET;
    const cut = p.tex(w, h, gl.R8), spare = p.tex(w, h, gl.R16F), sheet = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = sheet.getContext("2d")!;
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#fff";
    x.fill(new Path2D(this.flat(land) ?? ""));
    p.paste(cut, 0, 0, gl.RED, sheet);
    this.soften(cut, spare, (this.land = p.tex(w, h, gl.R16F)), 9);
    yield 0.3;

    const raw = p.tex(1024, 256, gl.RGBA16F);
    this.air = p.tex(1024, 256, gl.RGBA16F);
    let u = p.use(SHADERS.air);
    p.into(raw);
    u.f("sun", ...unit([-0.36, 0.4, -0.84]));
    p.fill();
    u = p.use(SHADERS.ink);
    p.into(this.air);
    u.tex("src", raw);
    p.fill();
    this.grain = grain(gl);
    p.free(cut, spare, raw);
    yield 0.5;

    // Shaders hold a height for each of 256 countries, and the last number is for land that is nobody's.
    for (const code of drawn.slice(0, 254)) this.numbers.set(code, this.countries.push(measure(code)));
    yield 1;
  }
}

function measure(code: string): Outline {
  const outers: Ring[] = drawnAs(code).flatMap((g) => {
    const geometry = g.geometry ?? g;
    return (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates).map((rings: Ring[]) => rings[0]);
  });
  const rim = outers.flatMap(sparse), [lon, lat] = middleOf(code), middle = toward({ lon, lat });
  return { code, rim: new Float32Array(rim.flat()), middle, wide: rim.reduce((far, v) => Math.max(far, angle(middle, v)), 0), among: among(code, rim, middle) };
}
/** Who is all round a country, if it is tiny and inland or lies wholly inside another. */
function among(code: string, rim: V3[], middle: V3) {
  const tiny = TINY.get(code), all = new Set<string>();
  if (tiny && !tiny.inland) return [];
  const round = tiny ? disc(tiny).coordinates[0].map(([lon, lat]: [number, number]) => toward({ lon, lat })) as V3[] : rim.map((v) => unit(v.map((q, i) => q + (q - middle[i]) * 0.1) as V3));
  for (const v of round) {
    const { lon, lat } = spot(v), by = owner(lon, lat, far(), code);
    if (by) all.add(by);
    else if (!tiny) return [];
    if (!tiny && all.size > 1) return [];
  }
  return [...all];
}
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
