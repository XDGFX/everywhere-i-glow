import { describe, expect, test } from "bun:test";
import type { Light } from "../src/light";
import { lightsIn, merge, moment, Newer, nothing, read, record, replaceAll, write, type Changes } from "../src/merge";

const KYOTO = { country: "JPN", lat: 35.01, lon: 135.77 }, OSAKA = { country: "JPN", lat: 34.69, lon: 135.5 }, PARIS = { country: "FRA", lat: 48.85, lon: 2.35 };
const AREAS = [KYOTO, OSAKA, PARIS];
const lit = (at: typeof KYOTO, name: string, stay: number, more: Partial<Light> = {}): Light => ({ id: Math.random().toString(36), name, ...at, stay, ...more });
const kyoto = lit(KYOTO, "Kyoto", 2), osaka = lit(OSAKA, "Osaka", 1), paris = lit(PARIS, "Paris", 3);
const names = (c: Changes, areas = AREAS) => lightsIn(c, areas, () => true).map((l) => `${l.name} ${l.stay}`).sort();
const start = replaceAll([kyoto, paris], 100);

describe("merging", () => {
  test("changes to different areas on two devices are all kept", () => {
    const a = record(start, [kyoto, paris], [kyoto, paris, osaka], AREAS, 200), b = record(start, [kyoto, paris], [kyoto, { ...paris, stay: 5 }], AREAS, 150);
    expect(names(merge(a, b))).toEqual(["Kyoto 2", "Osaka 1", "Paris 5"]);
  });
  test("the newest change to an area wins, whichever arrives first", () => {
    const a = record(start, [kyoto, paris], [{ ...kyoto, stay: 5 }, paris], AREAS, 200), b = record(start, [kyoto, paris], [{ ...kyoto, stay: 0 }, paris], AREAS, 300);
    expect(names(merge(a, b))).toEqual(["Kyoto 0", "Paris 3"]);
    expect(names(merge(b, a))).toEqual(["Kyoto 0", "Paris 3"]);
  });
  test("a removed light isn't brought back by a device that was away", () => {
    const removed = record(start, [kyoto, paris], [paris], AREAS, 200);
    expect(names(merge(start, removed))).toEqual(["Paris 3"]);
  });
  test("a light added again after it was removed stays", () => {
    const removed = record(start, [kyoto, paris], [paris], AREAS, 200), again = record(removed, [paris], [paris, kyoto], AREAS, 300);
    expect(names(merge(removed, again))).toEqual(["Kyoto 2", "Paris 3"]);
  });
  test("two changes at the same moment come out the same on both devices", () => {
    const a = record(start, [kyoto, paris], [{ ...kyoto, stay: 5 }, paris], AREAS, 200), b = record(start, [kyoto, paris], [paris], AREAS, 200);
    expect(write(merge(a, b))).toBe(write(merge(b, a)));
  });
  test("any order gives the same map, and merging again changes nothing", () => {
    const some = [record(start, [kyoto, paris], [paris], AREAS, 250), record(start, [kyoto, paris], [kyoto, paris, osaka], AREAS, 180), replaceAll([osaka], 200)];
    const [a, b, c] = some, all = write(merge(merge(a, b), c));
    expect(write(merge(c, merge(b, a)))).toBe(all);
    expect(write(merge(read(all), b))).toBe(all);
  });
  test("ids and the order of a light's fields don't count as changes", () => {
    const { id, ...rest } = kyoto, other = { when: undefined, ...rest, id: "other" };
    expect(record(start, [kyoto, paris], [paris, other], AREAS, 200)).toBe(start);
  });
});

describe("replacing the whole map", () => {
  test("drops what the other device added before it, even unseen", () => {
    const added = record(start, [kyoto, paris], [kyoto, paris, osaka], AREAS, 150), restored = replaceAll([paris], 200);
    expect(names(merge(added, restored))).toEqual(["Paris 3"]);
  });
  test("keeps what was added after it", () => {
    const added = record(start, [kyoto, paris], [kyoto, paris, osaka], AREAS, 250), restored = replaceAll([paris], 200);
    expect(names(merge(added, restored))).toEqual(["Osaka 1", "Paris 3"]);
  });
});

describe("times", () => {
  test("a change made after seeing another is newer, even if this clock is years behind", () => {
    const ahead = record(start, [kyoto, paris], [{ ...kyoto, stay: 5 }, paris], AREAS, 1e13), at = moment(ahead, 5);
    const later = record(ahead, [{ ...kyoto, stay: 5 }, paris], [paris], AREAS, at);
    expect(names(merge(ahead, later))).toEqual(["Paris 3"]);
  });
  test("a replaced map with nothing in it still counts as seen", () => expect(moment(replaceAll([], 500), 5)).toBe(501));
});

describe("versions with different areas", () => {
  /** Osaka has become part of Kyoto's area. */
  const FEWER = [KYOTO, PARIS], both = replaceAll([kyoto, osaka], 100), joined = lightsIn(both, FEWER, () => true);
  test("lights that now share an area are shown as one, and both are still sent", () => {
    expect(names(both, FEWER)).toEqual(["Kyoto 2"]);
    expect(names(merge(both, both))).toEqual(["Kyoto 2", "Osaka 1"]);
  });
  test("removing that one removes both everywhere", () => {
    const removed = record(both, joined, [], FEWER, 200);
    expect(names(merge(both, removed))).toEqual([]);
    expect(names(removed, FEWER)).toEqual([]);
  });
  test("removing only one of them where they are apart leaves the other lit", () => {
    const removed = record(both, [kyoto, osaka], [kyoto], AREAS, 200);
    expect(names(removed, FEWER)).toEqual(["Kyoto 2"]);
  });
  test("a light this version doesn't understand is hidden, but still sent", () => {
    const newer = replaceAll([lit(KYOTO, "Kyoto", 9)], 100);
    expect(lightsIn(newer, AREAS, (l) => l.stay < 6)).toEqual([]);
    expect(write(merge(nothing(), newer))).toBe(write(newer));
  });
});

describe("reading", () => {
  test("gives back what was written", () => {
    const c = record(start, [kyoto, paris], [{ ...kyoto, faint: true, when: "2019" }], AREAS, 200);
    expect(write(read(write(c)))).toBe(write(c));
    expect(lightsIn(read(write(c)), AREAS, () => true)[0]).toMatchObject({ ...KYOTO, name: "Kyoto", faint: true, when: "2019" });
  });
  test("refuses a newer version by name, and anything else that isn't a map", () => {
    expect(() => read('{"v":2}')).toThrow(Newer);
    for (const bad of ["", "null", "{}", '{"v":1,"since":0}', '{"v":1,"since":-1,"areas":[]}', '{"v":1,"since":0,"areas":[["__proto__",1]]}', '{"v":1,"since":0,"areas":[["JPN,1,2","x"]]}'])
      expect(() => read(bad)).toThrow();
  });
});
