# Web hosting

The web version is at https://everywhereiglow.app. It is moving from GitHub Pages to Cloudflare
([#58](https://github.com/XDGFX/everywhere-i-glow/issues/58)). Until [the move](#the-move) is done, Pages serves it.

Every push to `main` builds and publishes it through `.github/workflows/web.yml`. To publish again without a push, run that
workflow by hand. To go back, revert the commit on `main`. A failed build leaves the last version up.

The build puts what is published in `dist/site`, and nothing else is: the page, `404.html`, `404.jpg`, `preview.jpg` and `favicon.ico`.

`preview.jpg` is the picture other sites and chat apps show with a link. They fetch it from the address in the page's `og:image` tag, so
it can't be bundled into the page; the app itself never loads it. `scripts/readme.ts` says how to make it again. Apps
keep old previews for a while, so a new picture may need a new file name.

Browsers use the icon bundled in the page. `favicon.ico` is the same drawing for search engines and `404.html`, which is shown for
any address that doesn't exist. `404.jpg` is a screenshot of the empty app with its interface hidden, turned to the Pacific.

## The address

A map on the web belongs to the exact address it was made at, so a new address opens an empty map.
`everywhereiglow.app` is the only one: `www` and `xdgfx.github.io/everywhere-i-glow` redirect to it. Changing host is safe if
the address stays the same. That is why the Worker has no `workers.dev` address.

`.app` addresses only open over HTTPS, so a host needs its certificate before it takes any visitors.

## Cloudflare

`wrangler.jsonc` describes a Worker, `everywhere-i-glow`, that is only static files. Cloudflare
[doesn't charge for or limit those](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), up to 25 MB a file.

- **Try it here:** `bun run build`, then `bunx wrangler dev`.
- **Check any address:** `bun scripts/check-site.ts <address> [folder]` compares what it serves with a build. A Mac packs the towns
  differently from the Linux workflow, so for the live site use the workflow's files: `gh run download <run> -n site -D <folder>`.
- **Adding code (#59):** set `main`, and list the code's paths in `assets.run_worker_first`. The page and wrong addresses are
  still served without running it, so they stay free.
- **No `_headers` file:** the defaults make browsers check for a new version on each visit. Don't add `no-transform` to keep
  Cloudflare's hands off the page: it also turns off compression, and the page would be 6.3 MB instead of 4.3 MB.

The route `everywhereiglow.app/*` is left out of `wrangler.jsonc` on purpose. It is set once in Cloudflare, so the publishing
token can update this one Worker and touch nothing else, including DNS.

### Settings that must stay off

Cloudflare turns some of these on by itself for free domains. They add scripts or links to the page, or have browsers contact Cloudflare:
Web Analytics (RUM), Email Address Obfuscation, Rocket Loader, Automatic HTTPS Rewrites, Network Error Logging, Speed Brain,
Bot Fight Mode, AI Labyrinth and Zaraz. The content security policy in `src/index.html` would block the scripts from
other addresses, but not inline ones. Always Use HTTPS stays on.

## DNS

At Porkbun, which stays the registrar. This is every record as of 28 December 2026, for copying and for going back. TTLs are 600.
There is no AAAA, CAA, DMARC or DKIM record, and no DNSSEC.

| Type | Host | Answer |
|---|---|---|
| NS | (blank) | `curitiba`, `fortaleza`, `maceio` and `salvador`, all `.ns.porkbun.com` |
| A | (blank) | `185.199.108.153` |
| A | (blank) | `185.199.109.153` |
| A | (blank) | `185.199.110.153` |
| A | (blank) | `185.199.111.153` |
| CNAME | `www` | `xdgfx.github.io` |
| MX | (blank) | `10 fwd1.porkbun.com` |
| MX | (blank) | `20 fwd2.porkbun.com` |
| TXT | (blank) | `v=spf1 include:_spf.porkbun.com ~all` |
| TXT | `_github-pages-challenge-XDGFX` | `f963b37c49a6be1eb6611f2948dc9a` |

The last record stops anyone else claiming the domain on GitHub, so keep it for as long as Pages is set up.

Email to the domain is forwarded by Porkbun. That
[works with other nameservers](https://kb.porkbun.com/article/47-how-to-use-porkbun-email-when-your-dns-is-hosted-elsewhere)
as long as the two MX records and the SPF record are copied there. The forwards themselves are still changed at Porkbun, but its
offers to fix DNS no longer do anything. If it ever stops working, Cloudflare Email Routing is free and does the same job with its own records.

## The move

The steps for switching, and for going back, are in a comment on [#58](https://github.com/XDGFX/everywhere-i-glow/issues/58).
The workflow's `cloudflare` job is skipped until the repository variable `CLOUDFLARE` is `on`, so Pages is unaffected before then.
It reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the `cloudflare` environment, which only `main` can use. The token
has one permission: [Workers Editor](https://developers.cloudflare.com/workers/authorization/workers/) on this Worker alone.

`xdgfx.github.io/everywhere-i-glow` redirects only because the repo's Pages settings name the domain, so leave Pages and its
custom domain set up after the move, even though it no longer publishes.

## Privacy

GitHub [logs visitors' IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection).
Cloudflare handles them too, and [shows the owner](https://developers.cloudflare.com/analytics/account-and-zone-analytics/zone-analytics/)
visit counts and countries, and the addresses of requests it treats as threats. `PRIVACY.md` says so. Don't add analytics.

## Limits

Pages has a [soft limit of 100 GB a month](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
roughly 23,000 first visits at 4.3 MB each. Cloudflare has none for static files.
