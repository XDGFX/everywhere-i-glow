import { clamp } from "../globe/vector";
import type { Light } from "../light";
import { lights } from "../map";
import { official } from "../places";
import { completes, isWhole, whole } from "../share";
import * as sound from "../sound";
import { continents, countBeen, country, percent, stayName } from "../tally";
import { flock } from "./birds";
import { about, arrive, drop, fitted, label, open } from "./country";
import { h, toast } from "./dom";
import { home, owe } from "./home";
import { badge, caps, nth } from "./pieces";
import { app, globe, island, isle, names, onBack, plus, shout, title, tuck } from "./stage";

/** Gets a celebration over with, while there is one. */
export let hurry: (() => void) | null = null;

/** Gathering itself takes this long, before the light bursts. In seconds. */
const GATHER = 0.45;
const SUN = { warm: ["#8a4f9e", "#e58a86", "#ffb878"], cool: ["#5f6fc0", "#8ea9ec", "#b9d3ff"] };
/** Slower than most at both ends. */
const soft = (v: number) => {
  const x = clamp(v);
  return x * x * x * (x * (6 * x - 15) + 10);
};
/** Past its end and back, like a spring. */
const spring = (x: number) => 1 + 2.6 * (x - 1) ** 3 + 1.6 * (x - 1) ** 2;
const quick = (x: number) => 1 - (1 - x) ** 2;

/** A sound and when it is due, in seconds. One that isn't `kept` is left out if a skip jumps over it. */
type Cue = { at: number; go: () => void; kept?: boolean };
function cues(all: Cue[]) {
  return (s: number) => {
    while (all.length && s >= all[0].at) {
      const { at, go, kept } = all.shift()!;
      if (kept || s - at < 0.3) go();
    }
  };
}

function news(l: Light, first: boolean) {
  if (first && official.has(l.country)) return `Your ${nth(countBeen(lights))} country`;
  if (first && l.country === "ATA") return `Your ${nth(continents(lights).filter((c) => c.lit).length)} continent`;
  return stayName(l);
}

/**
 * A place is lit: the island gathers itself, leaps and turns once round, light and paper fly, and a sun comes up behind
 * it. `was` is how much of the country was lit before, and `say` is told once it's over.
 */
export async function celebrate(l: Light, first: boolean, was: number, say: string) {
  // A country small enough to finish in one stay has the usual one.
  if (!first && !isWhole(was) && whole(l.country, lights)) return finale(l, say);
  const code = l.country, now = country(code, lights), cool = !!l.faint, line = title.querySelector("p")!, high = isle.clientHeight;
  const spreads = first || completes(l, lights);
  owe(l, first);
  names.replaceChildren();
  arrive();
  plus.classList.add("away");
  tuck();
  island.busy = true;
  shout.replaceChildren(caps(l.name), h("p", {}, news(l, first)));
  const rings = SUN[cool ? "cool" : "warm"].map((c) => h("i", { style: `background:${c}` })), sun = h("div", { className: "sun" }, ...rings);
  const behind = h("canvas", { className: "party" }), front = h("canvas", { className: "party" }), birds = globe.ball.calm ? null : flock(behind, front, cool, first ? 26 : 15);
  isle.before(sun, behind);
  shout.before(front);
  const prize = first ? h("div", { className: "won" }, badge(code)) : null;
  if (prize) shout.append(prize);

  const length = first ? 4.7 : 3.9, start = performance.now();
  let from: [number, number] | null = null, skipped = 0, settled = false;
  hurry = () => { skipped = Math.max(skipped, length - 1.1 - (performance.now() - start) / 1000); };
  onBack(function skip() {
    hurry?.();
    if (hurry) onBack(skip);
  });

  const hear = cues([
    { at: 0, go: () => sound.gather(GATHER) },
    { at: GATHER, go: () => sound.light(l, 1, first && !!birds), kept: true },
    { at: GATHER, go: () => sound.whoosh(1, 1.6) },
    ...(prize ? [{ at: GATHER + 1.1, go: sound.sticker }] : []),
  ]);
  const draw = (s: number) => {
    hear(s);
    const g = clamp(s / GATHER), gather = g * g * (3 - 2 * g), b = Math.max(0, s - GATHER), left = length - s, strength = soft((left - 0.25) / 0.6);
    const hop = (at: number, over: number) => Math.sin(Math.PI * clamp((b - at) / over)) ** 2, burst = b ? spring(clamp(b / 0.95)) : 0;
    island.yaw = (2 * Math.PI + 0.18) * soft(clamp(b / 2.3) ** 0.72) - 0.18 * gather;
    island.size = 1 - 0.2 * gather + (b ? 0.2 * soft(1 - left) : 0);
    island.bob = -0.07 * gather * (1 - soft(b / 0.3)) + 0.24 * hop(0, 0.95) + 0.04 * hop(0.9, 0.6);
    island.pulse = {
      id: l.id, fresh: first,
      reach: b ? 0.12 + 0.88 * burst : 1 - 0.88 * gather,
      bead: b ? 1 + 3.2 * (1 - clamp(b / 1.4)) ** 2 : 1 + 3.2 * gather,
      flood: spreads && b ? 3.4 * quick(clamp(b / 1.5)) : 0,
    };
    if (b && !from) {
      const [x, y] = island.place(l);
      from = [x, y + isle.offsetTop];
    }
    rings.forEach((ring, i) => {
      const late = (rings.length - 1 - i) * 0.1, p = clamp((b - 0.05 - late) / 0.7), out = soft((left - late) / 0.8);
      ring.style.transform = `scale(${(1.5 - 0.34 * i) * (1 - (1 - p) ** 3 * (1 - 0.9 * p)) * (0.62 + 0.38 * out)})`;
      ring.style.opacity = String(p ? out * [0.55, 0.6, 0.75][i] : 0);
    });
    if (!settled) line.textContent = now.been ? `${percent(was + (now.share - was) * quick(clamp(b / 1.5)))} lit` : now.note;
    shout.style.opacity = String(Math.min(clamp((b - 0.25) / 0.45), strength));
    shout.style.transform = `translateY(${14 * (1 - clamp((b - 0.25) / 0.6)) ** 2}px)`;
    birds?.(b, strength, from ?? [app.clientWidth / 2, high], [app.clientWidth / 2, isle.offsetTop + high * 0.5]);
    if (prize) {
      const p = clamp((b - 0.9) / 0.5);
      prize.style.transform = `rotate(${-4 + 14 * (1 - p)}deg) scale(${p ? spring(p) : 0})`;
    }
    // The sheet comes back up as the island settles.
    if (left < 0.55 && !settled) {
      settled = true;
      about(code);
    }
    island.redraw();
  };
  await new Promise<void>((end) => {
    const tick = (time: number) => {
      const s = globe.ball.calm ? length : Math.min(length, Math.max(0, time - start) / 1000 + skipped);
      draw(s);
      if (s < length && open === code) requestAnimationFrame(tick);
      else end();
    };
    requestAnimationFrame(tick);
  });

  hurry = null;
  for (const n of [sun, behind, front]) n.remove();
  shout.style.opacity = "0";
  shout.replaceChildren();
  if (open !== code) return void (say && toast(say));
  island.still();
  label();
  // With movement turned off there was nothing to see.
  if (say || globe.ball.calm) toast(say || `${l.name}. ${news(l, first)}.`);
}

