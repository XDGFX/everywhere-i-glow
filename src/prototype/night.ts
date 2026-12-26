// PROTOTYPE, throwaway. The sky's stars, and where the globe opens.
import { S, cities } from "./kit";

export const MID = 0.485;
export const lin = (h: number) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const size = (width: number) => width / 2.57;
/** Every star: which way it lies, and how bright it is. */
export const STARS = (() => { let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, out: number[] = []; for (let i = 0; i < 3200; i++) { const z = rnd() * 2 - 1, a = rnd() * 2 * Math.PI, r = Math.sqrt(1 - z * z); out.push(r * Math.cos(a), r * Math.sin(a), z, rnd(), 0, 0, 0); } return new Float32Array(out); })();

/** Where someone probably is. Their time zone's own town is a good enough guess, and needs no permission. */
export const here = (() => { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop()!.replaceAll("_", " "), longest = [...S.lights].sort((a, b) => b.stay - a.stay)[0]; return cities.find((c) => c.name === zone) ?? longest ?? { lon: 134, lat: -25 }; })();
