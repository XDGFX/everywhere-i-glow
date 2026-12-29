import { geoArea } from "d3-geo";
import { feature } from "topojson-client";

type Point = [lon: number, lat: number];
/**
 * Land the atlas gives to whoever holds it, and the line to cut it off along, from Natural Earth's disputed areas. The UN
 * treats it as occupied, or as a territory of its own.
 */
export const CEDED: [from: string, to: string, line: Point[]][] = [
  ["MAR", "ESH", [[-13.178, 27.663], [-8.682, 27.661]]],
  // The Golan Heights, up the 1967 line from Jordan to Lebanon.
  ["ISR", "SYR", [
    [35.612, 32.682], [35.607, 32.694], [35.595, 32.707], [35.6, 32.717], [35.634, 32.752], [35.635, 32.769], [35.641, 32.772], [35.636, 32.782],
    [35.635, 32.794], [35.641, 32.821], [35.638, 32.832], [35.641, 32.865], [35.638, 32.875], [35.614, 32.896], [35.602, 32.909], [35.615, 32.921],
    [35.62, 32.984], [35.588, 33.018], [35.621, 33.05], [35.634, 33.052], [35.637, 33.077], [35.656, 33.125], [35.672, 33.15], [35.666, 33.18],
    [35.661, 33.213], [35.66, 33.236], [35.666, 33.247], [35.642, 33.248], [35.627, 33.247], [35.612, 33.24], [35.604, 33.24],
  ]],
];

/** Cuts a country's biggest piece in two along a line, and gives the smaller part a code of its own. Every border stays shared. */
export function cede(topo: any, from: string, to: string, line: Point[]) {
  const shapes = topo.objects.countries.geometries, owner = shapes.find((g: any) => g.id === from);
  const polygons: number[][][] = owner.type === "Polygon" ? [owner.arcs] : owner.arcs;
  const size = (arcs: number[][]) => {
    const a = geoArea(feature(topo, { type: "Polygon", arcs } as any) as any);
    return Math.min(a, 4 * Math.PI - a);
  };
  const whole = polygons.reduce((a, b) => (size(b) > size(a) ? b : a));
  const points = (i: number): Point[] => (i < 0 ? topo.arcs[~i].toReversed() : topo.arcs[i]);
  /** Makes the corner of the outline nearest a point the end of an arc, and returns it. */
  const breakAt = ([lon, lat]: Point): Point => {
    let best = { arc: 0, k: 0, d: Infinity };
    for (const i of whole[0]) topo.arcs[i < 0 ? ~i : i].forEach(([x, y]: Point, k: number) => {
      const d = Math.hypot(x - lon, y - lat);
      if (d < best.d) best = { arc: i < 0 ? ~i : i, k, d };
    });
    if (best.d > 0.05) throw new Error(`${from} has no corner near ${lon}, ${lat}`);
    const { arc, k } = best, all = topo.arcs[arc], corner = all[k];
    if (k > 0 && k < all.length - 1) {
      const rest = topo.arcs.push(all.slice(k)) - 1;
      topo.arcs[arc] = all.slice(0, k + 1);
      const swap = (arcs: any[]) => {
        if (Array.isArray(arcs[0])) return arcs.forEach(swap);
        for (let n = arcs.length; n--; ) if (arcs[n] === arc) arcs.splice(n, 1, arc, rest); else if (arcs[n] === ~arc) arcs.splice(n, 1, ~rest, ~arc);
      };
      for (const g of shapes) if (g.arcs) swap(g.arcs);
    }
    return corner;
  };
  const start = breakAt(line[0]), end = breakAt(line.at(-1)!), ring = whole[0];
  const begins = (p: Point) => ring.findIndex((i) => points(i)[0].join() === p.join());
  const turned = [...ring.slice(begins(start)), ...ring.slice(0, begins(start))], half = turned.findIndex((i) => points(i)[0].join() === end.join());
  const cut = topo.arcs.push([start, ...line.slice(1, -1), end]) - 1;
  const [kept, given] = [[...turned.slice(0, half), ~cut], [...turned.slice(half), cut]].sort((a, b) => size([b]) - size([a]));
  whole[0] = kept;
  shapes.push({ type: "Polygon", id: to, arcs: [given] });
}

/** Turns arcs into plain longitudes and latitudes, so that new ones can be added. */
export function unpackArcs(topo: any) {
  const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
  topo.arcs = topo.arcs.map((arc: Point[]) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
  });
  delete topo.transform;
}

/**
 * Corners the detailed atlas has in the wrong place, and where they belong. It draws the line through Jerusalem 2 km too
 * far west, which puts the whole city in Palestine. These follow the 1949 armistice line, as in OpenStreetMap. Pinned
 * corners stay however simple the outline gets.
 */
const SHIFTED: { from: Point; to: Point; pinned?: true }[] = [
  { from: [35.203, 31.739], to: [35.213, 31.741] },
  { from: [35.207, 31.744], to: [35.224, 31.747] },
  { from: [35.207, 31.766], to: [35.228, 31.765], pinned: true },
  { from: [35.207, 31.783], to: [35.227, 31.783], pinned: true },
  { from: [35.199, 31.795], to: [35.224, 31.797] },
  { from: [35.181, 31.805], to: [35.188, 31.809] },
];
/** Moves those corners, for every country that shares them. */
export function shiftCorners(topo: any) {
  for (const { from, to } of SHIFTED) {
    let moved = false;
    for (const arc of topo.arcs) for (const p of arc) if (Math.hypot(p[0] - from[0], p[1] - from[1]) < 0.001) {
      [p[0], p[1]] = to;
      moved = true;
    }
    if (!moved) throw new Error(`The atlas has no corner at ${from}`);
  }
}
/** Has to be done after the corners are weighed. */
export function pinCorners(topo: any) {
  const pinned = new Set(SHIFTED.filter((s) => s.pinned).map((s) => s.to.join()));
  for (const arc of topo.arcs) for (const p of arc) if (pinned.has(`${p[0]},${p[1]}`)) p[2] = Infinity;
}