/** When things happen in a finale, in seconds. The sun starts to rise as soon as it is black. */
const FINALE = { black: 0.9, spread: 4.2, spreadBy: 7.6, risen: 8.4, news: 7.4, end: 12 };
/** How far the country turns into view as the sun comes up, in degrees. */
const TURN = 38;
/**
 * A country is finished. Everything goes black, then day sweeps across the Earth as it turns to bring the country to the
 * middle, and light spreads from its newest place to every edge.
 */
async function finale(l: Light, say: string) {
  const code = l.country, name = country(code, lights).name, calm = globe.ball.calm, T = FINALE;
  const { lon, lat, zoom: near } = fitted(), wide = (1.2 * app.clientWidth) / island.span;
  const night = h("div", { className: "night" }), start = performance.now();
  let skipped = 0, away = false;
  hurry = () => { skipped = Math.max(skipped, T.end - 1.1 - (performance.now() - start) / 1000); };
  night.onclick = () => hurry?.();
  onBack(function skip() {
    hurry?.();
    if (hurry) onBack(skip);
  });
  plus.classList.add("away");
  tuck();
  shout.replaceChildren(caps(name), h("p", {}, "Lit from end to end"), h("div", { className: "won" }, badge(code)));
  const prize = shout.lastElementChild as HTMLElement;
  shout.before(night);

  const hear = cues([
    { at: 0, go: () => sound.finale("night", 2.8) },
    { at: T.black, go: () => sound.whoosh(0.7, 2.6) },
    { at: T.spread - 0.4, go: () => sound.finale("spread", 2.6) },
    ...Array.from({ length: 16 }, (_, i): Cue => {
      const at = T.spread + (T.spreadBy - T.spread) * (i / 16) ** 0.8;
      // One any later would cut short what is felt with the news.
      return { at, go: () => sound.glint(0.5 + i / 24, at < T.news ? (i + 1) / 16 : 0) };
    }),
    { at: T.news, go: () => { sound.finale("news", 3); sound.light(l); }, kept: true },
    { at: T.news + 1, go: sound.sticker },
  ].sort((a, b) => a.at - b.at));
  const draw = (s: number) => {
    hear(s);
    const since = (at: number, over: number) => clamp((s - at) / over), left = T.end - s;
    night.style.opacity = String(away ? 1 - since(T.black, 0.5) : soft(s / T.black));
    if (s < T.black) return;
    if (!away) {
      // Swapped while nothing can be seen.
      away = true;
      drop();
      void globe.slide(0, 1);
    }
    const e = soft(since(T.black, T.risen - T.black)), day = 0.2 + 0.8 * since(T.black, T.risen - T.black), spread = since(T.spread, T.spreadBy - T.spread);
    globe.finale({ lon: lon - TURN * (1 - e), lat: lat * (0.4 + 0.6 * e), zoom: near ** e }, day, l, wide, spread * (2 - spread));
    const told = since(T.news, 1.2);
    shout.style.opacity = String(Math.min(told, soft(left / 0.7)));
    shout.style.transform = `translateY(${14 * (1 - told) ** 2}px)`;
    const won = since(T.news + 0.7, 0.6);
    prize.style.transform = `rotate(${-4 + 14 * (1 - won)}deg) scale(${won ? spring(won) : 0})`;
  };
  await new Promise<void>((end) => {
    const tick = (time: number) => {
      const s = calm ? T.end : Math.min(T.end, Math.max(0, time - start) / 1000 + skipped);
      draw(s);
      if (s < T.end) requestAnimationFrame(tick);
      else end();
    };
    requestAnimationFrame(tick);
  });

  hurry = null;
  night.remove();
  shout.style.opacity = "0";
  shout.replaceChildren();
  home();
  if (say || calm) toast(say || `${name} is lit from end to end.`);
}
