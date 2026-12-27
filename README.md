<h1 align="center">
  <img src="docs/readme/hero.webp" width="100%" alt="Have Been">
</h1>

Have Been is a map of everywhere you've been. Each place you've stayed lights up the ground around it, and the
longer you were there, the more it lights. It runs on Android and in a browser.

<img src="docs/readme/australia.webp" width="100%" alt="Australia lifted off the globe as a paper island, with a big light around Sydney and small ones at Perth and Cairns">

This made-up traveller lived in Sydney, spent a few weeks in Melbourne, and had a few days each in Perth and Cairns.
Between them, those lights reach 77% of Australia's towns.

## Adding a place

<img src="docs/readme/stays.svg" width="100%" alt="Six stickers whose light grows with the stay: passed through, a day, a few days, a few weeks, months, lived there">

Find the town and say how long you've spent there in total. Changing planes only counts as passing through. It leaves
a small light, but you don't get the country for it.

<img src="docs/readme/screens.webp" width="100%" alt="Three screens of the app: setting how long someone stayed in Tokyo, the stats page with a sticker for each country, and records such as the coldest and biggest country">

## Stickers

<img src="docs/readme/countries.svg" width="100%" alt="Travel stickers for New Zealand, Morocco, the United Kingdom, Vietnam, Portugal, Chile, Norway and Antarctica">

You get one for each country you've been to. Some have their own scene, and the rest show the country's outline.

## Also in there

<img align="left" width="42%" src="docs/readme/young.svg" alt="A teddy bear in blue light">

### Childhood trips

If you were too young to remember a place, mark it that way. It glows blue and isn't counted.

<br clear="all">

<img align="right" width="42%" src="docs/readme/records.svg" alt="A cactus, a snowy mountain with a flag, and a medal">

### Records

See which country you've been to is the hottest, the wettest or the most crowded, and how far north and south you've been.

<br clear="all">

<img align="left" width="42%" src="docs/readme/timeline.svg" alt="A folded map with lights joined by a dotted line">

### Google Maps Timeline

If your Android phone has been keeping a Timeline, you can import it. Have Been
[works out how long you stayed](docs/reference/timeline-import.md) in each place, and you tick the ones to add.
Trips from anywhere else can go in [an import file](docs/reference/import-file.md), which an AI agent can help you make.

<br clear="all">

## Try it

There's no download yet, so you'll need [Bun](https://bun.sh) to build it:

```sh
bun install
bun run build
```

Open `dist/example.html` for the made-up trips above, or `dist/index.html` for an empty map. There are separate steps for
[the Android app](docs/reference/android-build.md).

There's no account, and your map stays on your device. The only copies are Android's own backup, if it's end-to-end
encrypted, and the one it makes when you move to a new phone.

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
- Borders: [Natural Earth](https://www.naturalearthdata.com), public domain, simplified at build time
- Where time zones are: the [IANA database](https://www.iana.org/time-zones), public domain
- Outlines of small places: [geoBoundaries](https://www.geoboundaries.org), CC BY 4.0, some from OpenStreetMap contributors (ODbL 1.0),
  cut down to `data/small.json` by `scripts/small.ts`
- Type: [Figtree](https://github.com/erikdkennedy/figtree) and [Josefin Sans](https://github.com/googlefonts/josefinsans), SIL Open Font Licence 1.1
