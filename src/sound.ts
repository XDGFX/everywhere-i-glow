import type { Light } from "./light";
import type { Feel } from "./trips";

// Every sound is made as it plays, so there are no recordings to bundle.

/** Where the browser keeps whether sounds are on. */
const KEY = "have-been.sound";
/** Notes for lights, as MIDI numbers. Any of them sound right together, however they overlap. */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91];
/** The chords under each part of a finale. */
const CHORDS = { night: [41, 53, 57, 60, 64], spread: [43, 55, 59, 62], news: [48, 55, 60, 64] };
/** The chords the music goes round, one to a bar, and how long a bar is in seconds. */
const TUNE = [[48, 55, 60, 64], [43, 55, 59, 62], [45, 57, 60, 64], [41, 53, 57, 60, 64], [48, 55, 60, 64], [40, 55, 59, 64], [41, 53, 57, 60, 64], [43, 55, 60, 62]], BAR = 3.6;
/** How long after the last touch or sound the music fades out, and how long that takes, in milliseconds. */
const IDLE = 120000, FADE = 3000;

type Desk = { ctx: AudioContext; dry: AudioNode; wet: AudioNode; noise: AudioBuffer };
/** What the music plays through, so it can be turned down by itself. `timer` is for the next bar, while it plays. */
type Band = Desk & { dry: GainNode; wet: GainNode; timer?: ReturnType<typeof setTimeout> };
let desk: Desk | null = null, band: Band | null = null, idle: ReturnType<typeof setTimeout>;
/** Whether the browser has let any sound out yet, which takes a touch. */
let allowed = false;

// Reading storage throws where a browser blocks it.
let on = true;
try { on = localStorage.getItem(KEY) !== "off"; } catch {}
export const isOn = () => on;
export async function turn(to: boolean) {
  on = to;
  try { localStorage.setItem(KEY, to ? "on" : "off"); } catch {}
  if (on) await wake();
  else hush();
}
/** Whether an Android phone is on silent, because an iPhone mutes the page by itself. */
export const muted = () => !!window.Android?.silent();

function build(): Desk {
  const ctx = new AudioContext(), rate = ctx.sampleRate;
  const room = ctx.createBuffer(2, rate * 2.6, rate), noise = ctx.createBuffer(1, rate * 2, rate), specks = noise.getChannelData(0);
  for (const side of [0, 1]) {
    const d = room.getChannelData(side), soft = 1 - Math.exp((-2 * Math.PI * 4200) / rate);
    for (let i = 0, v = 0; i < d.length; i++) {
      v += (Math.random() * 2 - 1 - v) * soft;
      d[i] = v * Math.exp(-i / rate / 0.62) * Math.min(1, i / rate / 0.012);
    }
  }
  for (let i = 0; i < specks.length; i++) specks[i] = Math.random() * 2 - 1;
  const dry = ctx.createGain(), wet = ctx.createConvolver(), limit = ctx.createDynamicsCompressor();
  wet.buffer = room;
  dry.connect(limit);
  wet.connect(limit).connect(ctx.destination);
  return { ctx, dry, wet, noise };
}
/** Gets the speaker ready, and starts the music unless they are playing some of their own. */
async function wake() {
  if (!on) return;
  if (!desk) {
    // Plays over the person's music on an iPhone instead of stopping it.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "ambient";
    const theirs = window.Android?.playing();
    desk = build();
    if (!theirs) band = join(desk);
  }
  // Even if it says it's running, because it may be about to stop.
  clearTimeout(idle);
  idle = setTimeout(rest, IDLE);
  const b = band;
  try { await desk.ctx.resume(); } catch { return; }
  allowed = true;
  if (b && b === band && !b.timer) start(b);
}
/** Fades the music out, then lets the speaker go. */
function rest() {
  if (band) {
    clearTimeout(band.timer);
    band.timer = undefined;
    level(band, 0, band.ctx.currentTime, FADE / 5000);
  }
  idle = setTimeout(() => void desk?.ctx.suspend(), FADE);
}
/** Stops everything, so nothing is left to finish when the app comes back. */
function hush() {
  clearTimeout(idle);
  clearTimeout(band?.timer);
  void desk?.ctx.close();
  desk = band = null;
}
// A finger going down doesn't count as a touch to a browser, but one coming up does.
for (const e of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(e, () => void wake(), { capture: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });

/** Plays something from when `make` is told, unless sound is off. The phone taps along with `feel` even then, because it has a setting of its own. */
function play(make: (d: Desk, at: number) => void, feel?: Feel) {
  if (feel && !document.hidden) window.Android?.feel(feel);
  // Anything made before sound is allowed would wait, and then play all at once.
  if (!on || !allowed || document.hidden || muted()) return;
  void wake();
  make(desk!, desk!.ctx.currentTime + 0.01);
}

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Where a sound goes: how loud, how far to one side from -1 to 1, and how much of it the room gives back. */
function out({ ctx, dry, wet }: Desk, volume: number, pan: number, room: number) {
  const level = ctx.createGain(), side = ctx.createStereoPanner(), send = ctx.createGain();
  level.gain.value = volume;
  side.pan.value = pan;
  send.gain.value = room;
  level.connect(side).connect(dry);
  side.connect(send).connect(wet);
  return level;
}
/** Up quickly, then dying away. `fade` is how long it takes to lose about two thirds, in seconds. */
function struck({ ctx }: Desk, at: number, attack: number, fade: number, peak = 1) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.setTargetAtTime(0, at + attack, fade);
  return g;
}
function wave({ ctx }: Desk, type: OscillatorType, f: number, at: number, length: number) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.start(at);
  o.stop(at + length);
  return o;
}
function hiss({ ctx, noise }: Desk, type: BiquadFilterType, f: number, at: number, length: number) {
  const n = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
  n.buffer = noise;
  n.loop = true;
  filter.type = type;
  filter.frequency.value = f;
  filter.Q.value = 0.7;
  n.connect(filter);
  n.start(at, Math.random());
  n.stop(at + length);
  return filter;
}

