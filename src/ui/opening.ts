import { countryName, here } from "../places";
import { lights } from "../map";
import * as sound from "../sound";
import { lift, swiping } from "./country";
import { door } from "./door";
import { home } from "./home";
import { app, globe, goBack, onPlus, onTally, showing } from "./stage";
import { stats } from "./stats";
import { leaveWelcome } from "./welcome";

const SUNRISE = 4500;
/** Where to start for someone whose time zone has no town of its own. */
const SOMEWHERE = { lon: 134, lat: -25 };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Black, then the sun comes round from behind the Earth, over roughly where they are.
 * Until someone touches it, the globe drifts closer, or turns on a wide screen.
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
  globe.onPass = (code) => {
    const some = lights.filter((l) => l.country === code);
    if (some.length) sound.pass(code, some.every((l) => l.faint));
  };
  globe.onPress = (x, y) => (showing() ? undefined : at(x, y));
  globe.onTap = (x, y) => {
    if (showing() === "door") return void goBack();
    const code = showing() ? undefined : at(x, y);
    if (!code) return;
    leaveWelcome();
    void lift(code, home);
  };

  globe.ball.look(lon, lat, 1);
  globe.dark();
  sound.prepare();
  await globe.load(progress);
  wake.classList.add("made");
  for (const e of ["pointerdown", "keydown", "wheel"]) addEventListener(e, touch, { once: true, capture: true });
  wake.classList.add("up");
  setTimeout(() => wake.remove(), 1000);
  sound.open();
  globe.sunrise(SUNRISE, () => touched);
  if (touched) return;
  // On a wide screen it would soon cover the count if it came closer.
  if (app.clientWidth > app.clientHeight) globe.roam();
  else globe.drift({ lon, lat, zoom: 3.2 }, 48000);
  await wait(1500);
  if (touched) return;
  app.classList.replace("asleep", "dawn");
  await wait(900);
  app.classList.remove("dawn");
}
