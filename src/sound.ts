import { STAYS, type Light } from "./light";
import type { Feel } from "./trips";

// Every sound is made by the page itself, so there are no recordings to bundle.

/** Where the browser keeps how loud each part is: the music, a comma, then the sounds. It was once "on" or "off" for both. */
const KEY = "have-been.sound";
/** How loud each part is to begin with, from 0, which is silent, to 100. Sounds start higher because they would distort if they went much louder. */
export const USUAL = { music: 50, sounds: 70 };
/** How much each part is turned up at its usual volume, over how it was made. */
const BOOST = { music: 1.5, sounds: 1 };
/** Notes for lights, as MIDI numbers. Any of them sound right together, however they overlap. */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91];
/** The chords under each part of a finale. */
const CHORDS = { night: [41, 53, 57, 60, 64], spread: [43, 55, 59, 62], news: [48, 55, 60, 64] };
/** The music, a bar at a time: a chord, mostly wistful ones, and the two notes of the tune over it. Then how long a bar is, in seconds. */
const TUNE: [chord: number[], tune: number[]][] = [
  [[45, 55, 59, 60, 64], [76, 71]], [[41, 57, 60, 64], [72, 69]], [[40, 55, 60, 67], [67, 72]], [[40, 55, 59, 62], [71, 67]],
  [[38, 57, 60, 64, 65], [77, 76]], [[45, 57, 60, 64], [72, 69]], [[41, 57, 60, 64, 67], [67, 69]], [[43, 57, 60, 62], [74, 71]],
], BAR = 8;
/** Chords for countries, as the notes of an octave from C, with the root first. */
const KIN = { am: [9, 0, 4, 7], c: [0, 4, 7, 11], dm: [2, 5, 9, 0], em: [4, 7, 11, 2], f: [5, 9, 0, 4], g: [7, 11, 2, 4] };
/** Which of them sit well over each bar of the music. */
const OVER: (keyof typeof KIN)[][] = [["am", "c", "em"], ["f", "am", "dm", "c"], ["c", "em", "am", "g"], ["em", "g", "c"], ["dm", "f", "am", "c"], ["am", "f", "c", "em"], ["f", "dm", "c", "am"], ["g", "dm", "em"]];
/** How long after the last touch or sound the music fades out, and how long that takes, in milliseconds. */
const IDLE = 120000, FADE = 3000;

type Desk<C = BaseAudioContext> = { ctx: C; dry: AudioNode; wet: AudioNode; noise: AudioBuffer };
/** What the music plays through, so it can be turned down by itself. `source` is there while it plays, and `began` is when that started. */
type Band = { ctx: AudioContext; gain: GainNode; source?: AudioBufferSourceNode; began?: number };
export type Part = "music" | "sounds";
/** What sets how loud each part is, whatever is fading in or out within it. */
let faders: Record<Part, GainNode> | null = null;
let desk: Desk<AudioContext> | null = null, band: Band | null = null, idle: ReturnType<typeof setTimeout>;
/** Whether the browser has let any sound out yet, which takes a touch. */
let allowed = false;
/** Whether the opening glow is still to come. */
let opening = false;
/** Whether the speaker has been let go because nobody has touched anything for a while. */
let resting = false;

