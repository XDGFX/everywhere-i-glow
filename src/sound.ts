import type { Light } from "./light";
import type { Feel } from "./trips";

// Every sound is made by the page itself, so there are no recordings to bundle.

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

type Desk<C = BaseAudioContext> = { ctx: C; dry: AudioNode; wet: AudioNode; noise: AudioBuffer };
/** What the music plays through, so it can be turned down by itself. `source` is there while it plays. */
type Band = { ctx: AudioContext; gain: GainNode; source?: AudioBufferSourceNode };
let desk: Desk<AudioContext> | null = null, band: Band | null = null, idle: ReturnType<typeof setTimeout>;
/** Whether the browser has let any sound out yet, which takes a touch. */
let allowed = false;
/** Whether the opening glow is still to come. */
let opening = false;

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

function build<C extends BaseAudioContext>(ctx: C, to: AudioNode): Desk<C> {
  const rate = ctx.sampleRate;
  const room = ctx.createBuffer(2, rate * 2.6, rate), noise = ctx.createBuffer(1, rate * 2, rate), specks = noise.getChannelData(0);
  for (const side of [0, 1]) {
    const d = room.getChannelData(side), soft = 1 - Math.exp((-2 * Math.PI * 4200) / rate);
    for (let i = 0, v = 0; i < d.length; i++) {
      v += (Math.random() * 2 - 1 - v) * soft;
      d[i] = v * Math.exp(-i / rate / 0.62) * Math.min(1, i / rate / 0.012);
    }
  }
  for (let i = 0; i < specks.length; i++) specks[i] = Math.random() * 2 - 1;
  const dry = ctx.createGain(), wet = ctx.createConvolver();
  wet.buffer = room;
  dry.connect(to);
  wet.connect(to);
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
    // A little slower to answer, so a busy phone has time to keep up.
    const ctx = new AudioContext({ latencyHint: "balanced" }), limit = ctx.createDynamicsCompressor();
    limit.connect(ctx.destination);
    desk = build(ctx, limit);
    if (!theirs) {
      band = { ctx, gain: ctx.createGain() };
      band.gain.gain.value = 0;
      band.gain.connect(limit);
    }
  }
  clearTimeout(idle);
  idle = setTimeout(rest, IDLE);
  const b = band;
  // Even if it says it's running, because it may be about to stop.
  try { await desk.ctx.resume(); } catch { return; }
  allowed = true;
  const first = opening;
  opening = false;
  if (first) void glow();
  if (!b || b !== band) return;
  if (muted()) stop(b);
  else if (!b.source) void start(b, first ? 4 : 0);
}
/** Fades the music out, then lets the speaker go. */
function rest() {
  if (band) stop(band);
  idle = setTimeout(() => void desk?.ctx.suspend(), FADE);
}
/** Stops everything, so nothing is left to finish when the app comes back. */
function hush() {
  clearTimeout(idle);
  opening = false;
  if (band) band.source = undefined;
  void desk?.ctx.close();
  desk = band = null;
}
// A finger going down doesn't count as a touch to a browser, but one coming up does.
for (const e of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(e, () => void wake(), { capture: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });

/** Plays something from when `make` is told, unless sound is off. The phone taps along with `feel` even then, because it has a setting of its own. */
function play(make: (d: Desk<AudioContext>, at: number) => void, feel?: Feel) {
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

// Made ahead, because making them live takes more than a phone can spare while the globe is moving
/** Renders something once, at a rate low enough to be quick and small. */
async function bake(seconds: number, make: (d: Desk) => void) {
  const ctx = new OfflineAudioContext(2, seconds * 24000, 24000);
  make(build(ctx, ctx.destination));
  return ctx.startRendering();
}
let baked: { tune: Promise<AudioBuffer>; glow: Promise<AudioBuffer> } | null = null;
/** Makes the music and the opening glow, the first time either is needed. */
function ready() {
  if (baked) return baked;
  // One at a time, because the glow is wanted first.
  const glow = bake(8, sunrise);
  return (baked = { glow, tune: glow.then(tune) });
}

/** Twice round the chords, never quite the same way. What is still ringing at the end is carried round to the start. */
async function tune() {
  const bars = [...TUNE, ...TUNE], length = bars.length * BAR, all = await bake(length + 8, (d) => bars.forEach((chord, i) => bar(d, chord, i * BAR)));
  for (const side of [0, 1]) {
    const x = all.getChannelData(side), end = Math.round(length * all.sampleRate);
    for (let i = end; i < x.length; i++) x[i - end] += x[i];
  }
  return all;
}
function bar(d: Desk, [low, ...chord]: number[], at: number) {
  pad(d, [low + 12, ...chord], at, 0.07, BAR);
  pluck(d, low, at, 0.09, 1.1, 0, 0.1);
  [0, 1, 2, 3, 2, 1, 2, 3].forEach((s, i) => {
    if (i && Math.random() < 0.4) return;
    pluck(d, chord[s % chord.length] + (s ? 12 : 0), at + (i * BAR) / 8 + Math.random() * 0.02, 0.03 + 0.025 * Math.random(), 0.7, 0.08 * s - 0.25, 0.7);
  });
  if (Math.random() < 0.35) bell(d, SCALE[Math.floor(Math.random() * 6)], at + (BAR / 8) * (3 + Math.floor(Math.random() * 4)), 0.03, 1.4, Math.random() - 0.5, 1.4);
}
/** A chord that opens out as the sun comes round, with bells catching the light. */
function sunrise(d: Desk) {
  air(d, 300, 1800, 0, 0.1, 3.2, (t) => Math.sin(Math.PI * t) ** 2);
  pad(d, [48, 55], 0, 0.16, 3.4);
  pad(d, [60, 64, 67], 0.7, 0.16, 2.9);
  pad(d, [71, 74, 76], 1.5, 0.1, 2.2);
  [0, 2, 3, 5, 7].forEach((n, i) => bell(d, SCALE[n], 1.5 + i * 0.22, 0.07 + 0.01 * i, 1.3, 0.25 * i - 0.5, 1.5));
}

function level(b: Band, to: number, at: number, over: number) {
  b.gain.gain.setTargetAtTime(to, at, over);
}
/** Starts the music once it is made, after `wait` seconds. */
async function start(b: Band, wait: number) {
  const s = (b.source = b.ctx.createBufferSource());
  s.buffer = await ready().tune;
  if (b.source !== s) return;
  s.loop = true;
  s.loopEnd = TUNE.length * 2 * BAR;
  s.connect(b.gain);
  s.start(b.ctx.currentTime + wait);
  level(b, 1, b.ctx.currentTime + wait, 1.5);
}
function stop(b: Band) {
  const { source, ctx } = b;
  b.source = undefined;
  level(b, 0, ctx.currentTime, FADE / 5000);
  // It has nothing to stop until it has been made.
  if (source?.buffer) source.stop(ctx.currentTime + FADE / 1000);
}
/** Gets a head start while the globe loads. */
export const prepare = () => { if (on) ready(); };
/** The app opening. A browser that wants a touch first gets it then. */
export function open() {
  if (!on) return;
  opening = true;
  void wake();
}
async function glow() {
  const buffer = await ready().glow;
  play(({ ctx, dry }, at) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    const soft = ctx.createGain();
    soft.gain.value = 0.65;
    s.connect(soft).connect(dry);
    s.start(at);
  });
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
