// Draws the README's stickers into docs/readme. Text becomes outlines, because GitHub won't load a picture's fonts.
// Run by hand: bun scripts/readme.ts
import { geoCircle, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import * as fontkit from "fontkit";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
import { STAYS } from "../src/light";
import { sticker } from "../src/ui/stickers";

const font = (weight: number) => fontkit.openSync(`node_modules/@fontsource/josefin-sans/files/josefin-sans-latin-${weight}-normal.woff2`) as fontkit.Font;
const FONTS = { thin: font(100), bold: font(600) };
const r1 = (n: number) => Math.round(n * 10) / 10;

type Lettering = { x?: number; y: number; size: number; spacing?: number; fill?: string; anchor?: "start" | "middle"; weight?: keyof typeof FONTS };
/** Text as one path. `spacing` is in ems. */
function letters(text: string, { x = 0, y, size, spacing = 0.08, fill = "#3a2a63", anchor = "middle", weight = "bold" }: Lettering) {
  const f = FONTS[weight], k = size / f.unitsPerEm, { glyphs, positions } = f.layout(text);
  const steps = positions.map((p) => p.xAdvance * k + spacing * size), width = steps.reduce((a, b) => a + b, -spacing * size);
  let at = anchor === "middle" ? x - width / 2 : x;
  const d = glyphs.map((g, i) => {
    const path = g.path.scale(k, -k).translate(at, y).toSVG().replace(/-?\d+\.\d+/g, (n) => String(Math.round(+n * 100) / 100));
    at += steps[i];
    return path;
  }).join("");
  return `<path d="${d}" fill="${fill}"/>`;
}

const SHADOW = `<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="3" dy="4" stdDeviation="0" flood-color="#1d154a" flood-opacity=".4"/></filter>`;
const save = (name: string, width: number, height: number, label: string, body: string) =>
  Bun.write(`docs/readme/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}"><defs>${SHADOW}</defs>${body.replace(/\n\s*/g, "")}</svg>\n`);

/** Puts one of the app's country stickers down, `w` wide, with its middle at x,y. */
function stick(svg: string, x: number, y: number, w: number, turn: number) {
  const h = (w * 178) / 124;
  const drawn = svg.replace(/<text y="(\S+)" text-anchor="middle" font-size="(\S+)"[^>]*>([^<]*)<\/text>/, (_, y, size, text) => letters(text, { y: +y, size: +size }))
    .replace('class="sticker" role="img"', `x="${-w / 2}" y="${r1(-h / 2)}" width="${w}" height="${r1(h)}" overflow="visible"`).replace(/ aria-label="[^"]*"/, "");
  return `<g transform="translate(${x} ${y}) rotate(${turn})" filter="url(#shadow)">${drawn}</g>`;
}
const country = (code: string, name: string) => sticker(code, name, "");

let made = 0;
/** A scene in a wide window with a cream edge. */
function cut(window: string, sky: string[], scene: string, edge = 14) {
  const id = `w${made++}`;
  return `<defs><clipPath id="${id}"><path d="${window}"/></clipPath><linearGradient id="${id}-sky" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${r1(i / (sky.length - 1))}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <path d="${window}" fill="#fdf0ea" stroke="#fdf0ea" stroke-width="${edge}" stroke-linejoin="round" filter="url(#shadow)"/>
    <g clip-path="url(#${id})"><path d="${window}" fill="url(#${id}-sky)"/>${scene}</g>`;
}

/** The same stars every time, with none left of `clear`. */
function stars(count: number, w: number, h: number, seed = 7, clear = 0) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => {
    const x = r1(clear + next() * (w - clear)), y = r1(next() * h), s = r1(1 + next() ** 3 * 5);
    return `<path d="M${x} ${r1(y - s)} ${r1(x + s * 0.3)} ${r1(y - s * 0.3)} ${r1(x + s)} ${y} ${r1(x + s * 0.3)} ${r1(y + s * 0.3)} ${x} ${r1(y + s)} ${r1(x - s * 0.3)} ${r1(y + s * 0.3)} ${r1(x - s)} ${y} ${r1(x - s * 0.3)} ${r1(y - s * 0.3)}Z" fill="#fdf0ea" opacity="${r1(0.4 + next() * 0.6)}"/>`;
  }).join("");
}
/** A folded paper plane, nose to the right. */
const plane = (x: number, y: number, s: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M30 0-26-17-15-1Z" fill="#fdf0ea"/><path d="M30 0-15-1-17 15Z" fill="#c3b6e0"/><path d="M30 0-15-1-26 10-20 14Z" fill="#fff"/><path d="M30 0-17 15-12 3Z" fill="#8d78c9"/></g>`;
const cloud = (x: number, y: number, s: number, fill: string) => `<path d="M-70 12-58-6-34-8-20-26 8-28 24-12 48-12 60 0 74 12Z" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
const fir = (x: number, y: number, s: number, fill: string) => `<path d="M0-30 7-17H4L11-6H-11L-4-17H-7ZM-2-6H2V0H-2Z" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;

/** The world in paper, lit by some made-up trips. Each is lon, lat, stay and how far its country stretches light. */
const TRIPS = [[151.2, -33.9, 5, 2.3], [145, -37.8, 3, 2.3], [115.9, -32, 3, 2.3], [145.8, -16.9, 3, 2.3], [168.7, -45, 3, 1.1], [139.7, 35.7, 3, 1.1], [135.8, 35, 2, 1.1], [141.4, 43.1, 2, 1.1], [115.2, -8.7, 3, 1.7], [100.5, 13.8, 3, 1.2], [105.8, 21, 2, 1.1], [77.2, 28.6, 2, 1.8]];
function globe(x: number, y: number, r: number) {
  const project = geoOrthographic().rotate([-122, 1, -8]).translate([x, y]).scale(r).precision(0.6), path = geoPath(project).digits(1);
  const ground = path(feature(land as any, (land as any).objects.land) as any)!;
  const pools = (share: number, fill: string) => TRIPS.map(([lon, lat, stay, far]) =>
    `<path d="${path(geoCircle().center([lon, lat]).radius((STAYS[stay].reach * far * share) / 111).precision(12)())}" fill="${fill}"/>`).join("");
  return `<defs><path id="ground" d="${ground}"/><clipPath id="land"><use href="#ground"/></clipPath><clipPath id="ball"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>
      <linearGradient id="sea" x2=".7" y2="1"><stop stop-color="#5a56b8"/><stop offset="1" stop-color="#2b2262"/></linearGradient></defs>
    ${[1.42, 1.27, 1.13].map((k) => `<circle cx="${x}" cy="${y}" r="${r1(r * k)}" fill="#ffb08f" opacity=".16"/>`).join("")}
    <circle cx="${x}" cy="${y}" r="${r}" fill="url(#sea)"/>
    <g clip-path="url(#ball)"><path d="${path(geoGraticule10())}" fill="none" stroke="#8d8ae0" stroke-opacity=".22"/>
      <use href="#ground" fill="#1d154a" opacity=".6" transform="translate(5 7)"/><use href="#ground" fill="#8d78c9"/>
      <g clip-path="url(#land)">${pools(1.25, "#c9688f")}${pools(1, "#f0a079")}${pools(0.74, "#ffc48a")}${pools(0.36, "#fff0cf")}</g>
      <path d="M${x - r} ${y - r}H${x + r}V${y + r}H${x - r}ZM${x - r * 0.18} ${y - r * 1.12}A${r * 1.1} ${r * 1.1} 0 1 0 ${x - r * 0.17} ${y - r * 1.12}Z" fill="#1d154a" fill-rule="evenodd" opacity=".32"/></g>`;
}

const HERO = "M22 24 512 14 980 26 972 478 470 488 26 474Z";
await save("hero", 1000, 560, "Have Been. The longer you stay, the further it glows.", `
  ${cut(HERO, ["#2b2262", "#6b4a9c", "#e58a94", "#ffc6a0"], `${stars(55, 1000, 250, 7, 390)}
    ${globe(712, 258, 196)}
    ${cloud(480, 372, 1.1, "#f7b9a4")}${cloud(946, 398, 1.5, "#f7b9a4")}${cloud(900, 118, 0.6, "#a878b8")}
    <path d="M0 420 120 380 240 412 380 374 540 418 700 402 850 430 1000 396V500H0Z" fill="#9a5a94"/>
    <path d="M0 452 180 424 360 450 560 432 780 456 1000 434V500H0Z" fill="#5a4796"/>
    ${fir(560, 452, 1, "#3a2a63")}${fir(584, 456, 1.3, "#2b2262")}${fir(906, 456, 1.4, "#2b2262")}${fir(934, 454, 1, "#3a2a63")}${fir(874, 456, 0.9, "#3a2a63")}
    <path d="M0 472Q500 440 1000 466V500H0Z" fill="#2b2262"/>
    <path d="M372 300Q466 322 530 232T664 70" fill="none" stroke="#fdf0ea" stroke-width="2.500" stroke-dasharray="3 9" stroke-linecap="round" opacity=".8"/>${plane(676, 56, 0.95, -46)}`, 18)}
  ${letters("HAVE", { x: 68, y: 128, size: 92, spacing: 0.14, fill: "#fdf0ea", anchor: "start", weight: "thin" })}
  ${letters("BEEN", { x: 68, y: 212, size: 92, spacing: 0.14, fill: "#fdf0ea", anchor: "start", weight: "thin" })}
  ${letters("THE LONGER YOU STAY,", { x: 72, y: 254, size: 17, spacing: 0.1, fill: "#ffe3b4", anchor: "start" })}
  ${letters("THE FURTHER IT GLOWS", { x: 72, y: 280, size: 17, spacing: 0.1, fill: "#ffe3b4", anchor: "start" })}
  ${stick(country("JPN", "Japan"), 246, 420, 138, 3)}${stick(country("AUS", "Australia"), 112, 428, 138, -8)}${stick(country("ITA", "Italy"), 384, 432, 138, 8)}`);

/** What stands in the light of each stay, from passing through to living there. The ground is at 44. */
const THINGS = [
  `<path d="M-60-6Q-30-12-6-20" fill="none" stroke="#fdf0ea" stroke-dasharray="2 5" stroke-linecap="round"/>${plane(12, -26, 0.8, -16)}`,
  `<path d="M-9 14A9 9 0 0 1 9 14" fill="none" stroke="#8d3f5e" stroke-width="3"/><path d="M-16 22-10 12H10L16 22V46H-16Z" fill="#d6504f"/><path d="M4 12H10L16 22V46H4Z" fill="#a83a5a"/><path d="M-10 28H10V42H-10Z" fill="#ffc64f"/><path d="M-10 28H10V32H-10Z" fill="#c98a4a"/>`,
  `<path d="M-8 6V-2H8V6" fill="none" stroke="#5a3a2c" stroke-width="3.500"/><path d="M-24 6H24V46H-24Z" fill="#3f8f8a"/><path d="M8 6H24V46H8Z" fill="#24707f"/><path d="M-17 6H-12V46H-17ZM12 6H17V46H12Z" fill="#ffc64f"/><circle cx="-2" cy="22" r="6" fill="#fdf0ea"/><path d="M-7 32 6 29 7 36-6 39Z" fill="#ff9d7a"/>`,
  `<path d="M-32 8-24-6H20L34 14V38H-32Z" fill="#fdf0ea"/><path d="M-32 18H34V38H-32Z" fill="#3f8f8a"/><path d="M-22 0H-6V13H-26ZM-2 0H12V13H-2ZM16 0H18L27 13H16Z" fill="#5a4796"/><path d="M-22 0H-6L-14 13H-26Z" fill="#8c7fc4"/><path d="M-20-12H12V-6H-20Z" fill="#d6504f"/><circle cx="-18" cy="39" r="7" fill="#2b2262"/><circle cx="20" cy="39" r="7" fill="#2b2262"/><circle cx="-18" cy="39" r="2.500" fill="#fdf0ea"/><circle cx="20" cy="39" r="2.500" fill="#fdf0ea"/>`,
  `<path d="M-24 46V-36L20-42V46Z" fill="#c67a92"/><path d="M8 46V-40L20-42V46Z" fill="#8d3f5e"/><path d="M-28-34-26-41 22-48 23-40Z" fill="#5a3a7c"/>${[-24, -8, 8].map((y) => `<path d="M-18 ${y}H-9V${y + 9}H-18ZM-5 ${y}H4V${y + 9}H-5Z" fill="#ffe9c4"/><path d="M-20 ${y + 10}H6V${y + 12}H-20Z" fill="#fdf0ea"/>`).join("")}<path d="M-12 46V28H-1V46Z" fill="#3a2a63"/>`,
  `<path d="M14-14V-34H23V-8Z" fill="#8d3356"/><path d="M-26 46V4L0-18 26 4V46Z" fill="#fdf0ea"/><path d="M8 46V-11L26 4V46Z" fill="#e6cfd2"/><path d="M-34 8 0-24 34 8 29 13 0-14-29 13Z" fill="#d6504f"/><path d="M-6 46V24A6 6 0 0 1 6 24V46Z" fill="#3f6b9a"/><path d="M-20 14H-11V24H-20ZM12 14H21V24H12Z" fill="#ffc64f"/><circle cx="0" cy="3" r="5" fill="#ffc64f"/>${fir(-42, 48, 1.1, "#3f6b63")}${fir(42, 50, 0.9, "#2c4d50")}`,
];
const ARCH = "M-52 72-52-20A52 52 0 0 1 52-20L52 72Z", GLOW = [5, 20, 34, 50, 70, 112];
const stays = STAYS.map(({ name }, i) => {
  const r = GLOW[i], y = i ? 22 : 42;
  const halo = [[1, "#a85f94"], [0.8, "#f0a079"], [0.6, "#ffc48a"], [0.38, "#fff0cf"]].map(([k, fill]) => `<circle cy="${y}" r="${r1(r * +k)}" fill="${fill}"/>`).join("");
  const ground = [[1.15, "#a85f94"], [0.95, "#f0a079"], [0.65, "#ffc48a"]].map(([k, fill]) => `<ellipse cy="52" rx="${r1(r * +k)}" ry="${r1(r * +k * 0.3)}" fill="${fill}"/>`).join("");
  return `<g transform="translate(${86 + i * 165.600} ${[128, 122, 130, 122, 129, 123][i]}) rotate(${[-4, 2, -2, 3, -2, 4][i]}) scale(1.22)">${cut(ARCH, ["#2b2262", "#5a4796"], `
    <g transform="translate(-60 -76)">${stars(16, 120, 80, 11 + i * 5)}</g>${halo}
    <path d="M-60 34-34 20-8 32 24 16 60 32V80H-60Z" fill="#6a5bb0" opacity="${i > 3 ? 0.55 : 1}"/><path d="M-60 42Q0 36 60 42V80H-60Z" fill="#3a2a63"/><clipPath id="floor${i}"><path d="M-60 42Q0 36 60 42V80H-60Z"/></clipPath><g clip-path="url(#floor${i})">${ground}</g>${THINGS[i]}`, 12)}
    <path d="M-48 74 48 75 47 94-47 93Z" fill="#fdf0ea"/>${letters(name.toUpperCase(), { y: 88, size: Math.min(11, 96 / (name.length * 0.82)) })}</g>`;
});
await save("stays", 1000, 256, `Six stickers whose light grows with the stay: ${STAYS.map((s) => s.name.toLowerCase()).join(", ")}`, stays.join(""));

const ROW: [string, string][] = [["NZL", "New Zealand"], ["MAR", "Morocco"], ["GBR", "United Kingdom"], ["VNM", "Vietnam"], ["PRT", "Portugal"], ["CHL", "Chile"], ["NOR", "Norway"], ["ATA", "Antarctica"]];
await save("countries", 1000, 210, `Travel stickers for ${ROW.map(([, n]) => n).join(", ")}`,
  ROW.map(([code, name], i) => stick(country(code, name), 70 + i * 122.800, i % 2 ? 100 : 108, 116, [-5, 3, -2, 5, -4, 2, -3, 5][i])).join(""));

/** A wide sticker for something the app does. */
function wide(name: string, title: string, sky: string[], scene: string) {
  const w = title.length * 10.500 + 34, a = 210 - w / 2, b = 210 + w / 2;
  return save(name, 420, 270, title, `<g transform="rotate(${name.length % 2 ? 1.200 : -1.200} 210 135)">${cut("M18 20 214 14 404 19 401 232 208 236 21 231Z", sky, scene)}
    <path d="M${a} 218 ${b} 215 ${b - 3} 250 ${a + 3} 251Z" fill="#fdf0ea" filter="url(#shadow)"/><path d="M${a} 214 ${b} 212V232H${a}Z" fill="#fdf0ea"/>${letters(title.toUpperCase(), { x: 210, y: 239, size: 15 })}</g>`);
}
const hub = (x: number, y: number, r: number, inks: string[]) => inks.map((fill, i) => `<circle cx="${x}" cy="${y}" r="${r1(r * (1 - i * 0.26))}" fill="${fill}"/>`).join("");

await wide("young", "Too young to remember", ["#1d154a", "#5a56a8"], `${stars(40, 420, 150, 23)}
  <path d="M330 34A32 32 0 1 0 362 82 27 27 0 0 1 330 34Z" fill="#e2ecff"/>
  ${hub(196, 150, 104, ["#4b51a8", "#7f97dd", "#b9d3ff"])}
  <path d="M0 176 90 140 170 172 280 136 420 178V260H0Z" fill="#484394" opacity=".75"/><path d="M0 196Q210 164 420 194V260H0Z" fill="#2b2262"/>
  <ellipse cx="196" cy="194" rx="112" ry="16" fill="#7f97dd"/><ellipse cx="196" cy="194" rx="74" ry="10" fill="#b9d3ff"/>
  <g transform="translate(196 134)"><circle cx="-24" cy="-40" r="12" fill="#a86a52"/><circle cx="24" cy="-40" r="12" fill="#8d5348"/><circle cx="-24" cy="-40" r="6" fill="#ffc6a0"/><circle cx="24" cy="-40" r="6" fill="#e5a48c"/>
    <path d="M-22 6-46 22-40 34-18 26ZM22 6 46 22 40 34 18 26Z" fill="#8d5348"/><ellipse cy="28" rx="29" ry="32" fill="#a86a52"/><ellipse cy="30" rx="17" ry="21" fill="#ffc6a0"/>
    <circle cx="-23" cy="54" r="14" fill="#8d5348"/><circle cx="23" cy="54" r="14" fill="#8d5348"/><circle cx="-23" cy="54" r="7" fill="#ffc6a0"/><circle cx="23" cy="54" r="7" fill="#ffc6a0"/>
    <ellipse cy="-22" rx="32" ry="28" fill="#c08064"/><ellipse cy="-13" rx="14" ry="11" fill="#ffe3c8"/><path d="M-5-19H5L0-13Z" fill="#3a2a63"/><path d="M0-13V-9M-5-7Q0-4 5-7" fill="none" stroke="#3a2a63" stroke-width="1.800"/><circle cx="-13" cy="-26" r="3" fill="#3a2a63"/><circle cx="13" cy="-26" r="3" fill="#3a2a63"/>
    <path d="M0 8-16 0-15 17ZM0 8 16 0 15 17Z" fill="#d6504f"/><circle cy="8" r="4" fill="#a83a5a"/></g>
  ${fir(56, 196, 1.3, "#1d154a")}${fir(80, 200, 1.7, "#1d154a")}${fir(352, 198, 1.6, "#1d154a")}${fir(326, 196, 1.1, "#1d154a")}`);

await wide("private", "Stays on your phone", ["#2b2262", "#7b5aa8", "#f09a86"], `${stars(34, 420, 120, 31)}
  ${hub(210, 128, 96, ["#a85f94", "#f0a079", "#ffd18a"])}
  <path d="M0 172H420V260H0Z" fill="#3b4a9c"/><path d="M0 184 80 180 40 188ZM420 190 330 186 372 194ZM20 208 104 204 60 212ZM400 212 300 207 350 216Z" fill="#8c9be0"/>
  <path d="M96 196 128 176 190 168 262 170 302 180 326 196 292 208 130 208Z" fill="#3f6b63"/><path d="M96 196 130 208H292L326 196 300 214H122Z" fill="#c98a4b"/>
  <path d="M176 100V74A34 34 0 0 1 244 74V100H230V74A20 20 0 0 0 190 74V100Z" fill="#c3b6e0"/><path d="M230 100V74A20 20 0 0 0 214 54.400L218 41A34 34 0 0 1 244 74V100Z" fill="#8d78c9"/>
  <path d="M156 98 264 96 262 182H158Z" fill="#ffc64f"/><path d="M236 96.500 264 96 262 182H236Z" fill="#e09a45"/>
  <path d="M202 182V146A14 14 0 1 1 218 146V182Z" fill="#3a2a63"/><path d="M168 112H184V130H168ZM240 112H254V130H240Z" fill="#fff0cf"/><path d="M176 112V130M168 121H184M247 112V130M240 121H254" stroke="#c98a4a" stroke-width="2"/>
  ${fir(130, 188, 1.4, "#24505a")}${fir(292, 190, 1.5, "#24505a")}${fir(112, 194, 0.9, "#2c4d50")}
  <path d="M340 176 372 176 364 186H348ZM355 140V174H336ZM358 148 372 174H358Z" fill="#fdf0ea"/>`);

await wide("records", "Hottest, tallest, emptiest", ["#ffd18a", "#f3a38f"], `
  ${hub(92, 78, 62, ["#ffdf9f", "#ffe9b8", "#fff6df"])}${cloud(330, 70, 0.7, "#fdf0ea")}
  <path d="M0 190 70 128 130 172 200 118 420 176V260H0Z" fill="#c67a92"/>
  <path d="M96 236 176 116 206 134 244 58 282 112 304 102 392 236Z" fill="#6a5bb0"/><path d="M244 58 282 112 304 102 392 236H264L278 160 246 122Z" fill="#483c8c"/>
  <path d="M244 58 219 107 232 100 240 114 250 100 262 112 282 112Z" fill="#fdf0ea"/><path d="M244 58 250 100 262 112 282 112Z" fill="#c3c0ec"/>
  <path d="M244 60V22" stroke="#3a2a63" stroke-width="3"/><path d="M245 22 282 31 245 42Z" fill="#d6504f"/>
  <path d="M0 206Q120 180 250 204T420 196V260H0Z" fill="#8d3f5e"/>
  <g transform="translate(84 168)"><path d="M-9 28V4H9V28" fill="#4f8d6b"/><path d="M-9 40V-42A9 9 0 0 1 9-42V40Z" fill="#3f8f7a"/><path d="M2 40V-50A9 9 0 0 1 9-42V40Z" fill="#24706a"/><path d="M-9 12H-25V-14A5 5 0 0 1-15-14V2H-9ZM9 0H25V-24A5 5 0 0 0 15-24V-10H9Z" fill="#3f8f7a"/></g>
  <g transform="translate(346 156)"><path d="M-14 16-22 58-10 50-2 60 2 18ZM14 16 22 58 10 50 2 60-2 18Z" fill="#a83a5a"/><path d="${Array.from({ length: 24 }, (_, i) => `${i ? "L" : "M"}${r1(Math.cos((i * Math.PI) / 12) * (i % 2 ? 25 : 31))} ${r1(Math.sin((i * Math.PI) / 12) * (i % 2 ? 25 : 31))}`).join("")}Z" fill="#d6504f"/><circle r="20" fill="#ffc64f"/><path d="M0-13 4-4.500 13-4 6 2 8.500 11.500 0 6.500-8.500 11.500-6 2-13-4-4-4.500Z" fill="#fdf0ea"/></g>`);

await wide("timeline", "Bring your Timeline", ["#c9d3f7", "#8fcfc4"], `
  ${cloud(70, 60, 0.7, "#fdf0ea")}${cloud(372, 88, 0.6, "#fdf0ea")}
  <path d="M0 196 110 168 240 192 420 160V260H0Z" fill="#3f8f8a"/>
  <g transform="rotate(-3 210 126)"><path d="M70 60 142 44 212 62 282 44 352 60V200L282 184 212 202 142 184 70 200Z" fill="#1d154a" opacity=".3" transform="translate(5 7)"/>
    <path d="M70 60 142 44V184L70 200ZM212 62 282 44V184L212 202Z" fill="#6a5bb0"/><path d="M142 44 212 62V202L142 184ZM282 44 352 60V200L282 184Z" fill="#54469a"/>
    <path d="M84 84 112 70 142 78 168 70 190 92 176 122 148 128 138 152 112 146 104 118 86 110ZM212 100 240 76 282 80 312 72 338 92 330 118 300 126 306 152 280 172 252 160 246 130 216 126Z" fill="#a58fd6"/><path d="M142 78 168 70 190 92 176 122 148 128 142 143ZM282 80 312 72 338 92 330 118 300 126 306 152 282 171Z" fill="#8d78c9"/>
    ${hub(118, 100, 15, ["#f0a079", "#ffc48a", "#fff0cf"])}${hub(164, 98, 9, ["#f0a079", "#ffc48a", "#fff0cf"])}${hub(278, 134, 26, ["#f0a079", "#ffc48a", "#fff0cf"])}${hub(316, 94, 11, ["#f0a079", "#ffc48a", "#fff0cf"])}
    <path d="M118 100Q142 66 164 98 214 172 278 134 306 120 316 94" fill="none" stroke="#fdf0ea" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round"/></g>
  ${plane(352, 48, 0.9, -28)}`);
