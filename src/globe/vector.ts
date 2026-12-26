export type V3 = [number, number, number];

export const RAD = Math.PI / 180;
export const EARTH = 6371;
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** The angle between two directions. */
export const angle = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.acos(clamp(dot(a, b), -1, 1));
export const toward = ({ lon, lat }: { lon: number; lat: number }): V3 => {
  const o = lon * RAD, l = lat * RAD;
  return [Math.cos(l) * Math.cos(o), Math.cos(l) * Math.sin(o), Math.sin(l)];
};
export const spot = (v: ArrayLike<number>) => ({ lon: Math.atan2(v[1], v[0]) / RAD, lat: Math.asin(clamp(v[2], -1, 1)) / RAD });

/** A colour as amounts of light. */
export const lin = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}) as V3;

/** Slow at both ends. */
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** The same, over the stretch from `a` to `b`. */
export const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
