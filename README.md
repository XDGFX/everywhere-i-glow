<h1 align="center">
  <img src="docs/readme/hero.svg" width="100%" alt="Have Been. The longer you stay, the further it glows.">
</h1>

<p align="center">
  <b>A private map of where you've been, that knows a layover isn't the same as living somewhere.</b><br>
  For Android and the browser. No account, no tracking, no ads.
</p>

Most travel maps colour in a whole country because you once changed planes there. Have Been starts
with a dark paper globe and lights up the places you actually went.

## The longer you stay, the further it glows

<img src="docs/readme/stays.svg" width="100%" alt="Six stickers whose light grows with the stay: passed through, a day, a few days, a few weeks, months, lived there">

A weekend is a spark. A year abroad lights up everything around it. Stay near somewhere you've been before
and the two lights flow together, so your map fills in the way you really travelled.

## Pick up a country and look around

<img src="docs/readme/screens.webp" width="100%" alt="Three screens of the app: the globe with lights in Australia and Japan, Japan lifted out as a paper island with its stays, and the stats page with a sticker for each country">

Spin the globe, lift a country off it, and see how much of it you've lit. The trips shown here are made up.

## Collect the stickers

<img src="docs/readme/countries.svg" width="100%" alt="Travel stickers for New Zealand, Morocco, the United Kingdom, Vietnam, Portugal, Chile, Norway and Antarctica">

Every country you've been to earns a sticker, all the way to Antarctica. Passing through doesn't count.

## And a few more things

<img align="left" width="42%" src="docs/readme/young.svg" alt="A teddy bear in blue light">

### Some trips you can't remember

Places you were too young to remember glow a soft blue. They're part of your story, but they don't count
towards your countries.

<br clear="all">

<img align="right" width="42%" src="docs/readme/records.svg" alt="A cactus, a snowy mountain with a flag, and a medal">

### Your own world records

The hottest country you've been to, the tallest, the wettest, the emptiest, and the furthest north and south
you've ever stood.

<br clear="all">

<img align="left" width="42%" src="docs/readme/timeline.svg" alt="A folded map with lights joined by a dotted line">

### Years of trips in one go

Bring in your Google Maps Timeline from Android and Have Been [works out your stays](docs/reference/timeline-import.md),
then lets you choose which to keep. For anything else, an AI agent can help you
[make a file to import](docs/reference/import-file.md).

<br clear="all">

<img align="right" width="42%" src="docs/readme/private.svg" alt="A padlock that is also a house, on its own island">

### Nobody else's business

The app never sends your map anywhere: it is blocked from making network requests. The one exception is Android's
own phone backup, only when that is end-to-end encrypted, and copying to a new phone.

<br clear="all">

## Try it

Have Been is early, and there's nothing to download yet. To build it yourself with [Bun](https://bun.sh):

```sh
bun install
bun run build
```

Open `dist/example.html` to explore made-up trips, or `dist/index.html` to start your own map.
There's also [an Android app to build](docs/reference/android-build.md).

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
