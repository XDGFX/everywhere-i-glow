# Building the Android app

The app in `android/` is one Kotlin activity that shows `dist/index.html`, the same page as the web
version. It has no libraries. Its internet permission is only for [syncing](sync.md): the app answers every other request itself.

## Building and installing

Everything is built in Docker, so Java and the Android SDK are never installed on the computer.

```sh
bun run android         # page, both APKs and the Play bundle, into dist/apk/
adb install -r dist/apk/app-release.apk
```

The debug build installs beside the real one as `io.github.xdgfx.everywhereiglow.debug`, with its own
trips, and can be inspected from `chrome://inspect`. Its icon has a DEBUG band, and its version is in the top corner. Raise `versionCode` for every release: Android
refuses to install an older one over a newer one.

## Google Play

Upload `app-release.aab`. Play signs what it hands out, by default with a new key of its own. On the first release,
before it reaches open testing or production, choose **Change key** and give it a copy of `release.jks`. Otherwise
phones with an APK from here can never update from Play without uninstalling, which deletes their trips.

The web version doesn't mention the app until `ON_PLAY` in `src/ui/move.ts` is true. Turn it on once the Play page is
public and the version there can open `everywhereiglow://map/` and `everywhereiglow://sync/` links (`sentIn` in `MainActivity.kt`).

## Signing key

Android only installs an update signed with the same key as the app it replaces. If the key is lost,
the app has to be uninstalled first, which deletes the trips in it.

The key is in `~/.config/have-been/`, never in this repo: `release.jks` is the key and
`signing.properties` holds its password. **Keep a copy of both files somewhere other than that Mac.**
Without them, `bun run android` still works but the release APK and bundle come out unsigned.

## Things that would lose trips

Trips are files belonging to the app's ID, `io.github.xdgfx.everywhereiglow`. Changing the ID starts an empty
map, and uninstalling deletes them. The app was called Have Been until December 2026, with the ID
`io.github.xdgfx.havebeen`. To move trips from it, use **Save a copy** there and **Restore a copy** here before
uninstalling it. The key's folder and the web version's storage names still use the old name.
[Trip storage](trip-storage.md) covers the files and backups.
