import { countryName, here } from "../places";
import { lights } from "../map";
import { visit, swiping } from "./country";
import { door } from "./door";
import { home } from "./home";
import { app, globe, goBack, onPlus, onTally, showing } from "./stage";
import { stats } from "./stats";

const SUNRISE = 6500;
/** Where to start for someone whose time zone has no town of its own. */
const SOMEWHERE = { lon: 134, lat: -25 };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Black, then stars round the Earth's outline, then the sun comes round from behind, over roughly where they are.
 * Until someone touches it, the globe drifts closer.
 */
export async function rise(progress: (share: number) => void, wake: HTMLElement) {
  const { lon, lat } = here() ?? [...lights].sort((a, b) => b.stay - a.stay)[0] ?? SOMEWHERE;
  let touched = false;
  const touch = () => {
    touched = true;
    app.classList.remove("asleep", "dawn");
    globe.stop();
  };
  onPlus(door);
  onTally(stats);
  swiping();
  const at = (x: number, y: number) => {
    const code = globe.country(x, y);
    return code && countryName.has(code) ? code : undefined;
  };
  globe.onPress = (x, y) => (showing() ? undefined : at(x, y));
  globe.onTap = (x, y) => {
    if (showing() === "door") return void goBack();
    const code = showing() ? undefined : at(x, y);
    if (code) void visit(code, home);
  };

  globe.ball.look(lon, lat, 1);
  globe.dark();
  await globe.load(progress);
  wake.classList.add("made");
  await wait(420);
  for (const e of ["pointerdown", "keydown", "wheel"]) addEventListener(e, touch, { once: true, capture: true });
  wake.classList.add("up");
  setTimeout(() => wake.remove(), 1900);
  await wait(1300);
  globe.sunrise(SUNRISE, () => touched);
  if (touched) return;
  globe.drift({ lon, lat, zoom: 3.2 }, 48000);
  await wait(3400);
  if (touched) return;
  app.classList.replace("asleep", "dawn");
  await wait(1700);
  app.classList.remove("dawn");
}
