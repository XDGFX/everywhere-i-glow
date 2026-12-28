/** Crockford's 32 characters, which leave out letters that look like numbers. */
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", LENGTH = 24;

/** A new code: 120 random bits. */
export function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (n) => LETTERS[n & 31]).join("");
}
/** A code as people see it. */
export const spaced = (code: string) => code.replace(/.{4}(?=.)/g, "$&-");
/** The code in what someone typed or pasted, which can be the whole link. Null if there isn't one. */
export function readCode(text: string): string | null {
  const code = (/[#&]sync=([^&]*)/.exec(text)?.[1] ?? text).toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");
  return code.length === LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

const bytes = (text: string) => new TextEncoder().encode(text);
const toText = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
const through = async (b: Uint8Array, by: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(by as ReadableWritablePair)).arrayBuffer());

/** The mailbox's address, the pass that opens it, and the key to the map in it. None of them gives away another, or the code. */
export type Keys = { address: string; pass: string; key: CryptoKey };
export async function keysFrom(code: string): Promise<Keys> {
  const secret = await crypto.subtle.importKey("raw", bytes(code), "HKDF", false, ["deriveBits", "deriveKey"]);
  const part = (name: string) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: bytes(`everywhere-i-glow ${name}`) });
  const words = async (name: string) => toText(new Uint8Array(await crypto.subtle.deriveBits(part(name), secret, 256))).replaceAll("+", "-").replaceAll("/", "_").replace("=", "");
  return {
    address: await words("address"),
    pass: await words("pass"),
    key: await crypto.subtle.deriveKey(part("key"), secret, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  };
}

/** How many random bytes go in front of each sealed map. */
const IV = 12;
export async function seal(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV)), small = await through(bytes(text), new CompressionStream("gzip"));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, small as BufferSource)), all = new Uint8Array(IV + sealed.length);
  all.set(iv);
  all.set(sealed, IV);
  return toText(all);
}
/** Throws if it was sealed with another key, or changed in any way since. */
export async function unseal(key: CryptoKey, sealed: string): Promise<string> {
  const all = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  const small = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, IV) }, key, all.subarray(IV)));
  return new TextDecoder().decode(await through(small, new DecompressionStream("gzip")));
}
