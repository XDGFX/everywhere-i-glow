<h1 align="center">
  <img src="docs/readme/hero.webp" width="100%" alt="Everywhere I Glow">
</h1>

<p align="center">
  <a href="#try-it"><img src="docs/readme/play.svg" width="230" alt="Get it on Google Play"></a>&nbsp;
  <a href="https://everywhereiglow.app"><img src="docs/readme/web.svg" width="230" alt="Try it on the web"></a><br>
  <sub>Google Play is coming soon</sub>
</p>

<img align="right" width="42%" src="docs/readme/australia.webp" alt="Australia lifted off the globe as a paper island, with lights at Sydney, Melbourne, Perth and Cairns">

### Every trip leaves a light on

Everywhere I Glow is a map of all the places you've been. The longer you stay, the further it glows.

Home in Sydney, holidays everywhere else. It all adds up.

<br clear="all">

## How long did you stay?

<img src="docs/readme/stays.svg" width="100%" alt="Six stickers whose light grows with the stay: passed through, a day, a few days, a few weeks, months, lived there">

Pick a town and how long you were there. A layover gets a glow, but it doesn't count as a country.

<img src="docs/readme/screens.webp" width="100%" alt="Three screens of the app: setting how long someone stayed in Tokyo, the stats page with a sticker for each country, and records such as the coldest and biggest country">

## Come home with a sticker

<img src="docs/readme/countries.svg" width="100%" alt="Sixteen travel stickers, including hot-air balloons for Türkiye, a puffin for Iceland, a tiger for Bangladesh and penguins for Antarctica">

There's one for every country you've been to.

## And there's more

<img align="left" width="42%" src="docs/readme/young.svg" alt="A teddy bear in blue light">

### Too little to remember?

Those places glow blue. They don't count, so you'll have to go back.

<br clear="all">

<img align="right" width="42%" src="docs/readme/records.svg" alt="A cactus, a snowy mountain with a flag, and a medal">

### So that's why you needed a coat

Find the hottest, wettest and most crowded countries you've been to, and how far north and south you've made it.

<br clear="all">

<img align="left" width="42%" src="docs/readme/timeline.svg" alt="A folded map with lights joined by a dotted line">

### Bring your old trips

[Import your Google Maps Timeline](docs/reference/timeline-import.md), then choose which places to light up.
Trips from elsewhere can go in [a file](docs/reference/import-file.md).

<br clear="all">

## Try it

Open [everywhereiglow.app](https://everywhereiglow.app) in any browser. The Play Store version is on its way.

You can also build it yourself with [Bun](https://bun.sh):

```sh
bun install
bun run build
```

Open `dist/index.html` for an empty map, or `dist/example.html` for one with made-up trips. There are separate steps for
[the Android app](docs/reference/android-build.md).

Your map stays on your device, apart from Android's own encrypted backup, copying it to a new phone, and anything you share.
If you turn on syncing, your phone and computer keep the same map, encrypted so that only they can read it. There's no account.
Here is the [privacy policy](PRIVACY.md).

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
