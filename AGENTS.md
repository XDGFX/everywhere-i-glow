# AGENTS.md

Everywhere I Glow maps where someone has been by lighting up the area around each stay. `README.md` says
what it does; `GLOSSARY.md` holds the terms, so use them in code, copy and issues.

## Rules

- The app never sends the map anywhere. Everything is bundled, and the page's content security policy
  blocks network requests. The one exception is Android backing up the map or copying it to a new
  phone. Online backups must stay end-to-end encrypted: see `docs/reference/trip-storage.md`.
- The website, but never the Android app, has Cloudflare Web Analytics. It reports the page's address and the `id`,
  tag and class of elements, so none of those may name a place: see `docs/reference/web-hosting.md`.
- This repo is public. Never commit or paste real trips, Timeline exports or backups, in issues either.
- Data licences are listed in `README.md` and credited in the app's Settings. Keep both in step.

## Commands

```sh
bun install
bun run build   # dist/index.html (empty) and dist/example.html (made-up trips)
bun run android # APKs; set-up and signing are in docs/reference/android-build.md
```

There are no tests or other gates yet.

Every push to `main` publishes https://everywhereiglow.app: see `docs/reference/web-hosting.md`.

Before asking Cal to approve any change to the app, give him a build to try. If the change works in a
browser, link the built page, such as `dist/example.html`. If it needs Android, install the debug build on
his phone: `bun run android`, then `adb install -r dist/apk/app-debug.apk`. If no phone is connected, say so.

## Tracker

GitHub Issues: see `docs/agents/issue-tracker.md`.
