// PROTOTYPE, build time. Outlines a set distance in from the coast (terraces) and out from it (the shelf under the sea),
// cut with the same straight snips as the coast so the whole globe looks made from one material.
import { contours } from "d3-contour";
type Ring = [number, number][];
const R = Math.PI / 180, KM = 6371;
const vec = (lon: number, lat: number) => [Math.cos(lat * R) * Math.cos(lon * R), Math.cos(lat * R) * Math.sin(lon * R), Math.sin(lat * R)];
/** Let a ring run on past 180 degrees instead of jumping back, and take one that circles a pole down to it. */
function unwrap(r: Ring): Ring {
  const out: Ring = [[...r[0]]]; for (let i = 1; i < r.length; i++) { let x = r[i][0]; const was = out[i - 1][0]; while (x - was > 180) x -= 360; while (x - was < -180) x += 360; out.push([x, r[i][1]]); }
  const end = out[out.length - 1][0]; if (Math.abs(end - out[0][0]) > 180) { const pole = out[0][1] < 0 ? -90 : 90; out.push([end, pole], [out[0][0], pole], [...out[0]]); }
  return out;
}
/** Which cells of a w by h world grid are land, by crossing counts along each row. Rings inside others are holes. */
function fill(rings: Ring[], w: number, h: number) {
  const out = new Uint8Array(w * h);
  for (const r of rings) for (let y = 0; y < h; y++) {
    const lat = 90 - ((y + 0.5) / h) * 180, xs: number[] = [];
    for (let i = 1; i < r.length; i++) { const [a, b] = r[i - 1], [c, d] = r[i]; if (b > lat !== d > lat) xs.push(((a + ((lat - b) / (d - b)) * (c - a) + 180) / 360) * w - 0.5); }
    xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i]); x < xs[i + 1]; x++) out[y * w + (((x % w) + w) % w)] ^= 1;
  }
  return out;
}
/** Drop the least important corner, again and again, until every corner left matters. */
function snip(ring: Ring, min: number): Ring {
  const p = ring.slice(0, -1), k = Math.max(0.15, Math.cos((p.reduce((n, q) => n + q[1], 0) / p.length) * R));
  const area = (i: number) => { const n = p.length, [a, b] = p[(i + n - 1) % n], [c, d] = p[i], [e, f] = p[(i + 1) % n]; return Math.abs((a - e) * (d - b) - (a - c) * (f - b)) * k * 0.5; };
  for (;;) { let at = -1, low = min; for (let i = 0; i < p.length; i++) if (Math.abs(p[i][0]) < 179.7 && Math.abs(p[i][1]) < 89) { const v = area(i); if (v < low) { low = v; at = i; } } if (at < 0 || p.length <= 4) break; p.splice(at, 1); }
  return [...p, p[0]];
}
const size = (r: Ring) => { let s = 0; for (let i = 1; i < r.length; i++) s += (r[i][0] - r[i - 1][0]) * (Math.sin(r[i][1] * R) + Math.sin(r[i - 1][1] * R)); return (Math.abs(s) / 2) * R * KM * KM; };
export function terraces(outlines: Ring[], inland: number[], shelf: number) {
  const land = outlines.map(unwrap);
  const coast: number[][] = [];
  for (const r of land) for (let i = 1; i < r.length; i++) {
    const [a, b] = r[i - 1], [c, d] = r[i]; if (Math.abs(a - c) > 180 || Math.min(b, d) < -89.5) continue;
    const n = Math.max(1, Math.ceil(Math.hypot((c - a) * Math.cos(b * R), d - b) / 0.25)); for (let k = 0; k < n; k++) coast.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n]);
  }
  const trace = (v: Float32Array, w: number, h: number, level: number, small: number, min: number) =>
    contours().size([w, h]).contour(Array.from(v), level).coordinates.flatMap((poly) => poly as Ring[]).map((r) => r.map(([x, y]) => [+((x / w) * 360 - 180).toFixed(2), +(90 - (y / h) * 180).toFixed(2)] as [number, number])).filter((r) => size(r) > small).map((r) => snip(r, min).map(([x, y]) => [x < -179.6 ? -181 : x > 179.6 ? 181 : x, y] as [number, number]));
  // Inland: distance from every land cell to the nearest bit of coast.
  let w = 720, h = 360; const on = fill(land, w, h), far = new Float32Array(w * h), dirs = new Float32Array(coast.flatMap(([x, y]) => vec(x, y)));
  for (let i = 0; i < w * h; i++) if (on[i]) { const [a, b, c] = vec((((i % w) + 0.5) / w) * 360 - 180, 90 - ((Math.floor(i / w) + 0.5) / h) * 180); let best = -1; for (let k = 0; k < dirs.length; k += 3) { const q = a * dirs[k] + b * dirs[k + 1] + c * dirs[k + 2]; if (q > best) best = q; } far[i] = Math.acos(Math.min(1, best)) * KM; }
  const levels = inland.map((km, i) => trace(far, w, h, km, i ? 300000 : 220000, 0.9 + 0.8 * i));
  // Out to sea: how close each cell is to land, only looked at near coasts.
  w = 1440; h = 720; const near = new Float32Array(w * h), sea = fill(land, w, h), reach = shelf * 1.8;
  for (const [lon, lat] of coast) { const q = vec(lon, lat), dy = Math.ceil(reach / KM / R * 4), y0 = Math.floor((90 - lat) * 4), x0 = Math.floor((lon + 540) * 4), dx = Math.min(w / 2, Math.ceil(dy / Math.max(0.05, Math.cos((Math.abs(lat) + dy / 4) * R))));
    for (let y = Math.max(0, y0 - dy); y <= Math.min(h - 1, y0 + dy); y++) for (let x = x0 - dx; x <= x0 + dx; x++) { const i = y * w + (x % w), v = vec(((x + 0.5) / 4) - 540, 90 - (y + 0.5) / 4), d = Math.acos(Math.min(1, v[0] * q[0] + v[1] * q[1] + v[2] * q[2])) * KM; near[i] = Math.max(near[i], 1 - d / reach); } }
  for (let i = 0; i < w * h; i++) if (sea[i]) near[i] = 1;
  return { levels, shelf: trace(near, w, h, 1 - shelf / reach, 0, 0.45) };
}
