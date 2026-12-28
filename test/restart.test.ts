import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { keysFrom, newCode } from "../src/secret";
import { folder, KYOTO, PARIS, Phone, serve, stop, synced, until, runWorker } from "./mailbox";

runWorker();

test("the mailbox keeps the map through a restart, with no names in anything it stored", async () => {
  const keys = await keysFrom(newCode()), a = new Phone(keys, [KYOTO, PARIS]).open(true);
  await synced(a);
  await stop();
  await until(() => a.ended === "lost");
  expect(a.names).toBe("Kyoto,Paris");
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile());
  const all = Buffer.concat(await Promise.all(files.map(async (f) => Buffer.from(await Bun.file(`${f.parentPath}/${f.name}`).arrayBuffer()))));
  // Something is there, but nothing that can be read or that opens a mailbox.
  expect(all.includes("deleted") || all.includes("pass")).toBe(true);
  expect(["Kyoto", "Paris", "JPN", "135.77", keys.pass].filter((word) => all.includes(word))).toEqual([]);
  await serve();
  const b = new Phone(keys).open();
  await until(() => b.names === "Kyoto,Paris");
}, 90000);
