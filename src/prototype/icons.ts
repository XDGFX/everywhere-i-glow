// PROTOTYPE, throwaway: plain app icons (#8). bun src/prototype/icons.ts <out.html>
// Coastlines are drawn by hand from a few points, so they stay clean at launcher size.
type P = [number, number];
const AUS: P[][] = [[[113.5, -26], [114, -22], [122, -18], [126, -14], [131, -12], [136.5, -12.2], [139, -17.5], [142.5, -11], [146.5, -19], [153.3, -26.5], [150.5, -35.5], [146, -39], [140, -37.5], [137, -33.5], [131, -31.5], [124, -33.2], [115.5, -34.5]], [[145, -41.3], [148.4, -41.3], [146.8, -44]]];
const NZL: P[][] = [[[172.7, -34.4], [175.6, -36.6], [178.6, -37.7], [177, -39.6], [175.2, -41.6], [173.7, -39.4], [174.7, -38.1]], [[172.6, -40.6], [174.3, -41.7], [173, -43.9], [170.7, -45.9], [168.6, -46.7], [166.4, -45.9], [170.4, -42.9]]];
/** The outline fitted into a square of half-size s round x, y. */
const cut = (shape: P[][], x: number, y: number, s: number, fill: string, round = 0.09) => {
  const mid = shape.flat().reduce((n, p) => n + p[1], 0) / shape.flat().length, k = Math.cos((mid * Math.PI) / 180), all = shape.flat().map(([a, b]) => [a * k, -b]), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], z = (2 * s) / Math.max(x1 - x0, y1 - y0);
  return `<path d="${shape.map((r) => "M" + r.map(([a, b]) => `${(x + (a * k - (x0 + x1) / 2) * z).toFixed(1)} ${(y + (-b - (y0 + y1) / 2) * z).toFixed(1)}`).join("L") + "Z").join("")}" fill="${fill}" stroke="${fill}" stroke-width="${s * round}" stroke-linejoin="round"/>`;
};
const sky = `<rect width="100" height="100" fill="url(#sky)"/>`, night = `<rect width="100" height="100" fill="#31265f"/>`, disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const icons: [string, string][] = [
  ["Australia, on its own", sky + cut(AUS, 53, 54.5, 29, "#54336f") + cut(AUS, 50, 50.5, 29, "#fdf0ea")],
  ["New Zealand, on its own", sky + cut(NZL, 53, 54, 30, "#54336f", 0.12) + cut(NZL, 50, 50, 30, "#fdf0ea", 0.12)],
  ["Australia on a plain globe", sky + disc(50, 50, 34, "#3b2f8f") + cut(AUS, 50, 51, 19, "#ffe3b4")],
  ["First light", night + disc(50, 50, 31, "#ffc48a") + `<g clip-path="url(#globe)">${disc(57, 57, 33, "#4b3c96")}</g>`],
];
const at = (i: number, x: number, y: number, s: number, clip: string) => `<g transform="translate(${x},${y}) scale(${s / 100})"><g clip-path="url(#${clip})">${icons[i][1]}</g></g>`;
await Bun.write(process.argv[2], `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#f1eaf3}svg{display:block;width:412px;height:892px;font:600 16px Figtree,system-ui}</style><svg viewBox="0 0 412 892"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#4a2f86"/><stop offset=".55" stop-color="#b5668f"/><stop offset="1" stop-color="#f7b9a4"/></linearGradient><clipPath id="mask"><circle cx="50" cy="50" r="50"/></clipPath><clipPath id="square"><rect width="100" height="100" rx="24"/></clipPath><clipPath id="globe"><circle cx="50" cy="50" r="31"/></clipPath></defs>${icons.map(([n], i) => { const y = 44 + i * 168; return `<text x="40" y="${y - 10}" fill="#3a2a63">${i + 1}. ${n}</text>${at(i, 40, y, 128, "mask")}${at(i, 226, y + 36, 56, "mask")}${at(i, 322, y + 44, 40, "square")}`; }).join("")}</svg>`);
