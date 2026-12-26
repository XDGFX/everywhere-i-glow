# Have Been

A private map of where you've been, that knows a layover isn't the same as living somewhere.

Instead of ticking off whole countries, each stay lights up the area around it. The longer you
were there, the further the light reaches. Places you were too young to remember glow faintly and
don't count.

**Status:** an early prototype that runs in a browser. An Android app is next. No account, no
tracking, and the page is blocked from making network requests.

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
- Borders: [Natural Earth](https://www.naturalearthdata.com), public domain, simplified at build time
