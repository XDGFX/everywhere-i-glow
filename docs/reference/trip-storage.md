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
- Unknown fields are ignored. Older backups have a `spread`, which is no longer used.

## Where it lives

| | Android | Web |
|---|---|---|
| Map | `files/trips/trips.json` | `have-been.v1` in local storage |
| Before the last change | `files/trips/previous.json` | `have-been.v1.previous` |
| Couldn't be read | `files/trips/damaged-*.json` | `have-been.damaged.*` |

Whether music and sounds are on is `have-been.sound` in local storage on both, and is never backed up.

If the map can't be read, the previous version opens instead. Damaged files are moved aside, never
deleted or overwritten.

On iPhones and iPads, Safari deletes a site's storage after a week of use without a tap on that site. A site added to
the Home Screen is exempt, but [starts with its own empty storage](https://webkit.org/tracking-prevention/). So the
first start offers the Home Screen before any place is added, and Settings has the steps for moving a map there.

## Backups

- **By hand:** Save a copy and Restore, in Settings, use Android's own file screens, or the browser's on
  the web. Restoring replaces the whole map, and can be undone until the next change or restart. So can an
  [import](import-file.md), which adds to the map instead.
- **Moving to a new phone:** Android's phone-to-phone copy includes the map. Android has no setting
  to require encryption for that.
- **Google's:** Android backs up `files/trips/` about once a night and keeps only the latest copy.
  `res/xml/backup.xml` refuses unless it can be end-to-end encrypted, which needs a screen lock.
