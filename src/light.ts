/** Reach is how far the light carries in the UK, in km; `reachOf` has it for other countries. Heat is how hot it burns, from 0 to 1. */
export const STAYS = [
  { name: "Passed through", reach: 15, heat: 0 },
  { name: "A day", reach: 40, heat: 0.05 },
  { name: "A few days", reach: 95, heat: 0.2 },
  { name: "A few weeks", reach: 170, heat: 0.45 },
  { name: "Months", reach: 260, heat: 0.7 },
  { name: "Lived there", reach: 360, heat: 1 },
] as const;
/** How readily near lights flow into one another in the UK, in km, and how many times that past its reach a light is still felt. */
export const BLEND = 80, TAIL = 4;
/** What one light adds some km away. Ground is lit where they add up to more than 1. The shaders' `pool` is the same sum. */
export const pool = (away: number, reach: number, blend: number) => Math.max(Math.exp(Math.min((reach - away) / blend, 4)) - Math.exp(-TAIL), 0);

export type Light = { id: string; name: string; country: string; lat: number; lon: number; stay: number; faint?: boolean; when?: string };

/** Whether a stay makes its country been. */
export const makesBeen = (l: Light) => !l.faint && l.stay > 0;
