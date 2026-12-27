import type { Light } from "./light";

/** Every sound is made as it plays, so there are no recordings to bundle. */
const KEY = "have-been.sound";
/** Notes for lights, as MIDI numbers. Any of them sound right together, however they overlap. */
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91];
/** The chords under a finale, one for each part of it. */
const CHORDS = [[41, 53, 57, 60, 64], [43, 55, 59, 62], [48, 55, 60, 64]];
/** How long after the last touch or sound to let the speaker go, in milliseconds. */
const IDLE = 10000;

type Desk = { ctx: AudioContext; dry: AudioNode; wet: AudioNode; noise: AudioBuffer };
/** Set up by the first touch, because browsers allow no sound before one. Until then, sounds are dropped. */
let desk: Desk | null = null, idle: ReturnType<typeof setTimeout>;

// Reading storage throws where a browser blocks it.
let on = true;
try { on = localStorage.getItem(KEY) !== "off"; } catch {}
export const isOn = () => on;
export function turn(to: boolean) {
  on = to;
  try { localStorage.setItem(KEY, to ? "on" : "off"); } catch {}
  if (on) wake();
  else hush();
}
/** Whether the phone itself is on silent or vibrate. Only Android can say; an iPhone mutes the page by itself. */
export const muted = () => !!window.Android?.silent();

function build(): Desk {
  const ctx = new AudioContext(), rate = ctx.sampleRate;
  const room = ctx.createBuffer(2, rate * 2.6, rate), noise = ctx.createBuffer(1, rate * 2, rate);
  for (const side of [0, 1]) {
    const d = room.getChannelData(side), soft = 1 - Math.exp((-2 * Math.PI * 4200) / rate);
    for (let i = 0, v = 0; i < d.length; i++) {
      v += (Math.random() * 2 - 1 - v) * soft;
      d[i] = v * Math.exp(-i / rate / 0.62) * Math.min(1, i / rate / 0.012);
    }
  }
  const hiss = noise.getChannelData(0);
  for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;
  const dry = ctx.createGain(), wet = ctx.createConvolver(), limit = ctx.createDynamicsCompressor();
  wet.buffer = room;
  dry.connect(limit);
  wet.connect(limit).connect(ctx.destination);
  return { ctx, dry, wet, noise };
}
/** Gets the speaker ready, from a touch. */
function wake() {
  if (!on) return;
  if (!desk) {
    // Plays over the person's music on an iPhone instead of stopping it.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "ambient";
    desk = build();
  }
  if (desk.ctx.state !== "running") void desk.ctx.resume().catch(() => {});
  clearTimeout(idle);
  idle = setTimeout(() => void desk?.ctx.suspend(), IDLE);
}
/** Stops everything, so nothing is left to finish when the app comes back. */
function hush() {
  clearTimeout(idle);
  void desk?.ctx.close();
  desk = null;
}
// A finger going down doesn't count as a touch to a browser, but one coming up does.
for (const e of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(e, wake, { capture: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });

/** Plays something, unless sound is off. `make` gets when to start. */
function play(make: (d: Desk, at: number) => void) {
  if (!desk || document.hidden || muted()) return;
  wake();
  make(desk, desk.ctx.currentTime + 0.01);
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
function whoosh(d: Desk, at: number, volume: number, length: number) {
  const n = hiss(d, "bandpass", 500, at, length), g = d.ctx.createGain();
  n.frequency.linearRampToValueAtTime(1500, at + length);
  g.gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => Math.sin((Math.PI * i) / 32) ** 2), at, length);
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
  soft.connect(g).connect(out(d, volume, 0, 0.6));
}

/** The dial settling on a stay: higher for longer. */
export const tick = (stay: number, faint = false) => play((d, at) => {
  const f = hz(SCALE[stay] - (faint ? 12 : 0)), soft = d.ctx.createBiquadFilter();
  soft.frequency.setValueAtTime(f * 7, at);
  soft.frequency.setTargetAtTime(f, at, 0.05);
  wave(d, "triangle", f, at, 0.8).connect(soft).connect(struck(d, at, 0.002, 0.09)).connect(out(d, 0.22, 0, 0.35));
});
/** A place lighting up. The longer the stay, the further the bells climb. Somewhere not remembered is low and slow. */
export const light = ({ stay, faint }: Pick<Light, "stay" | "faint">, volume = 1) => play((d, at) => {
  if (faint) {
    bell(d, SCALE[1] - 12, at, 0.24 * volume, 1.4, 0, 1.6);
    return bell(d, SCALE[2] - 12, at + 0.12, 0.14 * volume, 1.4, 0.4, 1.6);
  }
  bell(d, SCALE[0] - 12, at, 0.16 * volume, 0.8, 0, 0.7);
  for (let i = 0; i <= stay; i++) bell(d, SCALE[i], at + i * 0.075, (0.26 - 0.02 * i) * volume, 1.1, 0.5 * Math.sin(i * 2.4));
});
/** One of many lights coming on. */
export const glint = (volume = 1) => play((d, at) =>
  bell(d, SCALE[Math.floor(Math.random() * SCALE.length)], at, 0.13 * volume, 0.8, Math.random() - 0.5));
/** A sticker being stuck on. */
export const sticker = () => play((d, at) => {
  boom(d, at, 0.12, 0.06);
  [5, 7, 8].forEach((n, i) => bell(d, SCALE[n], at + 0.05 + i * 0.09, 0.13, 0.9, i * 0.3 - 0.3));
});
/** Something about to burst. */
export const gather = (length: number) => play((d, at) => {
  const n = hiss(d, "bandpass", 900, at, length), g = d.ctx.createGain();
  n.frequency.linearRampToValueAtTime(3600, at + length);
  g.gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => (i / 32) ** 2.5), at, length);
  n.connect(g).connect(out(d, 0.12, 0, 0.3));
});
/** Something moving past. */
export const pass = (volume = 1, length = 0.6) => play((d, at) => whoosh(d, at, 0.26 * volume, length));
/** A country dropping back onto the globe. */
export const land = () => play((d, at) => boom(d, at, 0.3, 0.09));
/** A light going out. */
export const dark = () => play((d, at) => {
  const o = wave(d, "sine", 520, at, 0.8);
  o.frequency.setValueAtTime(520, at);
  o.frequency.exponentialRampToValueAtTime(65, at + 0.5);
  o.connect(struck(d, at, 0.004, 0.12)).connect(out(d, 0.25, 0, 0.4));
});
/** Each part of a finale: night falling, the light spreading, and the news. */
export const act = (n: 0 | 1 | 2, length: number) => play((d, at) => {
  if (n !== 1) boom(d, at, 0.35, 0.5);
  pad(d, CHORDS[n], at, 0.2, length);
});
