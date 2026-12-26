// Fetches detailed outlines for places Natural Earth draws with only a few corners, and writes data/small.json.
// Run by hand: bun scripts/small.ts
import { geoArea } from "d3-geo";
import type { Ring } from "../src/outlines";
import { atolls, enlarge, size } from "./atolls";

const PLACES = ("ABW AIA AND ASM BLM BRB COM GGY GIB GRD KNA LCA LIE MCO MLT MNP MSR NIU NRU PCN SGP SHN SMR STP TCA VAT VCT VGB WLF").split(" ");
/** Countries of scattered atolls. */
const ATOLLS = "COK FSM KIR MDV MHL PYF TKL TUV".split(" ");
/** Countries whose islands are too far apart to make out together at their true size. */
const SCATTERED = [...ATOLLS, "MNP", "SHN", "WLF"];
/** Corners and scraps smaller than these shares of the biggest piece are dropped, to match how bigger countries are cut. */
const CORNER = 0.0006, SCRAP = 0.01;

const twice = ([ax, ay]: number[], [bx, by]: number[], [cx, cy]: number[]) => Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay));

/** Drops the corner that matters least until all of them matter. */
function simplify(ring: Ring, least: number): Ring {
  const open = ring.slice(0, -1);
  const weigh = (i: number) => twice(open.at(i - 1)!, open[i], open[(i + 1) % open.length]) / 2;
  const weights = open.map((_, i) => weigh(i));
  while (open.length > 4) {
    let i = 0;
    for (let k = 1; k < weights.length; k++) if (weights[k] < weights[i]) i = k;
    if (weights[i] >= least) break;
    open.splice(i, 1);
    weights.splice(i, 1);
    for (const k of [(i || open.length) - 1, i % open.length]) weights[k] = weigh(k);
  }
  return [...open, open[0]].map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
}

async function outline(code: string) {
  const about = await (await fetch(`https://www.geoboundaries.org/api/current/gbOpen/${code}/ADM0/`)).json();
  // Their simplified outlines are too rough for all but the longest coasts.
  const { features } = await (await fetch(+about.meanVertices < 12000 ? about.gjDownloadURL : about.simplifiedGeometryGeoJSON)).json();
  const islets: Ring[] = features.flatMap(({ geometry: g }: any) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((rings: Ring[]) => rings[0]));
  const islands = ATOLLS.includes(code) ? atolls(islets) : islets.filter((r) => size(r) > Math.max(...islets.map(size)) * SCRAP);
  const outers = SCATTERED.includes(code) ? enlarge(islands) : islands;
  const most = Math.max(...outers.map(size));
  const parts = outers.filter((r) => size(r) > most * SCRAP).sort((a, b) => size(b) - size(a)).map((r) => {
    const cut = simplify(r, most * CORNER);
    // d3 takes the land to be on the right of an outline.
    return [geoArea({ type: "Polygon", coordinates: [cut] } as any) > 2 * Math.PI ? cut.reverse() : cut];
  });
  console.log(code, about.boundaryLicense, "|", about.boundarySource.slice(0, 60), "|", islets.reduce((n, r) => n + r.length, 0), "corners to", parts.flat(2).length);
  return [code, parts] as const;
}

const codes = [...PLACES, ...ATOLLS].sort(), all: (readonly [string, Ring[][]])[] = [];
for (let i = 0; i < codes.length; i += 6) all.push(...(await Promise.all(codes.slice(i, i + 6).map(outline))));
await Bun.write("data/small.json", `{\n${all.map(([code, parts]) => `${JSON.stringify(code)}: ${JSON.stringify(parts)}`).join(",\n")}\n}\n`);
