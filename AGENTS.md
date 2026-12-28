# AGENTS.md

Everywhere I Glow maps where someone has been by lighting up the area around each stay. `README.md` says
what it does; `GLOSSARY.md` holds the terms, so use them in code, copy and issues.

## Rules

- The map only leaves a device if its owner shares, saves or syncs it, or Android backs it up or copies it to a new
  phone. Syncing is off until someone turns it on, and sends the map end-to-end encrypted to our own address: see
  `docs/reference/sync.md`. Online backups must stay end-to-end encrypted: see `docs/reference/trip-storage.md`.
- Everything is bundled, and the page's content security policy blocks every other network request. With syncing
  off, the Android app makes no connection at all.
- The website, but never the Android app, has Cloudflare Web Analytics. It reports the page's address and the `id`,
  tag and class of elements, so none of those may name a place or hold a sync code: see `docs/reference/web-hosting.md`.
- This repo is public. Never commit or paste real trips, Timeline exports or backups, in issues either.
- Data licences are listed in `README.md` and credited in the app's Settings. Keep both in step.

## Commands

```sh
bun install
bun run build   # dist/index.html (empty) and dist/example.html (made-up trips)
bun run test    # merging, encryption, and devices syncing through the real Worker on this computer; build first
bun run sync    # syncing between browser profiles at http://localhost:8787; build again afterwards
bun run android # APKs; set-up and signing are in docs/reference/android-build.md
```

The gates are `bun run build` and `bun run test`.

Every push to `main` publishes https://everywhereiglow.app: see `docs/reference/web-hosting.md`.

Before asking Cal to approve any change to the app, give him a build to try. If the change works in a
browser, link the built page, such as `dist/example.html`. If it needs Android, install the debug build on
his phone: `bun run android`, then `adb install -r dist/apk/app-debug.apk`. If no phone is connected, say so.

## Tracker

GitHub Issues: see `docs/agents/issue-tracker.md`.
