import { expect, test } from "bun:test";
import { keysFrom, newCode, readCode, seal, spaced, unseal } from "../src/secret";

const text = JSON.stringify({ places: ["Kyoto", "Český Těšín", "Kyoto"] });

test("a sealed map opens with keys from the same code, and shows none of its names", async () => {
  const code = newCode(), sealed = await seal((await keysFrom(code)).key, text);
  expect(await unseal((await keysFrom(code)).key, sealed)).toBe(text);
  expect(atob(sealed)).not.toContain("Kyoto");
});
test("another code can't open it, and neither can the right one once it's been changed", async () => {
  const { key } = await keysFrom(newCode()), sealed = await seal(key, text);
  await expect(unseal((await keysFrom(newCode())).key, sealed)).rejects.toThrow();
  const i = 40, changed = sealed.slice(0, i) + (sealed[i] === "A" ? "B" : "A") + sealed.slice(i + 1);
  await expect(unseal(key, changed)).rejects.toThrow();
});
test("sealing the same map twice looks different", async () => {
  const { key } = await keysFrom(newCode());
  expect(await seal(key, text)).not.toBe(await seal(key, text));
});
test("the address, the pass and the code don't give each other away, and the key can't be taken out", async () => {
  const code = newCode(), { address, pass, key } = await keysFrom(code);
  expect(address).toMatch(/^[\w-]{43}$/);
  expect(pass).toMatch(/^[\w-]{43}$/);
  expect(new Set([address, pass, code]).size).toBe(3);
  expect(key.extractable).toBe(false);
});
// If this fails, codes people have written down no longer open their maps.
test("a code always leads to the same address", async () => {
  expect((await keysFrom("0123456789ABCDEFGHJKMNPQ")).address).toBe("Z30kuWsaSMQdo0uicpYY2e5pUILL2LK8cXdIYw3PZd4");
});
test("a code is read however it's typed, or out of its link", () => {
  const code = "01ABCDEFGHJKMNPQRSTVWXYZ";
  for (const typed of [code, spaced(code), ` ${spaced(code).toLowerCase()} `, "OLABCDEFGHJKMNPQRSTVWXYZ", `https://everywhereiglow.app/#sync=${code}`]) expect(readCode(typed)).toBe(code);
  for (const wrong of ["", code.slice(1), `${code}0`, code.replace("A", "U"), "https://everywhereiglow.app/#sync="]) expect(readCode(wrong)).toBeNull();
});
