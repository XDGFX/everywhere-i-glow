// PROTOTYPE, throwaway. The Earth before sunrise: stars, and a dark disc where they are missing. Drawn without the globe,
// which takes a second to make, and to the same pixels, so the globe can take over unseen.
import { Ball } from "./ball";
import { S, cities } from "./kit";

export const NIGHT = 0x000000, DISC = 0x13132e, MID = 0.485;
export const lin = (h: number) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const size = (width: number) => width / 2.57;
/** Every star: which way it lies, and how bright it is. */
export const STARS = (() => { let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, out: number[] = []; for (let i = 0; i < 3200; i++) { const z = rnd() * 2 - 1, a = rnd() * 2 * Math.PI, r = Math.sqrt(1 - z * z); out.push(r * Math.cos(a), r * Math.sin(a), z, rnd(), 0, 0, 0); } return new Float32Array(out); })();

/** Where someone probably is. Their time zone's own town is a good enough guess, and needs no permission. */
export const here = (() => { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop()!.replaceAll("_", " "), longest = [...S.lights].sort((a, b) => b.stay - a.stay)[0]; return cities.find((c) => c.name === zone) ?? longest ?? { lon: 134, lat: -25 }; })();
export const START = { lon: here.lon - 105, lat: 18 };

const tone = (rgb: number[]) => { const x = Math.min(...rgb), f = x < 0.08 ? x - 6.25 * x * x : 0.04; return rgb.map((v) => { const c = Math.max(0, v - f); return Math.round(255 * Math.min(1, c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); }); };
export function night(c: HTMLCanvasElement) {
  const k = devicePixelRatio || 1, W = (c.width = Math.round(c.clientWidth * k)), Hh = (c.height = Math.round(c.clientHeight * k)), g = c.getContext("2d")!, sky = lin(NIGHT), rad = size(c.clientWidth) * k * 1.0104, my = Hh * MID, ball = new Ball(), css = (rgb: number[]) => `rgb(${rgb.join()})`;
  ball.look(START.lon, START.lat, 1); g.fillStyle = css(tone(sky)); g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < STARS.length; i += 7) {
    const b = STARS[i + 3], v = ball.toScreen([STARS[i], STARS[i + 1], STARS[i + 2]]); if (v[2] > 0) continue;
    const s = (2 / (1 - v[2])) * W * 1.15, x = W / 2 + v[0] * s, y = my - v[1] * s, r = Math.max(W * 0.0013 * (0.7 + 0.6 * b), 1), amp = (0.05 + 0.5 * b ** 3) * 1.6; if (x < -9 || y < -9 || x > W + 9 || y > Hh + 9) continue;
    for (let py = Math.floor(y - r * 2); py <= y + r * 2; py++) for (let px = Math.floor(x - r * 2); px <= x + r * 2; px++) { const q = ((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2) / (r * r), a = amp * Math.max(0, Math.exp(-q * 4) - 0.018); if (a < 0.002) continue; g.fillStyle = css(tone([sky[0] + 0.82 * a, sky[1] + 0.87 * a, sky[2] + a])); g.fillRect(px, py, 1, 1); }
  }
  g.fillStyle = css(tone(lin(DISC))); g.beginPath(); g.arc(W / 2, my, rad, 0, 7); g.fill();
}
