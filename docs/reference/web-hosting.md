# Web hosting

The web version is at https://everywhereiglow.app. It is moving from GitHub Pages to Cloudflare
([#58](https://github.com/XDGFX/everywhere-i-glow/issues/58)). Until [the move](#the-move) is done, Pages serves it.

Every push to `main` builds and publishes it through `.github/workflows/web.yml`. To publish again without a push, run that
workflow by hand. To go back, revert the commit on `main`, but [keep the mailbox](#going-back). A failed build leaves the last version up.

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

There are two Workers. Both are static files, apart from `/sync` on the first, where [devices sync](sync.md). Cloudflare
[doesn't charge for or limit those](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), up to 25 MB a file.

| Worker | Config | Address | Deployed by |
|---|---|---|---|
| `everywhere-i-glow` | `wrangler.jsonc` | `everywhereiglow.app` | every push to `main` |
| `everywhere-i-glow-www` | `www/wrangler.jsonc` | `www.everywhereiglow.app`, which redirects | by hand, if it ever changes |

- **Try it here:** `bun run build`, then `bunx wrangler dev --env=""`.
- **Code:** `worker/index.ts` only runs for the paths in `assets.run_worker_first`. The page and wrong addresses are
  served without it, so they stay free. Syncing needs the page and `/sync` at the same address, so it doesn't work at `try.`
- **No `_headers` file:** the defaults make browsers check for a new version on each visit. Don't add `no-transform` to keep
  Cloudflare's hands off the page: it also turns off compression, and the page would be 6.3 MB instead of 4.3 MB.

### Addresses and permissions

Each address is a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/): Cloudflare makes
its DNS record and certificate. It refuses a name that already has an A, AAAA or CNAME record somebody else made
([error 100117](https://github.com/cloudflare/workers-sdk/issues/9878)), even though Wrangler asks it to replace them. Delete those first.

The main Worker's address is in `env.live`, and is claimed once with `bunx wrangler triggers deploy --env live`. Publishing
uses the top of the file, which has no address, so it leaves the claim alone. That way the token in GitHub has one permission:
[Editor](https://developers.cloudflare.com/workers/authorization/workers/) on the Worker `everywhere-i-glow` alone. The workflow reads
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the `cloudflare` environment, which only `main` can use.

Editor is [enough for Durable Objects](https://developers.cloudflare.com/workers/authorization/durable-objects/) too, and for the rate limit, which isn't
a separate thing to have access to.

Claiming needs the Wrangler login on Cal's Mac. That login can't change DNS records or the domain's settings; only the dashboard can.
Claiming again is safe: `triggers deploy` uploads no code, so it leaves the mailbox alone, though it warns that `env.live` lacks the bindings.
`wrangler deploy --env live` would really publish without them, and stop syncing.

### Going back

The page, the Worker's code and its bindings go live together, in one upload after the files. If that is refused, the last version stays up. If a
later step or the check fails, the new version is already up.

The first deploy with the mailbox [can't be undone](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/#bindings) with `wrangler rollback`, which only
goes back as far as that one. A plain revert of it would also fail, because the mailbox's class can't just disappear. To take syncing out of the page,
revert, but keep `worker/`, `src/wire.ts` and `wrangler.jsonc` as they were:

```sh
git revert --no-commit -m 1 <merge> && git checkout <merge> -- worker src/wire.ts wrangler.jsonc
```

Older pages open a synced map and ignore the rest of what is stored. Never add a `deleted_classes` migration to get a deploy through:
it deletes everyone's synced maps for good.

### Checking what is added

`bun scripts/check-site.ts <address> [folder]` compares what an address serves with a build. The workflow runs it after each deploy, against
the address in the repository variable `CLOUDFLARE`. By hand, compare with the workflow's files, because a Mac packs the towns differently:
`gh run download <run> -n site -D <folder>`. A run from Europe, or through a VPN there, can't see [Web Analytics](#privacy), which Cloudflare leaves out for visitors there.

It allows Web Analytics and Network Error Logging, and fails on anything else. If it does, turn off what matches in the dashboard. Cloudflare turns some of these on by itself for free domains:

| It finds | Turn off |
|---|---|
| `speculation-rules` header | Speed Brain |
| `email-decode` or `[email protected]` | Email Address Obfuscation |
| `rocket-loader` | Rocket Loader |
| `http:` links turned into `https:` | Automatic HTTPS Rewrites |
| `/cdn-cgi/challenge-platform` or a cookie | Bot Fight Mode |
| Hidden links | AI Labyrinth |

The page has no email addresses in it, so Email Address Obfuscation has nothing to change today. The page's content security policy
blocks scripts from anywhere but Web Analytics, but not inline ones. It only lets the page connect to `/sync` and to where Web Analytics reports.

Always Use HTTPS is worth turning on but not needed: browsers never use plain HTTP for `.app`.

## DNS

Porkbun is the registrar. Cloudflare has answered for the domain since 28 December 2026. This is every record Porkbun had then, for
going back. TTLs are 600. There is no AAAA, CAA or DMARC record, and no DNSSEC.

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
| TXT | `resend._domainkey` | the DKIM key, from Resend |
| MX | `send` | `10 feedback-smtp.ap-northeast-1.amazonses.com` |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` |
| CNAME | `rsend` | `send.forge.rmta.net` |
| TXT | `_github-pages-challenge-XDGFX` | `f963b37c49a6be1eb6611f2948dc9a` |

The four before last are for sending mail from the domain through Resend. The last record proves the domain is ours to GitHub. It isn't on Cloudflare, and needn't be: while this repo's Pages settings name the
domain, nobody else's can.

Email to the domain is forwarded by Porkbun. That
[works with other nameservers](https://kb.porkbun.com/article/47-how-to-use-porkbun-email-when-your-dns-is-hosted-elsewhere)
as long as the two MX records and the SPF record are copied there. The forwards themselves are still changed at Porkbun, but its
offers to fix DNS no longer do anything. To test it, send
through Resend: Gmail hides a message sent from the same account it forwards to, even under another address. If it ever stops working, Cloudflare Email Routing is free and does the same job with its own records.

## The move

The steps for switching, and for going back, are in a comment on [#58](https://github.com/XDGFX/everywhere-i-glow/issues/58).
The workflow's `cloudflare` job is skipped until the repository variable `CLOUDFLARE` is set, so Pages is unaffected before then.

`xdgfx.github.io/everywhere-i-glow` redirects only because the repo's Pages settings name the domain, so leave Pages and its
custom domain set up after the move, even though it no longer publishes.

## Privacy

GitHub [logs visitors' IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection).
Cloudflare handles them too, and [shows the owner](https://developers.cloudflare.com/analytics/account-and-zone-analytics/zone-analytics/)
visit counts and countries, and the addresses of requests it treats as threats. `PRIVACY.md` says so.

The website also has [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) and Network Error Logging, both
turned on in the dashboard. Web Analytics must stay on "Enable, excluding visitor data in the EU", as `PRIVACY.md` promises.

- Cloudflare adds the script to the page itself. `build.ts` allows it in the website's page only, so the Android app can only connect to `/sync`.
- The script reports the page's address without what follows `#`, where maps in links are. It also names the element that was
  slowest to respond, was largest or moved most, by `id`, tag and class. Text and other attributes aren't sent, apart from the start of the largest picture's address.
- That was checked on 28 December 2026 by running its version 2026.10.1 on the page, including while pairing with a link and with a code on screen.
  Cloudflare can change it at any time, and it runs in the page, where it could read the map and the [sync code](sync.md#the-code).

## Limits

Pages has a [soft limit of 100 GB a month](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
roughly 23,000 first visits at 4.3 MB each. Cloudflare has none for static files.
