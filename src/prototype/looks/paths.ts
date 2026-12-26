// PROTOTYPE. Country outlines projected flat, for fields.py. Run: bun paths.ts
import atlas from "world-atlas/countries-50m.json"; import { feature } from "topojson-client"; import { geoAzimuthalEqualArea, geoPath } from "d3-geo";
const fs = (feature(atlas as any, (atlas as any).objects.countries) as any).features;
const N = 3000;
const emit = async (name: string, lon: number, lat: number, scale: number, only?: string) => {
  const p = geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(scale).translate([N / 2, N / 2]).clipAngle(only ? 40 : 105).precision(0.3);
  await Bun.write(`out/${name}.json`, JSON.stringify({ n: N, lon, lat, scale, only, shapes: fs.filter((f: any) => !only || f.properties.name === only).map((f: any) => ({ name: f.properties.name, d: geoPath(p)(f) })).filter((x: any) => x.d) }));
};
await emit("globe", 6, 24, N / 2 / (2 * Math.sin((51 * Math.PI) / 180)));
await emit("island", 12.3, 41.6, (N / 1330) * 6371, "Italy");