function bell(d: Desk, note: number, at: number, volume: number, fade = 1.1, pan = 0, room = 0.9) {
  const f = hz(note), length = fade * 6, body = struck(d, at, 0.004, fade), over = struck(d, at, 0.004, 0.24, 0.35), bite = d.ctx.createGain();
  const main = wave(d, "sine", f, at, length), strike = wave(d, "sine", f * 3.01, at, 1);
  bite.gain.setValueAtTime(1.6 * f * 3.01, at);
  bite.gain.setTargetAtTime(0, at, 0.12);
  strike.connect(bite).connect(main.frequency);
  main.connect(body);
  wave(d, "sine", f * 2.002, at, 2).connect(over);
  const to = out(d, volume, pan, room);
  body.connect(to);
  over.connect(to);
}
/** Air moving, from one pitch to another. `shape` is how loud it is along the way, from 0 to 1. */
function air(d: Desk, from: number, to: number, at: number, volume: number, length: number, shape: (t: number) => number) {
  const n = hiss(d, "bandpass", from, at, length), g = d.ctx.createGain();
  n.frequency.setValueAtTime(from, at);
  n.frequency.linearRampToValueAtTime(to, at + length);
  g.gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => shape(i / 32)), at, length);
  n.connect(g).connect(out(d, volume, 0, 0.4));
}
function boom(d: Desk, at: number, volume: number, fade: number) {
  const f = wave(d, "triangle", 150, at, fade * 6), to = out(d, volume, 0, 0.35);
  // Not as low as it could go, because a phone's speaker would lose it.
  f.frequency.setValueAtTime(150, at);
  f.frequency.setTargetAtTime(58, at, 0.07);
  f.connect(struck(d, at, 0.003, fade)).connect(to);
  hiss(d, "lowpass", 420, at, fade * 4).connect(struck(d, at, 0.002, fade * 0.5, 0.8)).connect(to);
}
function pluck(d: Desk, note: number, at: number, volume: number, fade: number, pan = 0, room = 0.35) {
  const f = hz(note), soft = d.ctx.createBiquadFilter();
  soft.frequency.setValueAtTime(f * 7, at);
  soft.frequency.setTargetAtTime(f, at, fade / 2);
  wave(d, "triangle", f, at, fade * 7).connect(soft).connect(struck(d, at, 0.004, fade)).connect(out(d, volume, pan, room));
}
function pad(d: Desk, chord: number[], at: number, volume: number, length: number) {
  const g = d.ctx.createGain(), soft = d.ctx.createBiquadFilter(), end = at + length + 1.5;
  soft.frequency.value = 1500;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(1 / chord.length, at + 0.7);
  g.gain.setValueAtTime(1 / chord.length, at + length);
  g.gain.linearRampToValueAtTime(0, end);
  for (const note of chord) for (const cents of [-7, 6]) {
    const o = wave(d, "sawtooth", hz(note), at, end - at);
    o.detune.value = cents;
    o.connect(soft);
  }
  const to = out(d, volume, 0, 0.6);
  soft.connect(g).connect(to);
  return to;
}

