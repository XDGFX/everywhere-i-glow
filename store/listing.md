# Play Store listing

What to paste into the Play Console. Google doesn’t allow words in capitals, emoji in the name, or claims such as "best" or "#1".

## App name (30 characters at most)

```text
Everywhere I Glow: Travel Map
```

## Short description (80 at most)

```text
A map of everywhere you’ve been. The longer you stay, the further it glows.
```

## Full description (4,000 at most)

```text
Every trip leaves a light on.

Everywhere I Glow is a map of all the places you’ve been. Add a town, say how long you stayed, and it lights up on your globe. A weekend away makes a small glow, and somewhere you’ve lived makes a big one.

New country? Release the birds!
Every new country gets a little celebration, and a sticker to keep.

Fall for a place and watch it glow
Stays run from “Passed through” to “Lived there”. The longer you were there, the bigger the light. Airport layovers show up too, but they don’t count as a country.

Come home with a sticker
There’s one for every country you’ve been to. Collect them by continent and see how much of each country you’ve lit up.

All those road trips add up
Open a country to see all your stays there. The more you explore, the more of it lights up.

So that’s why you needed a coat
See the coldest, wettest, tallest and emptiest countries you’ve been to, and the furthest north and south you’ve made it.

Too little to remember?
Mark trips from when you were small and they’ll glow blue. They don’t count, so you’ll have to go back.

Bring your old trips
Import your Google Maps Timeline from an Android phone and choose which places to add.

On your phone and your computer
Turn on syncing to keep the same map on both. There’s no account, and it’s encrypted so that only your devices can read it.

So, where to next?
```

## What's new, for the first release

```text
Hello, world! This is the very first version of Everywhere I Glow. Add the places you’ve been and light up your globe.
```

## What's new in 0.8.0

```text
Keep the same map on your phone and computer: turn on syncing in Settings. There’s no account, and it’s encrypted so that only your devices can read it.

You can also share your map as a link, for anyone to look around.
```

## What's new in 0.8.1

```text
Choosing how long you stayed is much smoother in countries where you’ve added lots of places.

Music and sounds now have their own volumes, and everything is more evenly balanced. Settings is easier to find your way around, and long notes no longer cover the names of your stays.
```

## What's new in 0.9.0

```text
Zoom in much closer: even the smallest countries, such as Liechtenstein and San Marino, now show their real shape.

Adding places is easier too, with a few suggestions first and then every country by continent.
```

## Answers for the Console

| | |
|---|---|
| Category | Travel & Local |
| Price, adverts, in-app purchases | Free, none, none |
| Privacy policy | https://github.com/XDGFX/everywhere-i-glow/blob/main/PRIVACY.md |
| App access | Everything is available without signing in |
| Data safety: does the app collect or share any of the required user data types? | No |

**Why "No" is still right with syncing:** the app has internet access, only for [syncing](../docs/reference/sync.md), which is off until
someone turns it on. Google counts data as collected when an app sends it off the phone, but
[not when it is end-to-end encrypted](https://support.google.com/googleplay/android-developer/answer/10787469), so that nobody
but the sender and recipient can read it. Only the person's own devices have the key. The same goes for Android's backup, which the
app only allows when it is end-to-end encrypted. Google says to declare IP addresses by what they're used for. Here they only carry
the connection and limit how often one can connect, not find where someone is or who they are.

**Before the first version with syncing goes on Google Play:**

- Go through the Data safety form again. If Google sees the IP addresses differently, the likely answer is "Device or other IDs", collected,
  optional, for "Fraud prevention, security, and compliance", encrypted in transit, not shared.
- If it asks how to delete data: Settings → Sync your devices → Delete synced copy.
- Check that the privacy policy on `main` is the one that covers syncing, and paste in the new full description.

If the app ever sends anything else, or gains a library that does, these answers and `PRIVACY.md` have to change first.
