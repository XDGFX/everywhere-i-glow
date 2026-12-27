# Importing from Google Timeline

Settings reads the `Timeline.json` that Android exports (Settings, Location, Location services, Timeline,
Export Timeline data). `src/timeline.ts` reads it a piece at a time on the device, and `src/ui/found.ts`
asks which places to light. iPhone exports and older Google Takeout files are laid out differently and
aren't read.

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

- The only stop between two flights is passing through, if it is under a day.
- Timeline can miss a flight and count it as part of the next stop. Where a stop starts too soon after
  one far away, it is counted from when the phone was first seen there.
- A stop right on a border can still land in the wrong country, which is one reason to ask first.

## What changes on the map

Only areas that have no light, or a shorter stay, are offered. Nothing is removed or shortened.
Places only passed through start unticked.
