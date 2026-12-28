# Everywhere I Glow privacy policy

Last updated: 28 December 2026

This is the privacy policy for Everywhere I Glow, an Android app made by [XDGFX](https://github.com/XDGFX).
The web version is covered [at the end](#the-web-version).

**Your map stays on your phone unless you choose otherwise, and I can't see it.** The app has no account, adverts or
analytics. It only uses the internet if you turn on [syncing](#syncing-your-devices).

## What the app keeps

- **The places you add:** the town, its country and rough position, how long you stayed, whether you remember it, and
  anything you write under "When".
- **Your map as it was before your last change,** in case the new one can't be opened. If a saved map is ever
  damaged, that file is kept as well.
- **Whether music and sounds are on.**
- **If you turn on syncing:** your code, and when each place was last changed, including places you've since removed.

The app never asks for your phone's location. The globe starts near you by looking at your phone's time zone.

## Files you import

If you import a Google Maps Timeline export or another file, the app reads it on your phone. A Timeline export can hold a
detailed history of where you've been. The app keeps only the places you choose to add, not the file or the rest of
what's in it.

## When your map leaves your phone

Only in these cases, and none of them sends it to me in a form I can read:

- **Android's backup.** If backup is on, Android can include your map in the backup in your Google account. The app only
  allows this when the backup is end-to-end encrypted.
- **A new phone.** Android can copy your map across when you set up a new phone from your old one.
- **A copy you save.** "Save a copy" puts a file wherever you choose. It isn't encrypted, so keep it somewhere you trust.
- **A link you share.** "Share your map" makes a link with your places in it, without what you wrote under "When". Anyone who has
  the link can see them, including the chat or email service you send it through, and it can't be taken back.
- **Syncing.** If you turn it on, an encrypted copy goes to a server, as below.

## Syncing your devices

This is off until you turn it on. It works the same in the app and on the web, except that on the web you also
[trust the page Cloudflare sends you](#the-web-version).

Your map is encrypted on your device before it's sent, including your notes and the places you've removed. Only your devices have the
code that opens it. The copy on the server can't be read without that code, by me or by Cloudflare, which runs the server for me.

- **What Cloudflare handles:** the encrypted copy, its size, when your devices connect and how many, a random-looking address for the
  copy, and your devices' IP addresses, like any website. IP addresses are also used to limit how often one can connect.
  I don't store them, but Cloudflare can show me figures about connections that include them. Its [privacy policy](https://www.cloudflare.com/privacypolicy/) covers the rest.
- **Your code:** anyone who has it can see, change and delete the synced map. If you lose your devices and the code, nobody can get the
  synced map back. A code opened as a link may stay in your browser's history.
- **Keeping and deleting:** the copy is kept until you delete it, however long you're away. "Stop on this device" leaves it there. "Delete
  synced copy" removes it and stops all your devices, which keep their maps. A note that it was deleted stays, with no
  map in it. Cloudflare can recover deleted data, still encrypted, for up to 30 days. Uninstalling the app doesn't delete the copy.

## Keeping and deleting

Your places are kept until you remove them. You can remove a place in the app. The version before your last change is
replaced the next time you change something. To delete everything on your phone, uninstall the app or clear its storage in
Android's settings. Copies you saved, and backups in your Google account, are deleted separately, from wherever they are.

On your phone, Android stops other apps from reading your map.

## Links and Google Play

Some links in Settings, such as the one to donate, open in your browser. The website you visit has its own privacy
policy, and the app tells it nothing about your map.

Google Play has [its own privacy policy](https://policies.google.com/privacy) too. It can show me general figures
about the app, such as how many people installed it and whether it crashed, but nothing from your map.

## The web version

The web version, at [everywhereiglow.app](https://everywhereiglow.app), works much the same way: your map stays in your browser unless you
share or sync it, and I can't see it. There is no account, and there are no adverts or cookies. Files you import are read in your browser.

- **Opening the page.** It's moving from GitHub Pages to Cloudflare, so either may send it to you. Like any web host, they
  see your IP address when your browser fetches the page. [GitHub logs it for security](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection),
  and I can't see those logs. Cloudflare shows me figures about visits, such as how many there were and from which
  countries, and these can include IP addresses.
  [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) and
  [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/) cover the rest. Once open, the page only
  connects to Cloudflare. It only sends your map there if you turn on [syncing](#syncing-your-devices), and then it's encrypted.
- **Counting visits.** I use [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/) to see how many people visit, from
  which countries and websites, on what kind of browser and device, and how fast the page loads. It's left out for visitors in the
  EU, the UK and Switzerland. Your browser may also tell Cloudflare if it has trouble reaching the site. None of this includes
  your map, your sync code, or what's in a link someone shared with you.
- **Trusting the page.** Your map and sync code are kept in your browser, where the page can read them. Cloudflare delivers the page
  and the script that counts visits, so on the web you're trusting it not to change either one to read them. The Android app has its own
  copy of the page and no such script.
- **Keeping and deleting.** Your map isn't backed up unless you save a copy. Clearing this site's data in your browser
  deletes it, and some browsers do that by themselves if you don't visit for a while. A synced copy stays until you delete it.
- **Shared maps.** The map is in the part of the link after `#`, which browsers don't send to the website. It may stay in the
  browser history of whoever opens it. Looking at someone else's map saves nothing and doesn't touch yours.

## Changes and questions

If this policy changes, the new version will be here with a new date, and
[every earlier version](https://github.com/XDGFX/everywhere-i-glow/commits/main/PRIVACY.md) stays public.

For questions about privacy, email the address on the app's Google Play page, or
[open an issue on GitHub](https://github.com/XDGFX/everywhere-i-glow/issues). Issues are public, so please don't put your trips in one.
