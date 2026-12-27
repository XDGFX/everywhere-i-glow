# Making an import file

**Settings, Import, Add places from a file** reads a JSON file of places, shows what it found, and adds the ones
the person ticks. It is the same format as a backup, so one map can also be added to another. This page has
what a person, or an AI agent helping them, needs to make one from any source: an iPhone Timeline, a
spreadsheet, old bookings, photos or a list from memory.

## If you are an agent

- **Keep the raw history on the person's computer.** Look at the source's structure with a few made-up or redacted
  rows, then write a script that they, or you, run locally. Don't paste, upload or print location history, and
  don't send it to a geocoding service.
- Print only counts, such as places per country and per stay. Show place names only if the person agrees.
- Never commit the source or the file you make.
- Ask when the source can't tell you something, such as whether they lived somewhere. Don't guess a longer stay.

## The file

```json
{
  "version": 1,
  "lights": [
    { "id": "1", "name": "Kyoto", "country": "JPN", "lat": 35.02, "lon": 135.75, "stay": 2, "when": "2019" },
    { "id": "2", "name": "Dubai", "country": "ARE", "lat": 25.07, "lon": 55.17, "stay": 0 }
  ]
}
```

| Field | |
|---|---|
| `id` | Any text, different for each place |
| `name` | The town, as the person would say it |
| `country` | Three-letter ISO 3166-1 code. Kosovo is `UNK` |
| `lat`, `lon` | Decimal degrees, as numbers. Within a few km is enough |
| `stay` | 0 to 5, from the table below |
| `when` | Optional. Free text |
| `faint` | Optional. `true` for a stay they can't remember, usually from childhood. It never counts |

One entry that breaks these rules makes the whole file unreadable. Files over 5 MB aren't read as this format.

## Choosing a stay

| `stay` | | Rough guide |
|---|---|---|
| 0 | Passed through | Never left the airport, or crossed without stopping |
| 1 | A day | A few hours, up to one night |
| 2 | A few days | 2 to 9 nights |
| 3 | A few weeks | 10 to 44 nights |
| 4 | Months | 45 nights or more |
| 5 | Lived there | Most of a year, or they call it home |

- Use the longest single stay in a place, not all the visits added up.
- Leave out everyday movement near home, such as commuting and errands.
- A stay longer than 0 marks the country as been, so check any country that appears only once.

## What the app does with it

Each place moves to its [area](../../GLOSSARY.md), and the longest stay in an area wins. Repeats and nearby places are
fine. Only what would change the map is offered, passing through starts unticked, and nothing already on the map is
removed or shortened. The import can be undone until the next change.
