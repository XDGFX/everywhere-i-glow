import { clamp } from "../globe/vector";
import type { Light } from "../light";
import { lights } from "../map";
import { official } from "../places";
import { completes } from "../share";
import { continents, countBeen, country, percent, stayName } from "../tally";
import { flock } from "./birds";
import { about, arrive, label, open } from "./country";
import { h, toast } from "./dom";
import { owe } from "./home";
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

  const draw = (s: number) => {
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
