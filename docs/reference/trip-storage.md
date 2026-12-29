# Trip storage and backups

The map in the app and a copy saved from it are the same JSON, so the app and the web version open each
other's backups. The page goes through `src/trips.ts`, which uses `TripFiles.kt` on Android.

```json
{
  "version": 1,
  "lights": [
    { "id": "k1", "name": "Kyoto", "country": "JPN", "lat": 35.021, "lon": 135.754, "stay": 2, "faint": true, "when": "2019" }
  ]
}
```

- `country` is the three-letter code, and `stay` is an index into `STAYS` in `src/light.ts`.
- `faint` (not remembered) and `when` (free text) are left out when unset.
- `name` is the town the person picked, and `lat` and `lon` are its area's best-known town. On opening
  or restoring, each light moves to the nearest area, so the list of areas can change.
- `sync` is only there while [syncing](sync.md): when each area last changed, including ones since removed. Copies saved by hand leave it out.
- Unknown fields are ignored. Older backups have a `spread`, which is no longer used.

## Where it lives

| | Android | Web |
|---|---|---|
| Map | `files/trips/trips.json` | `have-been.v1` in local storage |
| Before the last change | `files/trips/previous.json` | `have-been.v1.previous` |
| Couldn't be read | `files/trips/damaged-*.json` | `have-been.damaged.*` |

The code for [syncing](sync.md) is `have-been.sync` in local storage on both, and is never backed up. How loud the music and sounds are is `have-been.sound` in local storage on both, and is never backed up.

If the map can't be read, the previous version opens instead. Damaged files are moved aside, never
deleted or overwritten.

On iPhones and iPads, Safari deletes a site's storage after a week of use without a tap on that site. A site added to
the Home Screen is exempt, but [starts with its own empty storage](https://webkit.org/tracking-prevention/). So once
there's a place on the map, the web version suggests the Home Screen, and takes the map there in a link.

## Maps in links

`src/carry.ts` packs a map into about 7 characters a place, and `src/ui/move.ts` uses that in three ways. Codes for [syncing](sync.md) come the same way, as `#sync=` or `everywhereiglow://sync/`:

| From | To | How |
|---|---|---|
| Computer | Phone's browser | A QR code of the page's own address with `#map=`, for up to about 140 places |
| Android browser | Android app | An `everywhereiglow://map/` link to the app by its ID, so no other app can take it |
| Safari tab | Home Screen | `#map=` in the address while the steps are showing, because the Home Screen keeps the address it was added from |

- The first two are hidden until [the app is on Google Play](android-build.md#google-play).
- Browsers never send what follows `#` to the site. The page takes it out of the address as soon as it has read it,
  but a browser that syncs its history may already have kept the link.
- An empty map takes the new one straight away. Otherwise the person chooses which places to add. The Home Screen opens
  the same link every time, so it is ignored there once a map has been saved.
- A page opened from a file has no address to share, so its QR code goes to Google Play without the map.

## Shared maps

**Settings, Share your map** makes a link that shows the map to whoever opens it. `src/link.ts` makes and reads it:

```
https://everywhereiglow.app/#see=AQOxzuCIBcV5gasBwRCDcgq7hEGs.4
```

- After `#see=` comes the packed map, without its `when` notes, then a full stop and how many places it has. A link that
  was cut short doesn't match its number, so it's refused rather than shown as a smaller map.
- 200 places is about 1,400 characters.
- The web version shares its own address. The Android app, and a page opened from a file, share everywhereiglow.app.
- The Android app only sends links. They open in the browser.

A page shows either a shared map or the person's own, from when it opens until it's opened again. For a shared map,
`view` in `src/map.ts` takes the place of `open`, so the saved map isn't read, and every change to the map throws. Leaving
takes the map out of the address and reloads the page. Pasting another link into an open tab reloads it too. The link stays
in the address while its map is showing, so reloading shows it again.

## Backups

- **By hand:** Save a copy and Restore a copy, in Settings, Back up or restore, use Android's own file screens, or the browser's on
  the web. Restoring replaces the whole map, on every device if they're synced, and can be undone until the next change or restart. So can an
  [import](import-file.md), which adds to the map instead.
- **Moving to a new phone:** Android's phone-to-phone copy includes the map. Android has no setting
  to require encryption for that.
- **Google's:** Android backs up `files/trips/` about once a night and keeps only the latest copy.
  `res/xml/backup.xml` refuses unless it can be end-to-end encrypted, which needs a screen lock.
