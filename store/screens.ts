/** The phone screenshots: the whole app in a paper frame, with a caption in the bottom of it. */
import type { Page } from "playwright-core";
import { app, lift, look } from "./camera";
import { birds, draw, picture } from "./frame";

const W = 1080, H = 1920, EDGE = 46, FOOT = 270, WIDE = 420, SCALE = (W - 2 * EDGE) / WIDE, TALL = H - EDGE - FOOT;
const click = async (p: Page, what: string) => { await p.click(what); await p.waitForTimeout(1200); };
/** Scrolls the sheet to something, clear of the buttons that stay at its top. */
const scroll = async (p: Page, what: string, gap: number) => {
  await p.evaluate(([what, gap]) => { document.querySelector(what as string)!.scrollIntoView(); document.querySelector(".body")!.scrollTop -= gap as number; }, [what, gap]);
  await p.waitForTimeout(500);
};
/** Paper, then the same paper folded away from the light. */
const PEACH = ["#ffc893", "#f7b47c"], CREAM = ["#fdf0ea", "#f3dcd8"], PINK = ["#f7b0a4", "#ec9c96"], LILAC = ["#cfc3ea", "#bcaedd"], GOLD = ["#ffd98f", "#f9c871"], MINT = ["#bfe3cf", "#a8d3bf"], SKY = ["#bcd3fb", "#a5bfee"];
const SCREENS: { name: string; says: string; paper: string[]; moving?: boolean; go: (p: Page) => Promise<unknown> }[] = [
  { name: "1-globe", says: "Every trip leaves<br>a light on", paper: PEACH, go: (p) => look(p, { lon: 128, lat: 2, zoom: 1.05 }) },
  { name: "2-new", says: "New country?<br>Release the birds!", paper: CREAM, moving: true, go: async (p) => {
    await p.evaluate(() => (window as any).shoot.forget("ITA"));
    await lift(p, "ITA");
    await p.locator(".row", { hasText: "Rome" }).first().click();
    await p.waitForTimeout(1200);
    await p.click(".go");
    await p.waitForTimeout(2600);
  } },
  { name: "3-stay", says: "Fall for a place<br>and watch it glow", paper: PINK, go: async (p) => {
    await lift(p, "JPN");
    await p.locator(".row", { hasText: "Tokyo" }).first().click();
    await p.waitForTimeout(1500);
  } },
  { name: "4-stickers", says: "Come home<br>with a sticker", paper: LILAC, go: async (p) => {
    await click(p, ".tally");
    await scroll(p, ".continent", 58);
  } },
  { name: "5-country", says: "All those<br>road trips add up", paper: GOLD, go: (p) => lift(p, "AUS") },
  { name: "6-records", says: "So that’s why<br>you needed a coat", paper: SKY, go: async (p) => {
    await click(p, ".tally");
    await scroll(p, ".holds", 6);
  } },
  { name: "7-next", says: "So, where to next?", paper: MINT, go: (p) => look(p, { lon: 90, lat: 27, zoom: 2.1 }) },
];

export const screens = (out: string) => Promise.all(SCREENS.map(async ({ name, says, paper: [front, fold], moving, go }, i) => {
  const p = await app(WIDE, Math.ceil(TALL / SCALE), SCALE, moving);
  await go(p);
  const plain = await p.evaluate(() => (window as any).shoot.plain());
  if (plain.length) throw new Error(`${name} shows stickers with no scene yet: ${plain.join(", ")}`);
  const shot = picture(await p.screenshot());
  await p.close();
  const flip = i % 2 ? `transform="translate(${W} 0) scale(-1 1)"` : "";
  await draw(`${out}/${name}.jpg`, W, H, `<svg width="${W}" height="${H}" style="position:absolute;inset:0"><path d="M0 0H${W}V${H}H0Z" fill="${front}"/>
      <g ${flip}><path d="M0 ${H - 120}L420 ${H - 58} ${W} ${H - 170}V${H}H0Z" fill="${fold}"/>${birds([[88, H - 172, 1.25, -12], [W - 100, H - 96, 1, -20]])}</g></svg>
    <div style="position:absolute;left:${EDGE}px;top:${EDGE}px;width:${W - 2 * EDGE}px;height:${TALL}px;border-radius:54px;overflow:hidden"><img src="${shot}" style="display:block;width:100%"></div>
    <h1 style="position:absolute;inset:auto 0 0;height:${FOOT}px;display:grid;place-items:center;text-align:center;font:600 82px/1.06 Josefin;letter-spacing:-.015em;color:#3a2a63;padding-top:14px"><span>${says}</span></h1>`);
}));
