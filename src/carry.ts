import { nearest, sameArea } from "./areas";
import { km } from "./distance";
import { STAYS, type Light } from "./light";
import { areas } from "./places";

/** The first byte, so the layout can change. */
const VERSION = 1;
const STAY = 7, FAINT = 8, NAMED = 16, WHEN = 32;
/** For an area in exactly the same place as a better-known one across a border, like Český Těšín and Cieszyn. */
const SECOND = 64;
/** Longer names and notes are cut to this many bytes, the most one byte can count. */
const MOST = 255;

/**
 * A map as text short enough for a link or a QR code, about 7 characters a place. Each light is a byte of flags, two each
 * for latitude and longitude, then its name if its area is known by another, and when it was.
 */
export function pack(lights: Light[]): string {
  const bytes = [VERSION], out = new TextEncoder(), all = areas();
  const words = (text: string) => {
    const b = new Uint8Array(MOST), { written } = out.encodeInto(text, b);
    bytes.push(written, ...b.subarray(0, written));
  };
  const number = (share: number) => {
    const n = Math.round(share * 65535);
    bytes.push(n >> 8, n & 255);
  };
  for (const l of lights) {
    const twin = all.find((a) => a.lat === l.lat && a.lon === l.lon), second = !!twin && twin.country !== l.country;
    const named = (all.find((a) => sameArea(a, l)) ?? nearest(l, all))?.name !== l.name;
    bytes.push(l.stay | (l.faint ? FAINT : 0) | (named ? NAMED : 0) | (l.when ? WHEN : 0) | (second ? SECOND : 0));
    number((l.lat + 90) / 180);
    number((l.lon + 180) / 360);
    if (named) words(l.name);
    if (l.when) words(l.when);
  }
  return btoa(bytes.map((b) => String.fromCharCode(b)).join("")).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Reads a packed map. Null if it isn't one, or was cut short. */
export function unpackMap(text: string): Light[] | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0)), all = areas(), lights: Light[] = [];
    let at = 0;
    const take = (n: number) => {
      if (at + n > bytes.length) throw new Error("Cut short");
      return bytes.subarray(at, (at += n));
    };
    const words = () => new TextDecoder().decode(take(take(1)[0]));
    const number = () => {
      const [high, low] = take(2);
      return ((high << 8) | low) / 65535;
    };
    if (take(1)[0] !== VERSION) return null;
    while (at < bytes.length) {
      const flags = take(1)[0], stay = flags & STAY, lat = number() * 180 - 90, lon = number() * 360 - 180;
      if (!STAYS[stay]) return null;
      let area = all[0], d = Infinity;
      for (const a of all) {
        const e = km(lat, lon, a.lat, a.lon);
        if (e < d) { d = e; area = a; }
      }
      if (flags & SECOND) area = all.find((a) => a !== area && a.lat === area.lat && a.lon === area.lon) ?? area;
      const name = flags & NAMED ? words() : area.name, when = flags & WHEN ? words() : "";
      lights.push({ id: `c${lights.length}`, name, country: area.country, lat: area.lat, lon: area.lon, stay, ...(flags & FAINT && { faint: true }), ...(when && { when }) });
    }
    return lights;
  } catch {
    return null;
  }
}

/**
 * A map packed for someone else to look at, without its "When" notes. How many places it has goes last, so a link that was
 * cut short never passes for a smaller map.
 */
export const packShared = (lights: Light[]) => `${pack(lights.map(({ when, ...l }) => l))}.${lights.length}`;
/** Reads a map packed for looking at. Null if it isn't one, or was cut short. */
export function unpackShared(text: string): Light[] | null {
  const [packed, count] = text.split("."), lights = unpackMap(packed);
  return lights?.length && parseInt(count) === lights.length ? lights : null;
}