// The music
function join(d: Desk): Band {
  const dry = d.ctx.createGain(), wet = d.ctx.createGain();
  dry.gain.value = wet.gain.value = 0;
  dry.connect(d.dry);
  wet.connect(d.wet);
  return { ...d, dry, wet };
}
/** Turns the music up or down. `over` is how long it takes to get about two thirds of the way, in seconds. */
function level(b: Band, to: number, at: number, over: number) {
  for (const g of [b.dry, b.wet]) g.gain.setTargetAtTime(to, at, over);
}
/** Goes round the chords for as long as it's let, never quite the same way twice. */
function start(b: Band) {
  const { ctx } = b;
  let n = 0, next = ctx.currentTime + 0.1;
  level(b, 1, next, 1.5);
  const go = () => {
    next = Math.max(next, ctx.currentTime + 0.05);
    if (!muted()) bar(b, TUNE[n % TUNE.length], next);
    n++;
    next += BAR;
    b.timer = setTimeout(go, (next - ctx.currentTime - 0.5) * 1000);
  };
  go();
}
function bar(b: Band, [low, ...chord]: number[], at: number) {
  pad(b, [low + 12, ...chord], at, 0.07, BAR);
  pluck(b, low, at, 0.09, 1.1, 0, 0.1);
  [0, 1, 2, 3, 2, 1, 2, 3].forEach((s, i) => {
    if (i && Math.random() < 0.4) return;
    pluck(b, chord[s % chord.length] + (s ? 12 : 0), at + (i * BAR) / 8 + Math.random() * 0.02, 0.03 + 0.025 * Math.random(), 0.7, 0.08 * s - 0.25, 0.7);
  });
  if (Math.random() < 0.35) bell(b, SCALE[Math.floor(Math.random() * 6)], at + (BAR / 8) * (3 + Math.floor(Math.random() * 4)), 0.03, 1.4, Math.random() - 0.5, 1.4);
}

// What happens on the map
/** The dial settling on a stay: higher for longer. */
export const tick = (stay: number, faint = false) => play((d, at) => pluck(d, SCALE[stay] - (faint ? 12 : 0), at, 0.22, 0.09), "tick");
/** A place lighting up. The longer the stay, the further the bells climb. Somewhere not remembered is low and slow. */
export const light = ({ stay, faint }: Pick<Light, "stay" | "faint">, volume = 1) => play((d, at) => {
  if (faint) {
    bell(d, SCALE[1] - 12, at, 0.24 * volume, 1.4, 0, 1.6);
    return bell(d, SCALE[2] - 12, at + 0.12, 0.14 * volume, 1.4, 0.4, 1.6);
  }
  bell(d, SCALE[0] - 12, at, 0.16 * volume, 0.8, 0, 0.7);
  for (let i = 0; i <= stay; i++) bell(d, SCALE[i], at + i * 0.075, (0.26 - 0.02 * i) * volume, 1.1, 0.5 * Math.sin(i * 2.4));
}, volume < 1 ? undefined : "light");
/** One of many lights coming on. */
export const glint = (volume = 1) => play((d, at) =>
  bell(d, SCALE[Math.floor(Math.random() * SCALE.length)], at, 0.13 * volume, 0.8, Math.random() - 0.5));
/** A sticker being stuck on. */
export const sticker = () => play((d, at) => {
  boom(d, at, 0.12, 0.06);
  [5, 7, 8].forEach((n, i) => bell(d, SCALE[n], at + 0.05 + i * 0.09, 0.13, 0.9, i * 0.3 - 0.3));
}, "sticker");
/** Something about to burst. */
export const gather = (length: number) => play((d, at) => air(d, 900, 3600, at, 0.12, length, (t) => t ** 2.5));
/** Something moving past. */
export const whoosh = (volume = 1, length = 0.6) => play((d, at) => air(d, 500, 1500, at, 0.26 * volume, length, (t) => Math.sin(Math.PI * t) ** 2));
/** A country dropping back onto the globe. */
export const land = () => play((d, at) => boom(d, at, 0.3, 0.09), "land");
/** A light going out. */
export const dark = () => play((d, at) => {
  const o = wave(d, "sine", 520, at, 0.8);
  o.frequency.setValueAtTime(520, at);
  o.frequency.exponentialRampToValueAtTime(65, at + 0.5);
  o.connect(struck(d, at, 0.004, 0.12)).connect(out(d, 0.25, 0, 0.4));
}, "dark");
let under: GainNode | null = null;
/** A part of a finale, which takes over from the one before. The music makes way until the last. */
export const finale = (part: keyof typeof CHORDS, length: number) => play((d, at) => {
  under?.gain.setTargetAtTime(0, under.context.currentTime, 0.4);
  if (part !== "spread") boom(d, at, 0.35, 0.5);
  under = pad(d, CHORDS[part], at, 0.2, length);
  if (!band) return;
  if (part === "night") level(band, 0, at, 0.3);
  if (part === "news") level(band, 1, at + length, 1);
});
