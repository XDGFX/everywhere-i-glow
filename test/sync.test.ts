import { expect, test } from "bun:test";
import { keysFrom, newCode, seal } from "../src/secret";
import { CLOSED, MAKE, MOST, PROTOCOL } from "../src/wire";
import { KYOTO, LIMA, opens, PAGE, PARIS, Phone, refusal, synced, until, URL, runWorker } from "./mailbox";

runWorker();

test.concurrent("two devices start with different maps, share changes both ways, and catch up after being offline", async () => {
  const keys = await keysFrom(newCode()), a = new Phone(keys, [KYOTO]).open(true);
  await synced(a);
  const b = new Phone(keys, [PARIS]).open();
  await until(() => a.names === "Kyoto,Paris" && b.names === a.names);
  b.set([...b.lights, LIMA]);
  await until(() => a.names === "Kyoto,Lima,Paris");

  a.close();
  b.close();
  a.set(a.lights.filter((l) => l.name !== "Kyoto"));
  b.set(b.lights.map((l) => (l.name === "Paris" ? { ...l, stay: 5 } : l)));
  b.open();
  await synced(b);
  expect(b.names).toBe("Kyoto,Lima,Paris");
  a.open();
  await until(() => b.names === "Lima,Paris" && a.lights.some((l) => l.stay === 5));
  expect(a.names).toBe(b.names);

  // Both at once, so that one is told it's out of date.
  a.set([...a.lights, KYOTO]);
  b.set(b.lights.filter((l) => l.name !== "Lima"));
  await until(() => a.names === "Kyoto,Paris" && b.names === a.names);
}, 30000);

test.concurrent("a mailbox only opens with its pass, and is only made when asked to", async () => {
  const keys = await keysFrom(newCode()), other = await keysFrom(newCode());
  expect(await refusal([PROTOCOL, keys.address, keys.pass])).toBe(CLOSED.none);
  await synced(new Phone(keys, [KYOTO]).open(true));
  expect(await refusal([PROTOCOL, keys.address, other.pass])).toBe(CLOSED.refused);
  expect(await refusal([PROTOCOL, keys.address, other.pass, MAKE])).toBe(CLOSED.refused);
  expect((await fetch(`${PAGE}/sync`)).status).toBe(426);
  expect((await fetch(`${PAGE}/sync`, { headers: { upgrade: "websocket", origin: "https://example.com" } })).status).toBe(403);
}, 30000);

test.concurrent("deleting the synced copy stops every device, which keep their maps, and it can't be made again", async () => {
  const keys = await keysFrom(newCode()), a = new Phone(keys, [KYOTO]).open(true);
  await synced(a);
  const b = new Phone(keys, [PARIS]).open();
  await until(() => a.names === "Kyoto,Paris");
  b.erase();
  await until(() => a.ended === "deleted" && b.ended === "deleted");
  expect(a.names).toBe("Kyoto,Paris");
  const back = new Phone(keys, [LIMA]).open(true);
  await until(() => back.ended === "deleted");
}, 30000);

test.concurrent("a map that is too big, or can't be read, is left alone", async () => {
  const keys = await keysFrom(newCode()), wrong = await keysFrom(newCode());
  const a = new Phone(keys, [{ ...KYOTO, when: Array.from({ length: 2 * MOST }, () => Math.random().toString(36)[3]).join("") }]).open(true);
  await until(() => a.state === "full");
  const mess = new WebSocket(URL, [PROTOCOL, keys.address, keys.pass]), put = await seal(wrong.key, "not a map");
  await new Promise((done) => { mess.onmessage = done; });
  mess.send(JSON.stringify({ put, rev: 0 }));
  await until(() => a.ended === "unreadable");
  expect(a.names).toBe("Kyoto");
}, 30000);

test.concurrent("too much or too often is cut off", async () => {
  const keys = await keysFrom(newCode()), open = [PROTOCOL, keys.address, keys.pass, MAKE];
  const send = (what: string[]) => new Promise<number>((done) => {
    const s = new WebSocket(URL, open);
    s.onopen = () => { for (const w of what) s.send(w); };
    s.onclose = (e) => done(e.code);
  });
  expect(await send([JSON.stringify({ put: "A".repeat(MOST + 4), rev: 0 })])).toBe(CLOSED.bad);
  expect(await send(["nonsense"])).toBe(CLOSED.bad);
  expect(await send(Array(200).fill(JSON.stringify({ put: "AAAA", rev: -1 })))).toBe(CLOSED.busy);
}, 30000);

test.concurrent("devices can come back often, but one address can't make many mailboxes", async () => {
  const keys = await keysFrom(newCode()), ip = crypto.randomUUID();
  await synced(new Phone(keys, [KYOTO]).open(true));
  // With `MAKE`, as every device asks for it each time.
  for (let i = 0; i < 20; i++) expect(await opens([PROTOCOL, keys.address, keys.pass, MAKE], ip)).toBe("open");
  const made = await Promise.all(Array.from({ length: 12 }, async () => {
    const { address, pass } = await keysFrom(newCode());
    return opens([PROTOCOL, address, pass, MAKE], "one address");
  }));
  expect(made).toContain(CLOSED.busy);
}, 30000);
