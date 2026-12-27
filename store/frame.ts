import { readFileSync } from "node:fs";
import { page } from "./camera";

const font = (file: string) => `data:font/woff2;base64,${readFileSync(`${import.meta.dir}/../node_modules/@fontsource${file}-normal.woff2`).toString("base64")}`;
const STYLE = `<style>
@font-face{font-family:Figtree;font-weight:300 900;src:url(${font("-variable/figtree/files/figtree-latin-wght")})}
@font-face{font-family:Josefin;font-weight:600;src:url(${font("/josefin-sans/files/josefin-sans-latin-600")})}
@font-face{font-family:Josefin;font-weight:100;src:url(${font("/josefin-sans/files/josefin-sans-latin-100")})}
*{box-sizing:border-box;margin:0}body{overflow:hidden;position:relative;color:#fdf0ea;font-family:Figtree}</style>`;
export const picture = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`;

/** Folded paper birds, each at x, y, this big and turned this far. */
export const birds = (all: [number, number, number, number][]) => all.map(([x, y, size, turn]) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">
  <path d="M-6 4-30 -30 10 -4Z" fill="#c3b6e0"/><path d="M-34 14-6 4 22 2 6 16Z" fill="#fdf0ea"/><path d="M-6 4 14 -38 22 2Z" fill="#fff"/><path d="M22 2 36 -6 30 4 20 7Z" fill="#e58a86"/></g>`).join("");

/** Draws some HTML at exactly this many pixels. */
export async function draw(out: string, width: number, height: number, html: string) {
  const p = await page(width, height, 1);
  await p.setContent(STYLE + html);
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
  await p.screenshot({ path: out, type: "jpeg", quality: 94 });
  await p.close();
}
