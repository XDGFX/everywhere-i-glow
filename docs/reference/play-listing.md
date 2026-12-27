# Play Store pictures

`store/art/` holds what the Play Store listing shows: the icon, the header (Play's "feature graphic") and seven
phone screenshots. They are drawn from the real app with made-up trips, so redraw them when it changes:

```sh
bun install --cwd store
bun build.ts store      # dist/store.html, the app with the trips in store/trips.ts
bun store/make.ts       # everything, or name what to draw: icon, screens, header
```

It needs the Chrome that Playwright downloads. `CHROME` says where, if it isn't the version in `store/camera.ts`.

Captions and what each screenshot shows are in `store/screens.ts`. A sticker with no scene of its own stops the run,
so a stand-in never ends up in the listing.
