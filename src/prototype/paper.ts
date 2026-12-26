// PROTOTYPE, throwaway. The same fine tooth as the globe's, for the sheets of paper the menus are on.
import { GRAINS } from "./globe";
import { S } from "./kit";

export function paper() {
  const n = 256, dot = 1 / (devicePixelRatio || 1), rough = GRAINS[S.grain] * 0.28, root = document.documentElement.style; if (!rough) return root.setProperty("--tooth", "none");
  const c = Object.assign(document.createElement("canvas"), { width: n, height: n }), x = c.getContext("2d")!, d = x.createImageData(n, n), v = Float32Array.from({ length: n * n }, () => Math.random() - 0.5);
  // Each speck leans on its neighbours a little, so it is about as coarse as the grain on the globe.
  for (let i = 0; i < n * n; i++) { const y = Math.floor(i / n), at = (a: number, b: number) => v[((y + b + n) % n) * n + ((i + a + n) % n)], g = (at(0, 0) + 0.5 * (at(1, 0) + at(0, 1)) + 0.25 * at(1, 1)) * rough; d.data.set(g > 0 ? [255, 236, 240, g * 255] : [20, 8, 50, -g * 2 * 255], i * 4); }
  x.putImageData(d, 0, 0); root.setProperty("--tooth", `url(${c.toDataURL()}) 0 0/${n * dot}px`);
}
