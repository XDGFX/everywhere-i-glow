import { STAYS, TAIL, makesBeen, type Light } from "../light";
import { blendOf, reachOf } from "../reach";
import { completes, whole } from "../share";
import { TINY, coast, drawnAs, partsOf } from "../outlines";
import type { Painter, Tex } from "./painter";
import { SHADERS } from "./shaders";
import { SHEET, type Terrain } from "./terrain";
import { EARTH, RAD, angle, clamp, ease, toward } from "./vector";

/** How wide a line round a country takes its colour over the shore, so it never stops short of it. In spots on the map of countries. */
const OVER = 3;

/** Where light falls. Worked out into maps when trips change, so that each frame just reads them. */
export class Lighting {
  /**
   * Blue for countries with any light, with red if been to and green if wholly lit; dim red for ones only passed through or
   * not remembered; no red for one being coloured in. Colours run out over the sea, but stop where another country starts.
   */
  countries: Tex;
  /** Every light added up at each spot: green for not remembered, alpha for remembered. Blue is alpha by how hot each light burns, and red the land in reach, for the shore. */
  area: Tex;
  /** How near the sea is to light, to pick out its stretch of shelf. */
  shore: Tex;
  /** Where a new country's colour is spreading from, and how far it has got. */
  flood = [0, 0, 0, 0];
  /** Whether the country being coloured in was been before, whether it ends up wholly lit, and whether its light is hidden until the colour gets there. */
  filling = [0, 0, 0];
  /** One light's size while it is being lit, as a share of its own. */
  pulse = { id: "", reach: 1, bead: 1 };
  private fresh = "";
  private blank = true;
  /** The colour of every country with any light. */
  tones = new Map<string, string>();
  /** The same by each country's number. */
  tints: Tex;
  private spare: Tex;

  constructor(private p: Painter, private terrain: Terrain, private lights: () => Light[]) {
    const { gl } = p;
    this.countries = p.tex(SHEET.w, SHEET.h, gl.RGBA8);
    this.tints = p.tex(256, 1, gl.RGBA8, { smooth: false });
    this.area = p.tex(2048, 1024, gl.RGBA16F);
    this.shore = p.tex(1024, 512, gl.R16F);
    this.spare = p.tex(1024, 512, gl.R16F);
  }

