import { expect, test } from "bun:test";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";

const page = await Bun.file("dist/index.html").text();
const outlines = JSON.parse(/id="outlines">([\s\S]*?)<\/script>/.exec(page)![1]);
const towns = (await Bun.file("data/towns.tsv").text()).split("\n").map((l) => l.split("\t"));

// The globe is drawn from one outline and each island from the other.
for (const kind of ["coast", "close"]) for (const [name, cc, code] of [["Jerusalem", "IL", "ISR"], ["East Jerusalem", "PS", "PSE"], ["Bethlehem", "PS", "PSE"], ["Simferopol", "UA", "UKR"], ["Katzrin", "SY", "SYR"]])
  test(`${name} stands on its own country's ground in the ${kind} outline`, () => {
    const [, , , lat, lon] = towns.find((t) => t[0] === name && t[1] === cc)!, topo = outlines[kind];
    const under = (feature(topo, topo.objects.countries) as any).features.filter((f: any) => f.geometry && geoContains(f, [+lon, +lat]));
    expect(under.map((f: any) => f.id)).toEqual([code]);
  });
