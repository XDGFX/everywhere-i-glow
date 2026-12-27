import { chromium, type Page } from "playwright-core";

const CHROME = process.env.CHROME ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
export const close = () => browser.close();
export const page = (width: number, height: number, deviceScaleFactor: number, moving = false) =>
  browser.newPage({ viewport: { width, height }, deviceScaleFactor, bypassCSP: true, reducedMotion: moving ? "no-preference" : "reduce", locale: "en-AU", timezoneId: "Australia/Sydney" });

/** Opens the app in the morning light, with everything still unless `moving`. */
export async function app(width: number, height: number, scale: number, moving = false) {
  const p = await page(width, height, scale, moving);
  p.on("pageerror", (e) => console.error(e.message));
  // The same birds every time.
  await p.addInitScript(() => { let n = 11; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; });
  await p.goto(`file://${import.meta.dir}/../dist/store.html`);
  await p.waitForFunction("window.shoot && !document.querySelector('#wake')", null, { timeout: 90000 });
  await p.mouse.click(2, 2);
  await p.waitForTimeout(1500);
  return p;
}
type Look = { lon: number; lat: number; zoom: number; up?: number };
export async function look(p: Page, { lon, lat, zoom, up = 0 }: Look) {
  await p.evaluate(({ lon, lat, zoom, up }) => {
    const { globe } = (window as any).shoot;
    globe.stop();
    globe.ball.look(lon, lat, zoom);
    void globe.slide(up, 1);
    globe.redraw();
  }, { lon, lat, zoom, up });
  await p.waitForTimeout(1200);
}
export async function lift(p: Page, code: string) {
  await p.evaluate((code) => void (window as any).shoot.lift(code), code);
  await p.waitForTimeout(1500);
}
