/** Reach is how far the light carries in km, and heat how hot it burns, from 0 to 1. Even living somewhere falls short of lighting a whole country the size of the UK. */
export const STAYS = [
  { name: "Passed through", reach: 45, heat: 0 },
  { name: "A day", reach: 100, heat: 0.05 },
  { name: "A few days", reach: 180, heat: 0.2 },
  { name: "A few weeks", reach: 240, heat: 0.45 },
  { name: "Months", reach: 300, heat: 0.7 },
  { name: "Lived there", reach: 360, heat: 1 },
] as const;
/** How readily near lights flow into one another, in km, and how many times that past its reach a light is still felt. */
export const BLEND = 190, TAIL = 4;
/** What one light adds some km away. Ground is lit where they add up to more than 1. The shaders' `pool` is the same sum. */
export const pool = (away: number, reach: number) => Math.max(Math.exp(Math.min((reach - away) / BLEND, 4)) - Math.exp(-TAIL), 0);

export type Light = { id: string; name: string; country: string; lat: number; lon: number; stay: number; faint?: boolean; when?: string };

/** Whether a stay makes its country been. */
export const makesBeen = (l: Light) => !l.faint && l.stay > 0;
