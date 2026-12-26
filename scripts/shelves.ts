import { contours } from "d3-contour";
import { EARTH, RAD } from "../src/globe/vector";
import type { Ring } from "../src/outlines";

/** Cells to a degree, on the grid that distances from the coast are worked out over. */
const FINE = 4, W = 360 * FINE, H = 180 * FINE;
const toward = (lon: number, lat: number) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

/**
 * The outlines of shelves under the sea, set distances in km out from every coast, nearest first. They are cut with the
 * same straight snips as the coast, simpler the further out, so the whole globe looks made from one material. Small
 * ponds between shelves are filled.
 */
export function shelves(coasts: Ring[], distances: number[]): Ring[][] {
  const land = coasts.map(unwrap), furthest = Math.max(...distances) * 1.15, near = nearness(land, furthest);
  return distances.map((km) => trace(near, 1 - km / furthest, km * 900, km / 160));
}

/** Lets a ring run on past 180 degrees instead of jumping back, and takes one that circles a pole down to it. */
function unwrap(ring: Ring): Ring {
  const out: Ring = [[...ring[0]]];
  for (const [lon, lat] of ring.slice(1)) out.push([lon + 360 * Math.round((out.at(-1)![0] - lon) / 360), lat]);
  const start = out[0], end = out.at(-1)![0];
  if (Math.abs(end - start[0]) > 180) {
    const pole = start[1] < 0 ? -90 : 90;
    out.push([end, pole], [start[0], pole], [...start]);
  }
  return out;
}

/** For each cell, 1 on land, falling to 0 at the furthest distance out to sea. */
function nearness(land: Ring[], furthest: number) {
  const near = Float32Array.from(cover(land)), down = Math.ceil((furthest / EARTH / RAD) * FINE);
  for (const [lon, lat] of points(land)) {
    const from = toward(lon, lat), y0 = Math.floor((90 - lat) * FINE), x0 = Math.floor((lon + 540) * FINE);
    const across = Math.min(W / 2, Math.ceil(down / Math.max(0.05, Math.cos((Math.abs(lat) + down / FINE) * RAD))));
    for (let y = Math.max(0, y0 - down); y <= Math.min(H - 1, y0 + down); y++) for (let x = x0 - across; x <= x0 + across; x++) {
      const v = toward((x + 0.5) / FINE - 540, 90 - (y + 0.5) / FINE), i = y * W + (x % W);
      near[i] = Math.max(near[i], 1 - (Math.acos(Math.min(1, v[0] * from[0] + v[1] * from[1] + v[2] * from[2])) * EARTH) / furthest);
    }
  }
  return near;
}
/** Points along every coast, close enough together that none of the grid is missed. */
function points(land: Ring[]) {
  const out: Ring = [];
  for (const ring of land) for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if (Math.abs(a - c) > 180 || Math.min(b, d) < -89.5) continue;
    const n = Math.max(1, Math.ceil(Math.hypot((c - a) * Math.cos(b * RAD), d - b) * FINE));
    for (let k = 0; k < n; k++) out.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n]);
  }
  return out;
}
/** Which cells are land, by counting crossings along each row. Rings inside others are holes. */
function cover(rings: Ring[]) {
  const out = new Uint8Array(W * H);
  for (const ring of rings) for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5) / FINE, crossings: number[] = [];
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1], [c, d] = ring[i];
      if (b > lat !== d > lat) crossings.push((a + ((lat - b) / (d - b)) * (c - a) + 180) * FINE - 0.5);
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) for (let x = Math.ceil(crossings[i]); x < crossings[i + 1]; x++) out[y * W + (((x % W) + W) % W)] ^= 1;
  }
  return out;
}

function trace(near: Float32Array, level: number, pond: number, corner: number): Ring[] {
  const at = ([x, y]: number[]): Ring[number] => [+(x / FINE - 180).toFixed(2), +(90 - y / FINE).toFixed(2)];
  const rings = contours().size([W, H]).contour(Array.from(near), level).coordinates
    .flatMap((shape) => shape.map((r) => r.map(at)).filter((r, i) => i === 0 || size(r) > pond));
  // Edges of the grid run past the edge of the map, so no gap shows where east meets west.
  return rings.map((r) => snip(r, corner).map(([x, y]) => [Math.abs(x) > 179.6 ? Math.sign(x) * 181 : x, y]));
}
/** Drops the least important corner, again and again, until every corner left matters. */
function snip(ring: Ring, least: number): Ring {
  const p = ring.slice(0, -1), narrow = Math.max(0.15, Math.cos((p.reduce((n, q) => n + q[1], 0) / p.length) * RAD));
  const matters = (i: number) => {
    const [a, b] = p.at(i - 1)!, [c, d] = p[i], [e, f] = p[(i + 1) % p.length];
    return Math.abs((a - e) * (d - b) - (a - c) * (f - b)) * narrow * 0.5;
  };
  while (p.length > 4) {
    let at = -1, low = least;
    p.forEach(([lon, lat], i) => {
      if (Math.abs(lon) >= 179.7 || Math.abs(lat) >= 89) return;
      const v = matters(i);
      if (v < low) [at, low] = [i, v];
    });
    if (at < 0) break;
    p.splice(at, 1);
  }
  return [...p, p[0]];
}
/** In km². */
function size(r: Ring) {
  let s = 0;
  for (let i = 1; i < r.length; i++) s += (r[i][0] - r[i - 1][0]) * (Math.sin(r[i][1] * RAD) + Math.sin(r[i - 1][1] * RAD));
  return (Math.abs(s) / 2) * RAD * EARTH ** 2;
}
