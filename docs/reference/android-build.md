# Building the Android app

The app in `android/` is one Kotlin activity that shows `dist/index.html`, the same page as the web
version. It has no libraries and no internet permission.

## Building and installing

Everything is built in Docker, so Java and the Android SDK are never installed on the computer.

```sh
bun run android         # page, then both APKs, into dist/apk/
adb install -r dist/apk/app-release.apk
```

The debug build installs beside the real one as `io.github.xdgfx.havebeen.debug`, with its own
trips, and can be inspected from `chrome://inspect`. Raise `versionCode` for every release: Android
refuses to install an older one over a newer one.

## Signing key

Android only installs an update signed with the same key as the app it replaces. If the key is lost,
the app has to be uninstalled first, which deletes the trips in it.

The key is in `~/.config/have-been/`, never in this repo: `release.jks` is the key and
`signing.properties` holds its password. **Keep a copy of both files somewhere other than that Mac.**
Without them, `bun run android` still works but the release APK comes out unsigned.

## Things that would lose trips

Trips are in the WebView's local storage, tied to the app's ID and to the made-up address in
`HOME` in `MainActivity.kt`. Changing either starts an empty map.
