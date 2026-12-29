import { expect, spyOn, test } from "bun:test";
import type { Light } from "../src/light";

/** The towns and outlines come from the built page. */
const html = await Bun.file("dist/index.html").text();
const inside = (id: string) => html.match(new RegExp(`id="${id}">([^<]*)<`))![1];
Object.assign(globalThis, { __PLACES__: [], document: { querySelector: (id: string) => ({ textContent: inside(id.slice(1)) }) } });
const { areas, spotsIn, unpack } = await import("../src/places"), { whole } = await import("../src/share");
await unpack();

test("choosing a stay in a full country doesn't count its towns again every frame", () => {
  const some = areas().filter((t) => t.country === "GBR").slice(0, 60).map(({ name, country, lat, lon }): Light => ({ id: name, name, country, lat, lon, stay: 3 }));
  const [one, ...others] = some, distances = spyOn(Math, "asin");
  // What the island asks for in each frame: with the light being chosen, and without it.
  const frame = (stay: number) => [whole("GBR", [{ ...one, stay }, ...others]), whole("GBR", others)];
  expect(frame(3)).toEqual([true, true]);
  // Once a town is lit, the rest of the lights make no difference to it.
  expect(distances.mock.calls.length).toBeLessThan((spotsIn("GBR").length * some.length) / 2);
  for (let stay = 0; stay <= 5; stay++) frame(stay);
  distances.mockClear();
  for (let stay = 0; stay <= 5; stay++) frame(stay);
  expect(distances).not.toHaveBeenCalled();
  distances.mockRestore();
});
