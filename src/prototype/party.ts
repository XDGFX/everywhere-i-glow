// PROTOTYPE, throwaway. The paper birds that fly when a place is lit (#8).
const WARM = ["#fdf0ea", "#ffe3b4", "#ffc893", "#f7b9a4", "#fdf0ea"], DARK = ["#d9b3c4", "#f0b57c", "#e58a86", "#c9688f", "#c3b6e0"], COLD = ["#fdf0ea", "#d6e2ff", "#b9d3ff", "#c3b6e0", "#e2ecff"], DEEP = ["#a9b0e6", "#8ea9ec", "#7f8fd6", "#8672c4", "#9fb4ee"];
const clamp = (v: number) => Math.max(0, Math.min(1, v)), any = (a: number, b: number) => a + Math.random() * (b - a);
type Draw = (g: CanvasRenderingContext2D, b: number, from: number[], mid: number[]) => void;

/** `fly(b, out, from, mid)` draws the moment `b` seconds after the light bursts at `from`, round an island in the middle at `mid`. */
export function party(behind: HTMLCanvasElement, front: HTMLCanvasElement, cool: boolean, first: boolean) {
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
  const all = birds();
  return (b: number, out: number, from: number[], mid: number[]) => {
    for (const g of gs) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); } if (b <= 0) return;
    for (const p of all) { const g = gs[p.at(b, from, mid)[2] < 0 ? 0 : 1]; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = Math.min(out, clamp(b * 12)); p.draw(g, b, from, mid); }
  };
}
