# AGENTS.md

Have Been maps where someone has been by lighting up the area around each stay. `README.md` says
what it does; `GLOSSARY.md` holds the terms, so use them in code, copy and issues.

## Rules

- The app never sends data anywhere. Everything is bundled, and the page's content security policy
  blocks network requests.
- This repo is public. Never commit or paste real trips, Timeline exports or backups, in issues either.
- Data licences are listed in `README.md` and credited in the app's footer. Keep both in step.

## Commands

```sh
bun install
bun run build   # dist/index.html (empty) and dist/example.html (made-up trips)
bun run android # APKs; set-up and signing are in docs/reference/android-build.md
```

There are no tests or other gates yet.

## Tracker

GitHub Issues: see `docs/agents/issue-tracker.md`.
