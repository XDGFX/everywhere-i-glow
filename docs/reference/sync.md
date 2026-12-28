# Syncing devices

Settings → Sync your devices keeps one person's map the same on several devices, without an account. It's off until someone
turns it on, and until then nothing connects to the mailbox.

| Part | Where |
|---|---|
| What changed when, and merging | `src/merge.ts`, used by `src/map.ts` |
| Codes, keys and encryption | `src/secret.ts` |
| One connection to a mailbox | `src/line.ts` |
| When to connect, tabs, starting and stopping | `src/sync.ts` |
| Screens | `src/ui/sync.ts` |
| The mailbox | `worker/index.ts`, a Cloudflare Durable Object |
| What both ends agree on | `src/wire.ts` |

## Trying it here

`bun run sync` builds the page to use this computer, then serves it at http://localhost:8787. Open that in two browser profiles.
An ordinary build only ever connects to `everywhereiglow.app`, so run `bun run build` again afterwards.

`bun run test` runs the merging and encryption tests, and pairs of devices against the real Worker on this computer.

## The code

A code is 120 random bits, written as 24 letters and numbers. It's shown as a QR code, a link (`#sync=`) and text, and is also the
recovery code. [HKDF](https://developer.mozilla.org/en-US/docs/Web/API/HkdfParams) turns it into three things that don't give each other away:

| | Used for | Cloudflare gets |
|---|---|---|
| Address | Finding the mailbox | Yes |
| Pass | Opening the mailbox: reading, writing or deleting | Yes, but only stores a hash |
| Key | Encrypting the map with AES-256-GCM | Never |

- The mailbox's first connection sets its pass. After that, someone who has only seen the address can't read, write or delete.
- The address and pass are sent as WebSocket protocols, not in the web address, so they stay out of ordinary logs. Worker logs are off in `wrangler.jsonc`.
- Opening a link always asks first, because anyone could send someone a link to their own mailbox.
- The code is in local storage as `have-been.sync`. It's in no backup, so a new phone has to be paired again.

**The mailbox can learn** that a mailbox exists and when it's used, the IP addresses that connect, how many devices are connected, and
roughly how big the map is. **It can't learn** any place, date or note, or change any of them without devices noticing.

**Weaknesses:**

- Anyone with the code can see, change and delete the synced map, for good. The only way to take a device out is to delete the synced copy and start again with a new code.
- The code is in the link until the page has loaded, so a browser may keep it in its history, and sync that history.
- Whoever runs the server can hold back changes, or delete the copy. An old copy sent again does nothing to a device that has seen a newer one, but a newly paired device would start from it.
- The web page itself comes from the same server, and Cloudflare adds its [analytics script](web-hosting.md#privacy) to it. Either could be changed to read the code and send it away. The Android app has its own copy of the page, without the script.

## Merging

Each area has the time of its last change, and either a light or nothing. Nothing means the light was removed, and is remembered for as long
as the map is synced so that a device that was away can't bring it back. For each area, the newest change wins.

- **Restoring** also sets when the whole map was replaced, and everything older is dropped, even changes nobody has seen yet. Undoing a restore does the same with the map from before, and either device can do it.
- **Pairing** a device that has places combines both maps as an import would: the longer stay wins. So nothing is lost, but a place removed on one device and still on the other comes back.
- **Clocks:** the mailbox says what time it is, and each device corrects its own clock by that. A change is also always later than every change its device has seen. Two devices offline with wrong clocks can still have the older change win.
- **Versions:** areas are named by the position of their best-known town, not by a light's `id`. Each device sends back what it was given as it was, and only moves lights to its own version's areas to show them.

## The mailbox

It stores one encrypted map, a count of how many there have been, and the hash of the pass. A device sends its whole map with the count it last saw. If another
device got in first, the mailbox answers with the newer map, which the device merges and sends again.

- **Deleting** leaves a note that it was deleted, without the map, so that a device that comes back later stops instead of making it again. Cloudflare can restore a Durable Object to any point in [the last 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api), so an encrypted copy may last that long.
- Mailboxes never expire.
- **Limits:** 128 KB, or about 4,000 places; 60 messages a minute; 20 connections; and 60 connections a minute from one IP address, of which making a mailbox counts as ten.
- **Free plan:** 100,000 requests a day, 100,000 rows written a day and 5 GB in all. Over a limit, connecting fails, devices keep working and try again, up to 5 minutes apart. The page is not affected. Someone determined, with many IP addresses, could use up the limits and stop syncing for everyone, but not reach a map.

## Connections

One WebSocket is open while the app is in view, and closes 30 seconds after it's hidden. In a browser, one tab holds it, and the
others hear of changes through local storage. A mailbox sleeps between messages, which costs nothing.

Shared maps (`#see=`), the example page, a page opened from a file and a map that couldn't be opened never sync.
The Android app's page has the made-up address `https://everywhere-i-glow.invalid`, which the mailbox lets in besides its own.
