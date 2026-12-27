# Importing from Google Timeline

Settings reads the `Timeline.json` that Android exports (Settings, Location, Location services, Timeline,
Export Timeline data). `src/timeline.ts` reads it a piece at a time on the device, and `src/ui/found.ts`
asks which places to light. iPhone exports and older Google Takeout files are laid out differently and
aren't read. [Another way in](import-file.md) covers those.

## What a stay comes to

Each stop goes to the area of its nearest town. Near a border, the country's outline decides which side it is on.
A night is being there at 4am local time.

| Stay | At least |
|---|---|
| Lived there | 150 nights within 365 days |
| Months | 45 nights within 120 days |
| A few weeks | 10 nights in a row, with up to two away at a time |
| A few days | 2 nights in a row, counted the same way |
| A day | One night, or 4 hours in one day |
| Passed through | An hour. Shorter stops are left out |

- The only stop between two flights is passing through, if it is under a day. An export can't tell an airport
  from a city, so a night in one place between flights is taken for an airport too.
- Timeline can miss a flight and count it as part of the next stop. Where a stop starts too soon after
  one far away, it is counted from when the phone was first seen there,
  or from how long the flight would have taken.
- Timeline can guess a place far from where the phone was. If the phone was seen during a stop, but never within
  20 km of it, the stop is moved to where it was first seen.
- A stop right on a border can still land in the wrong country, which is one reason to ask first.

## What changes on the map

Only areas that have no light, a shorter stay, or one that isn't remembered are offered. A light that is already
there keeps its name and when it was. Nothing is removed or shortened.
Places only passed through start unticked.