// Reading storage throws where a browser blocks it.
const volumes: Record<Part, number> = { ...USUAL };
try {
  const kept = localStorage.getItem(KEY), [music, sounds] = kept === "off" ? [0, 0] : (kept ?? "").split(",").map(Number);
  if (music >= 0 && music <= 100 && sounds >= 0 && sounds <= 100) Object.assign(volumes, { music, sounds });
} catch {}
export const volume = (part: Part) => volumes[part];
const silent = () => !volumes.music && !volumes.sounds;
/** Squared, because that is closer to how loud it seems. */
const strength = (part: Part) => BOOST[part] * (volumes[part] / USUAL[part]) ** 2;
/** Sets how loud a part is, from 0 to 100, and is done once it can be heard. */
export async function setVolume(part: Part, to: number) {
  volumes[part] = to;
  try { localStorage.setItem(KEY, `${volumes.music},${volumes.sounds}`); } catch {}
  // Quick enough to be there before a sound made straight after.
  faders?.[part].gain.setTargetAtTime(strength(part), faders[part].context.currentTime, 0.002);
  await wake();
}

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
  if (silent()) return;
  if (!desk) {
    // Plays over the person's music on an iPhone instead of stopping it.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "ambient";
    const theirs = window.Android?.playing();
    // A little slower to answer, so a busy phone has time to keep up.
    const ctx = new AudioContext({ latencyHint: "balanced" }), limit = ctx.createDynamicsCompressor();
    limit.connect(ctx.destination);
    const fader = (part: Part) => {
      const g = ctx.createGain();
      g.gain.value = strength(part);
      g.connect(limit);
      return g;
    };
    faders = { music: fader("music"), sounds: fader("sounds") };
    desk = build(ctx, faders.sounds);
    if (!theirs) {
      band = { ctx, gain: ctx.createGain() };
      band.gain.gain.value = 0;
      band.gain.connect(faders.music);
    }
  }
  resting = false;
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
  if (!b.source && volumes.music) void start(b, first ? 4 : 0);
}
/** Fades the music out, then lets the speaker go. */
function rest() {
  resting = true;
  if (band) stop(band);
  idle = setTimeout(() => void desk?.ctx.suspend(), FADE);
}
/** Stops everything, so nothing is left to finish when the app comes back. */
function hush() {
  clearTimeout(idle);
  opening = false;
  if (band) band.source = undefined;
  void desk?.ctx.close();
  clearTimeout(phrase);
  phrase = undefined;
  passed.clear();
  free = 0;
  desk = band = faders = null;
}
// A finger going down doesn't count as a touch to a browser, but one coming up does.
for (const e of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(e, () => void wake(), { capture: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });

/** Something felt through the phone, in the Android app. `strength` is from 0 to 1. */
export function feel(what: Feel, strength = 1) {
  if (!document.hidden) window.Android?.feel(what, strength);
}
/** Plays something from when `make` is told, unless sounds are silent. The phone taps along with `felt` even then, because it has a setting of its own. */
function play(make: (d: Desk<AudioContext>, at: number) => void, felt?: Feel, strength = 1) {
  if (felt) feel(felt, strength);
  // Anything made before sound is allowed would wait, and then play all at once.
  if (!volumes.sounds || !allowed || document.hidden) return;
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
  const f = wave(d, "triangle", 340, at, fade * 6), to = out(d, volume, 0, 0.35);
  // Not as low as it could go, because a phone's speaker would lose it.
  f.frequency.setValueAtTime(340, at);
  f.frequency.setTargetAtTime(130, at, 0.07);
  f.connect(struck(d, at, 0.003, fade)).connect(to);
  hiss(d, "lowpass", 900, at, fade * 4).connect(struck(d, at, 0.002, fade * 0.5, 1.4)).connect(to);
}
function pluck(d: Desk, note: number, at: number, volume: number, fade: number, pan = 0, room = 0.35) {
  const f = hz(note), soft = d.ctx.createBiquadFilter();
  soft.frequency.setValueAtTime(f * 7, at);
  soft.frequency.setTargetAtTime(f, at, fade / 2);
  wave(d, "triangle", f, at, fade * 7).connect(soft).connect(struck(d, at, 0.004, fade)).connect(out(d, volume, pan, room));
}
type Tone = { rise?: number; fall?: number; bright?: number };
/** A held chord. `rise` and `fall` are how long it takes to come and go, and `bright` is where its edge is taken off, in Hz. */
function pad(d: Desk, chord: number[], at: number, volume: number, length: number, { rise = 0.7, fall = 1.5, bright = 1500 }: Tone = {}) {
  const g = d.ctx.createGain(), soft = d.ctx.createBiquadFilter(), end = at + length + fall;
  soft.frequency.value = bright;
  soft.Q.value = 0;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(1 / chord.length, at + rise);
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
  const glow = bake(13, sunrise);
  return (baked = { glow, tune: glow.then(tune) });
}

/** Once round the chords. What is still ringing at the end is carried round to the start. */
async function tune() {
  const length = TUNE.length * BAR, all = await bake(length + 12, (d) => TUNE.forEach(([chord, notes], i) => {
    bar(d, chord, notes, i * BAR);
    // Every other bar at most, so there is always room to breathe.
    if (i % 2 && Math.random() < 0.8) run(d, chord, i * BAR);
  }));
  for (const side of [0, 1]) {
    const x = all.getChannelData(side), end = Math.round(length * all.sampleRate);
    for (let i = end; i < x.length; i++) x[i - end] += x[i];
  }
  return all;
}
/** A chord without its bass, from middle C up and within reach of one hand. */
const hand = (chord: number[]) => [...new Set(chord.slice(1).map((n) => 60 + (n % 12)))].sort((a, b) => a - b);
/** A short run of plucks up or down the chord, on the half beat, dying away as it goes. */
function run(d: Desk, chord: number[], at: number) {
  const low = hand(chord), notes = [...low, ...low.map((n) => n + 12)].filter((n) => n < 80), size = 3 + Math.floor(Math.random() * 3);
  const from = Math.floor(Math.random() * Math.max(1, notes.length - size + 1)), some = notes.slice(from, from + size), start = 3 + Math.floor(Math.random() * 6);
  if (Math.random() < 0.4) some.reverse();
  some.forEach((note, i) => pluck(d, note, at + ((start + i) * BAR) / 16 + Math.random() * 0.02, 0.034 - 0.004 * i, 0.6, 0.12 * i - 0.25, 0.9));
}
/** A chord that drifts into the next, spread slowly from the bottom up, with the tune far off above it. */
function bar(d: Desk, chord: number[], notes: number[], at: number) {
  pad(d, chord, at, 0.055, BAR, { rise: 3, fall: 4, bright: 480 });
  chord.forEach((note, i) => distant(d, note + 12, at + 0.6 + i * 0.45, 0.006));
  notes.forEach((note, i) => distant(d, note, at + BAR * (0.4 + 0.35 * i), 0.011));
}
/** A soft note with no edge to it, mostly heard through the room. */
function distant(d: Desk, note: number, at: number, volume: number) {
  wave(d, "sine", hz(note), at, 10).connect(struck(d, at, 0.15, 1.6)).connect(out(d, volume, Math.random() - 0.5, 1.6));
}
/** A note plucked with the flat of a finger. */
function soft(d: Desk, note: number, at: number, volume: number) {
  const dull = d.ctx.createBiquadFilter();
  dull.frequency.value = 900;
  wave(d, "triangle", hz(note), at, 6).connect(dull).connect(struck(d, at, 0.03, 0.9)).connect(out(d, volume, (note - 67) / 30, 1.2));
}
/** One warm chord, slowly opening out as the sun comes round. */
function sunrise(d: Desk) {
  pad(d, [41, 57, 60], 0, 0.07, 4.5, { rise: 3.5, fall: 5, bright: 420 });
  pad(d, [64, 67, 69], 1.5, 0.05, 3.5, { rise: 3, fall: 5, bright: 700 });
  distant(d, 76, 3.4, 0.014);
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
  s.loopEnd = TUNE.length * BAR;
  s.connect(b.gain);
  s.start((b.began = b.ctx.currentTime + wait));
  level(b, 1, b.ctx.currentTime + wait, 2.5);
}
function stop(b: Band) {
  const { source, ctx } = b;
  b.source = undefined;
  level(b, 0, ctx.currentTime, FADE / 5000);
  // It has nothing to stop until it has been made.
  if (source?.buffer) source.stop(ctx.currentTime + FADE / 1000);
}
/** Gets a head start while the globe loads. */
export const prepare = () => { if (volumes.music) ready(); };
/** The app opening. A browser that wants a touch first gets it then. */
export function open() {
  if (silent()) return;
  opening = true;
  void wake();
}
/** The opening glow, which is as loud as the music it leads into. */
async function glow() {
  if (!volumes.music) return;
  const buffer = await ready().glow;
  if (!desk || !faders || document.hidden) return;
  const s = desk.ctx.createBufferSource();
  s.buffer = buffer;
  s.connect(faders.music);
  s.start();
}

// What happens on the map
/** The dial settling on a stay: higher for longer. */
export const tick = (stay: number, faint = false) => play((d, at) => pluck(d, SCALE[stay] - (faint ? 12 : 0), at, 0.22, 0.09), "tick", stay / (STAYS.length - 1));
/** A place lighting up. The longer the stay, the further the bells climb. Somewhere not remembered is low and slow. `birds` are felt leaving. */
export const light = ({ stay, faint }: Pick<Light, "stay" | "faint">, volume = 1, birds = false) => play((d, at) => {
  if (faint) {
    bell(d, SCALE[1] - 12, at, 0.17 * volume, 1.4, 0, 1.6);
    return bell(d, SCALE[2] - 12, at + 0.12, 0.1 * volume, 1.4, 0.4, 1.6);
  }
  bell(d, SCALE[0] - 12, at, 0.1 * volume, 0.8, 0, 0.7);
  for (let i = 0; i <= stay; i++) bell(d, SCALE[i], at + i * 0.075, (0.165 - 0.013 * i) * volume, 1.1, 0.5 * Math.sin(i * 2.4));
}, volume < 1 ? undefined : birds ? "burst" : "light", faint ? 0.6 : 1);
/** One of many lights coming on. It is only felt if it has a `strength`. */
export const glint = (volume = 1, strength = 0) => play((d, at) =>
  bell(d, SCALE[Math.floor(Math.random() * SCALE.length)], at, 0.09 * volume, 0.8, Math.random() - 0.5), strength ? "glint" : undefined, strength);
/** A sticker being stuck on. */
export const sticker = () => play((d, at) => {
  boom(d, at, 0.12, 0.06);
  [5, 7, 8].forEach((n, i) => bell(d, SCALE[n], at + 0.05 + i * 0.09, 0.09, 0.9, i * 0.3 - 0.3));
}, "sticker");
/** Something about to burst. */
export const gather = (length: number) => play((d, at) => air(d, 900, 3600, at, 0.12, length, (t) => t ** 2.5), "gather");
/** Something moving past. */
export const whoosh = (volume: number, length: number) => play((d, at) => air(d, 500, 1500, at, 0.26 * volume, length, (t) => Math.sin(Math.PI * t) ** 2));
/** Which bar the music is on at some time, or would be if it were playing. */
const barAt = (time: number) => Math.floor(Math.max(0, time - (band?.began ?? 0)) / BAR) % TUNE.length;
let kin: keyof typeof KIN = "am", turns = 0, foot = 64, way = 1;
/**
 * A chord that goes with the music but isn't the last one again, so a few in a row make a progression. Its lowest note
 * wanders up and down too. A sixth note is its root, underneath.
 */
function harmony(time: number, size: number) {
  const some = OVER[barAt(time)].filter((k) => k !== kin);
  kin = some[turns++ % some.length];
  const [root] = KIN[kin], all = Array.from({ length: 32 }, (_, i) => 57 + i).filter((n) => KIN[kin].includes(n % 12));
  const near = () => all.filter((n) => n < 70 && (n - foot) * way > 0).sort((a, b) => (a - b) * way)[0];
  foot = near() ?? ((way = -way), near()!);
  // Notes right next to each other would grate.
  const notes = all.filter((n) => n >= foot).reduce<number[]>((up, n) => (n - (up.at(-1) ?? 0) > 1 ? [...up, n] : up), []).slice(0, Math.min(size, 5));
  return size > 5 ? [root < 8 ? root + 48 : root + 36, ...notes] : notes;
}
/** Countries that have passed since the last note, waiting for the next. */
const passed = new Set<string>();
let phrase: ReturnType<typeof setTimeout> | undefined, free = 0, last = 67, step = 1;
/**
 * A country they have been to passing the middle of the globe. It waits for the beat, and takes its note from the chord
 * the music is on: one country is a note next to the last one, and several are a chord.
 */
export function pass(code: string) {
  // The globe drifts by itself, which shouldn't keep the speaker going.
  if (resting || !desk || !allowed || document.hidden) return;
  passed.add(code);
  if (phrase) return;
  const { ctx } = desk, from = band?.began ?? 0, beat = BAR / 16;
  const at = from + Math.ceil((Math.max(ctx.currentTime + 0.25, free) - from) / beat) * beat;
  phrase = setTimeout(() => {
    phrase = undefined;
    const many = Math.min(4, passed.size);
    passed.clear();
    if (resting || desk?.ctx !== ctx) return;
    const when = Math.max(at, ctx.currentTime);
    if (many === 1) {
      const notes = hand(TUNE[barAt(at)][0]);
      const all = [...notes, ...notes.map((n) => n + 12)].filter((n) => n < 80);
      // Up through the chord to its top, then down again.
      const on = () => all.filter((n) => (n - last) * step > 0).sort((a, b) => (a - b) * step)[0];
      last = on() ?? ((step = -step), on())!;
      soft(desk, last, when, 0.05);
    } else harmony(at, many).forEach((n, i) => soft(desk!, n, when + i * 0.11, 0.05 / Math.sqrt(many)));
    free = when + BAR / (many === 1 ? 4 : 2);
  }, (at - ctx.currentTime - 0.05) * 1000);
}
/** A whole country's chord, a few seconds long: rolled slowly from the bottom, warmth swelling under it, and bells drifting off the top. */
function unfold(d: Desk, notes: number[], at: number, volume: number) {
  pad(d, notes.slice(0, 4), at, 0.09 * volume, 1.8, { rise: 1.4, fall: 4, bright: 650 });
  notes.forEach((note, i) => pluck(d, note, at + 0.17 * i + 0.012 * i * i, (i ? 0.034 : 0.05) * volume, 1.5, 0.13 * i - 0.35, 1.3));
  // Up through the top of the chord, then back to rest in the middle of it.
  [3, 4, 5, 4, 2].forEach((n, i) => {
    const note = notes[n] + 12 > 91 ? notes[n] : notes[n] + 12;
    bell(d, note, at + 1.5 + i * 0.42 + 0.03 * i * i, (0.02 - 0.0025 * i) * volume, 1.8, 0.5 * Math.sin(i * 2.4), 1.8);
  });
}
/**
 * A country lifting off the globe, or sliding past: a low breath of air, and more of a chord the more of it is lit. `size` is how many notes, up to 5, or 6 for all of it.
 */
export const lift = (size: number, volume = 1) => play((d, at) => {
  air(d, 160, 420, at, 0.2 * volume, 0.7, (t) => Math.sin(Math.PI * t) ** 2);
  const notes = size ? harmony(at, size) : [], full = size > 5;
  if (full) unfold(d, notes, at + 0.12, volume);
  else notes.forEach((note, i) => pluck(d, note, at + 0.12 + i * 0.09, (0.105 * volume) / Math.sqrt(notes.length), 0.7, 0.12 * i - 0.25, 0.9));
  // Nothing it passed on the way should answer back.
  clearTimeout(phrase);
  phrase = undefined;
  passed.clear();
  free = at + BAR / (full ? 2 : 4);
}, "lift", volume);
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
