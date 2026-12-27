/** The app itself, with its globe within reach of the camera. */
import "../src/main";
const woken = setInterval(async () => {
  if (document.querySelector("#wake")) return;
  clearInterval(woken);
  // Only now, because these read the map as they load.
  const { lift } = await import("../src/ui/country"), { globe } = await import("../src/ui/stage"), map = await import("../src/map");
  const { SCENES } = await import("../src/ui/scenes"), { countryName } = await import("../src/places");
  /** Makes a country one they've never been to. */
  const forget = (code: string) => { for (const l of map.lights.filter((l) => l.country === code)) map.remove(l); };
  const drawn = new Set(Object.keys(SCENES).map((code) => countryName.get(code)));
  /** The stickers on screen that are only a stand-in. */
  const plain = () => [...document.querySelectorAll(".sticker[aria-label]")].filter((s) => { const { top, bottom } = s.getBoundingClientRect(); return bottom > 0 && top < innerHeight; }).map((s) => s.getAttribute("aria-label")!).filter((name) => !drawn.has(name));
  Object.assign(window, { shoot: { globe, lift, forget, plain } });
}, 50);
