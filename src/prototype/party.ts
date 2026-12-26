// PROTOTYPE, throwaway. What flies when a place is lit: three ideas to choose between (#8).
export const PARTIES = ["Birds", "Lanterns", "Paper"] as const;
export type Party = (typeof PARTIES)[number];
const WARM = ["#fdf0ea", "#ffe3b4", "#ffc893", "#f7b9a4", "#fdf0ea"], DARK = ["#d9b3c4", "#f0b57c", "#e58a86", "#c9688f", "#c3b6e0"], COLD = ["#fdf0ea", "#d6e2ff", "#b9d3ff", "#c3b6e0", "#e2ecff"], DEEP = ["#a9b0e6", "#8ea9ec", "#7f8fd6", "#8672c4", "#9fb4ee"], BITS = ["#ffd18a", "#fdf0ea", "#f39a78", "#e58a94", "#8fd0cf"];
const clamp = (v: number) => Math.max(0, Math.min(1, v)), any = (a: number, b: number) => a + Math.random() * (b - a);
type Draw = (g: CanvasRenderingContext2D, b: number, from: number[], mid: number[]) => void;

/** `fly(b, out, from, mid)` draws the moment `b` seconds after the light bursts at `from`, round an island in the middle at `mid`. */
export function party(behind: HTMLCanvasElement, front: HTMLCanvasElement, kind: Party, cool: boolean, first: boolean) {
  const dpr = Math.min(2, devicePixelRatio), W = innerWidth, H = innerHeight, ink = cool ? COLD : WARM, shade = cool ? DEEP : DARK, gs = [behind, front].map((c) => { c.width = W * dpr; c.height = H * dpr; return c.getContext("2d")!; });
  const birds = (): { at: (b: number, from: number[], mid: number[]) => number[]; draw: Draw }[] => Array.from({ length: first ? 26 : 15 }, (_, i) => {
    // Out of the light, once or twice round the island in a loose ring, then away over a shoulder together.
    const turn = any(-0.5, 0.5) + (i % 3) * 2.1, wide = any(0.36, 0.56) * W, high = any(-0.16, 0.1) * W, pace = any(2.2, 2.9), go = any(1.9, 2.5), beat = any(15, 20), size = any(8, 14), late = any(0, 0.25), c = i % 5, off = any(0, 7);
    const ring = (b: number, from: number[], mid: number[]) => { const e = 1 - (1 - clamp(b / 0.8)) ** 3, a = turn + pace * b, x = mid[0] + Math.cos(a) * wide, y = mid[1] - 40 + high - b * 26 + Math.sin(a) * wide * 0.3; return [from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e, Math.sin(a)]; };
    const at = (b0: number, from: number[], mid: number[]) => { const b = Math.max(0, b0 - late); if (b < go) return ring(b, from, mid); const p = ring(go, from, mid), q = ring(go - 0.02, from, mid), t = b - go, vx = (p[0] - q[0]) / 0.02, vy = (p[1] - q[1]) / 0.02, k = 1 - Math.exp(-1.6 * t); return [p[0] + (vx / 1.6) * k + 210 * t * t, p[1] + (vy / 1.6) * k - 300 * t * t, p[2] + t]; };
    return { at, draw: (g, b, from, mid) => {
      if (b < late) return; const [x, y, z] = at(b, from, mid), [x1, y1] = at(b + 0.03, from, mid), dx = x1 - x, dy = y1 - y, s = size * (1 + 0.32 * Math.min(1, z)) * clamp((b - late) * 5), flap = Math.sin(b * beat + off), glide = 0.35 + 0.65 * clamp(0.5 + 0.8 * Math.sin(b * 2.3 + off)), w = flap * glide;
      g.translate(x, y); g.scale(dx < 0 ? -s : s, s); g.rotate(Math.atan2(dy, Math.abs(dx)) * 0.7); const tri = (fill: string, ...p: number[]) => { g.fillStyle = fill; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
      tri(shade[c], 0.35, -0.05, -0.3, 0, -0.35 - 0.1 * w, -1.25 * w - 0.12, 0.1, -0.7 * w); tri(ink[c], 1, -0.12, 0.45, -0.16, -0.5, 0.02, -1.05, -0.14, -0.9, 0.12, -0.2, 0.2, 0.55, 0.08); tri(ink[c], 0.42, 0, -0.32, 0.08, -0.62 - 0.12 * w, -1.45 * w + 0.1, 0.02, -0.8 * w + 0.06);
    } };
  });
  const lanterns = () => Array.from({ length: first ? 30 : 18 }, (_, i) => {
    // Paper lanterns let go one after another. They shrink as they climb, and end up among the stars.
    const late = i ? any(0, 0.9) : 0, x1 = any(0.04, 0.96) * W, y1 = any(0.03, 0.3) * H, size = any(13, 21), sway = any(0, 7), slow = any(2.1, 3);
    return { at: (b: number) => [0, 0, b - 0.3], draw: ((g, b0, from) => {
      const b = b0 - late; if (b <= 0) return; const t = clamp(b / slow), e = 1 - (1 - t) ** 2.2, x = from[0] + (x1 - from[0]) * e + Math.sin(b * 1.9 + sway) * 9 * (1 - t), y = from[1] + (y1 - from[1]) * e, s = size * (1 - 0.9 * e ** 1.6) * clamp(b * 4); g.translate(x, y);
      if (s < 3) { const r = 1.5 + Math.sin(b0 * 5 + sway) * 0.5; g.fillStyle = cool ? "#e2ecff" : "#fff0cf"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); return; }
      g.rotate(Math.sin(b * 1.9 + sway) * 0.09); g.scale(s, s); const part = (fill: string, d: number[]) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < d.length; i += 2) g.lineTo(d[i], d[i + 1]); g.fill(); };
      part(cool ? "#8ea9ec" : "#f0885f", [-0.5, -0.9, 0.5, -0.9, 0.72, -0.5, 0.56, 0.72, -0.56, 0.72, -0.72, -0.5]); part(cool ? "#b9d3ff" : "#ffb878", [-0.5, -0.9, 0.12, -0.9, 0.2, -0.5, 0.14, 0.72, -0.56, 0.72, -0.72, -0.5]); part(cool ? "#f4f8ff" : "#fff0cf", [-0.34, 0.72, -0.3, 0.2, -0.05, -0.12, 0.24, 0.2, 0.32, 0.72]); part(cool ? "#5f6fc0" : "#a13e6e", [-0.56, 0.72, 0.56, 0.72, 0.5, 0.86, -0.5, 0.86]);
    }) as Draw };
  });
  const bits = () => Array.from({ length: first ? 110 : 60 }, (_, i) => {
    const a = -Math.PI / 2 + any(-1.15, 1.15), v = any(380, 1000), s = any(5, 13), r = any(0, 7), w = any(-4.5, 4.5), f = any(0, 7), q = any(0.5, 1.3);
    return { at: () => [0, 0, 1], draw: ((g, b, from) => { const d = (1 - Math.exp(-2.6 * b)) / 2.6; g.translate(from[0] + Math.cos(a) * v * d + Math.sin(b * 3 * q + f) * 14 * clamp(b), from[1] + Math.sin(a) * v * d + 95 * q * b * b); g.rotate(r + w * d * 2); g.scale(s, s * Math.cos(b * 7 * q + f)); g.fillStyle = (cool ? COLD : BITS)[i % 5]; g.beginPath(); g.moveTo(-1, -0.55); g.lineTo(0.8, -0.7); g.lineTo(1, 0.5); g.lineTo(-0.7, 0.6); g.fill(); }) as Draw };
  });
  const all = kind === "Birds" ? birds() : kind === "Lanterns" ? lanterns() : bits();
  return (b: number, out: number, from: number[], mid: number[]) => {
    for (const g of gs) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); } if (b <= 0) return;
    for (const p of all) { const g = gs[p.at(b, from, mid)[2] < 0 ? 0 : 1]; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = Math.min(out, clamp(b * 12)); p.draw(g, b, from, mid); }
  };
}