  update() {
    const { p, terrain } = this, { gl } = p;
    this.colour();
    p.into(this.area);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const l of this.lights()) {
      const blend = blendOf(l.country) / EARTH, reach = (reachOf(l) / EARTH) * (l.id === this.pulse.id ? this.pulse.reach : 1) + 1e-4;
      const u = p.use(SHADERS.area);
      u.tex("land", terrain.land);
      u.tex("mine", this.countries);
      u.f("pos", ...toward(l));
      u.f("reach", reach);
      u.f("blend", blend);
      u.f("heat", STAYS[l.stay].heat);
      u.i("faint", l.faint ? 1 : 0);
      // A box on the map that holds the whole light, drawn again either side so it can cross the map's edge.
      const far = reach + TAIL * blend, top = Math.abs(l.lat * RAD) + far;
      u.f("box", top > 1.5 ? 0.5 : Math.min(0.5, (far * 1.1) / Math.cos(top) / (2 * Math.PI)), far / Math.PI);
      for (const side of [-1, 0, 1]) {
        u.f("at", l.lon / 360 + 0.5, l.lat / 180 + 0.5, side);
        p.fill();
      }
    }
    // A country that is wholly lit has all its shore picked out.
    const u = p.use(SHADERS.wholly);
    u.tex("mine", this.countries);
    p.fill();
    gl.disable(gl.BLEND);
    terrain.soften(this.area, this.spare, this.shore, 120);
  }

  /** Sets one light growing: it draws in, then blooms, and a new country fills with colour. `t` runs from 0 to 1. */
  bloom(l: Light, first: boolean, t: number) {
    if (t >= 1) {
      this.fresh = "";
      this.pulse = { id: "", reach: 1, bead: 1 };
    } else {
      const full = completes(l, this.lights()), spreads = first || full;
      const drawn = ease(clamp(t / 0.22)), out = clamp((t - 0.22) / 0.78), over = 1 - (1 - out) ** 3 * (1 + 1.4 * out);
      this.fresh = spreads ? l.country : "";
      this.pulse = { id: l.id, reach: out ? 0.25 + 0.75 * over : 1 - 0.75 * drawn, bead: out ? 1 + 2.4 * (1 - out) ** 2 : 1 + 2.4 * drawn };
      this.flood = [...toward(l), spreads ? this.width(l) * 1.05 * (1 - (1 - out) ** 2) : 0];
      this.filling = [first ? 0 : 1, full ? 1 : 0, 0];
    }
    this.update();
  }
  /** Lets one light out to its full reach from some share of it. `t` runs from 0 to 1. */
  grow(l: Light, from: number, t: number) {
    this.pulse = t < 1 ? { id: l.id, reach: from + (1 - from) * ease(t), bead: 1 + 0.5 * Math.sin(Math.PI * t) } : { id: "", reach: 1, bead: 1 };
    this.update();
  }
  /** Lights a finished country from nothing, spreading from one light over some radians. `t` runs from 0 to 1. */
  finish(l: Light, wide: number, t: number) {
    this.fresh = t < 1 ? l.country : "";
    this.flood = [...toward(l), t < 1 ? wide * t : 0];
    this.filling = [0, 1, 1];
    this.update();
  }
  /** Whether the colour being spread has yet to get to a light. */
  waiting(l: Light) { return l.country === this.fresh && this.filling[2] === 1 && angle(toward(l), this.flood.slice(0, 3)) > this.flood[3]; }
  /** How far a country reaches from a light in it. */
  private width(l: Light) {
    const shape = coast.get(l.country), from = toward(l), corners = shape ? partsOf(shape).flatMap((rings) => rings[0].filter((_, i) => i % 3 === 0)) : [];
    return corners.reduce((far, [lon, lat]) => Math.max(far, angle(from, toward({ lon, lat }))), 0.08);
  }

  /** Repaints the countries that changed. */
  private colour() {
    const { p, terrain } = this, { gl } = p, want = new Map<string, string>(), { w: W, h: H } = SHEET;
    for (const l of this.lights()) {
      if (makesBeen(l)) want.set(l.country, "#f0f");
      else if (!want.has(l.country)) want.set(l.country, "#30f");
    }
    for (const [code, tone] of want) if (tone === "#f0f" && whole(code, this.lights())) want.set(code, "#fff");
    if (this.fresh) want.set(this.fresh, "#0ff");
    const changed = [...new Set([...want.keys(), ...this.tones.keys()])].filter((c) => want.get(c) !== this.tones.get(c));
    if (!changed.length && !this.blank) return;
    this.tones = want;
    const [x0, y0, x1, y1] = this.blank || changed.length > 4 ? [0, 0, W, H] : this.box(changed);
    this.blank = false;
    // Discs stay clear of the country round them.
    const inland = [...TINY.values()].filter((t) => t.inland).map((t) => t.code), lit = [...want.keys()];
    const others = terrain.countries.map((c) => c.code).filter((c) => !want.has(c)), order = [...[...lit, ...others].filter((c) => !inland.includes(c)), ...inland];
    const tones = new Uint8Array(1024);
    for (const [code, tone] of want) [1, 2, 3].forEach((i) => (tones[terrain.number(code) * 4 + i - 1] = parseInt(tone[i], 16) * 17));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tints.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, tones);
    const tile = 2048;
    for (let x = x0; x < x1; x += tile) for (let y = y0; y < y1; y += tile) {
      const width = Math.min(tile, x1 - x), height = Math.min(tile, y1 - y);
      const c = Object.assign(document.createElement("canvas"), { width, height }), g = c.getContext("2d")!;
      g.fillStyle = "#000";
      g.fillRect(0, 0, width, height);
      g.translate(-x, -y);
      g.lineWidth = OVER;
      for (const code of lit) {
        g.strokeStyle = want.get(code)!;
        g.stroke(terrain.path(code));
      }
      for (const code of order) {
        g.fillStyle = want.get(code) ?? "#000";
        g.fill(terrain.path(code));
      }
      p.paste(this.countries, x, H - y - height, gl.RGBA, c);
    }
  }
  private box(codes: string[]) {
    const { w: W, h: H } = SHEET, all = codes.flatMap(drawnAs).map((g) => this.terrain.flat.bounds(g));
    return [
      Math.max(0, Math.floor(Math.min(...all.map((b) => b[0][0]))) - 3), Math.max(0, Math.floor(Math.min(...all.map((b) => b[0][1]))) - 3),
      Math.min(W, Math.ceil(Math.max(...all.map((b) => b[1][0]))) + 3), Math.min(H, Math.ceil(Math.max(...all.map((b) => b[1][1]))) + 3),
    ];
  }
}
