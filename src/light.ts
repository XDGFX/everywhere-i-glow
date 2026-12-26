/** Reach is how far the light carries in km. */
export const STAYS = [
  { name: "Passed through", reach: 45 },
  { name: "A day", reach: 120 },
  { name: "A few days", reach: 300 },
  { name: "A few weeks", reach: 600 },
  { name: "Months", reach: 975 },
  { name: "Lived there", reach: 1500 },
] as const;
/** How readily near lights flow into one another, in km. */
export const BLEND = 190;

export type Light = { id: string; name: string; country: string; lat: number; lon: number; stay: number; faint?: boolean; when?: string };

/** Whether a stay makes its country been. */
export const makesBeen = (l: Light) => !l.faint && l.stay > 0;
