# Web hosting

The web version is at https://everywhereiglow.app, on GitHub Pages. Every push to `main` builds and publishes it through
`.github/workflows/web.yml`. To publish again without a push, run that workflow by hand. To go back, revert the commit on `main`.

Only `dist/index.html` is published. A failed build leaves the last version up.

## The address

A map on the web belongs to the exact address it was made at, so a new address opens an empty map.
`everywhereiglow.app` is the only one: `www` and `xdgfx.github.io/everywhere-i-glow` redirect to it. Changing host is safe if
the address stays the same.

The custom domain is set in the repo's Pages settings, so there is no `CNAME` file. DNS is at Porkbun:

| Type | Host | Answer |
|---|---|---|
| A | (blank) | `185.199.108.153` |
| A | (blank) | `185.199.109.153` |
| A | (blank) | `185.199.110.153` |
| A | (blank) | `185.199.111.153` |
| CNAME | `www` | `xdgfx.github.io` |
| TXT | `_github-pages-challenge-XDGFX` | from GitHub's Pages settings for the account |

The TXT record stops anyone else claiming the domain on GitHub, so keep it. `.app` addresses only open over HTTPS; GitHub
issues and renews the certificate.

## Privacy

GitHub [logs visitors' IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection),
which `PRIVACY.md` says. Nothing else is recorded: don't add analytics. The content security policy is in `src/index.html`,
because Pages can't set headers.

## Limits

Pages has a [soft limit of 100 GB a month](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
The page is about 4.3 MB compressed, so that is roughly 23,000 first visits. If it gets close, move to a host without
that limit and keep the address.
