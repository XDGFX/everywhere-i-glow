# Have Been

A private map of where you've been, that knows a layover isn't the same as living somewhere.

Instead of ticking off whole countries, each stay lights up the area around it. The longer you
were there, the further the light reaches. Places you were too young to remember glow faintly and
don't count.

**Status:** early, and runs in a browser and as an Android app. No account and no
tracking. The app never sends data anywhere: the page is blocked from making network requests.
Android can include your map in your phone's own online backup, but only when that is end-to-end
encrypted, and copies it when you move to a new phone.

Trips are added by hand, or from a file: the Timeline.json that Android exports for Google Maps Timeline
([how it works out stays](docs/reference/timeline-import.md)), or [Have Been's own format](docs/reference/import-file.md),
which an AI agent can help you make from anything else.

## Try it

```sh
bun install
bun run build
```

Open `dist/index.html` for an empty map, or `dist/example.html` for one with made-up trips.

## Licence and data

Code is [GPL-3.0](LICENSE). Bundled data keeps its own licence:

- Towns: [GeoNames](https://www.geonames.org) `cities500`, CC BY 4.0, trimmed to `data/towns.tsv` by `scripts/areas.ts`, which also
  picks the towns that name an area. The same file has Antarctic stations from `data/antarctica.tsv`, and places
  with no town from mledoze/countries (ODbL)
- Country names and codes: [mledoze/countries](https://github.com/mledoze/countries), ODbL 1.0
- Records: temperature and rain from [CRU TS 4.08](https://crudata.uea.ac.uk/cru/data/hrg/), Climatic Research Unit, University of East Anglia
  (Harris et al., 2020), ODbL 1.0, by country from the World Bank's [Climate Change Knowledge Portal](https://climateknowledgeportal.worldbank.org),
  with gaps filled from ERA5 there, Copernicus Climate Change Service, CC BY 4.0; populations from GeoNames, CC BY 4.0; highest points from [Wikidata](https://www.wikidata.org), CC0, corrected from the CIA World Factbook, public domain;
  areas from mledoze/countries, ODbL. Put together in `data/records.tsv` by `scripts/records.ts`
- Borders: [Natural Earth](https://www.naturalearthdata.com), public domain, simplified at build time and changed where the UN sees them differently
  ([how disputed places are drawn](docs/reference/borders.md))
- Where time zones are: the [IANA database](https://www.iana.org/time-zones), public domain
- Outlines of small places: [geoBoundaries](https://www.geoboundaries.org), CC BY 4.0, some from OpenStreetMap contributors (ODbL 1.0),
  cut down to `data/small.json` by `scripts/small.ts`
- Type: [Figtree](https://github.com/erikdkennedy/figtree) and [Josefin Sans](https://github.com/googlefonts/josefinsans), SIL Open Font Licence 1.1
