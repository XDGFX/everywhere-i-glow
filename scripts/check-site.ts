// Checks that an address serves exactly what was built: `bun scripts/check-site.ts https://everywhereiglow.app [folder]`.
// The towns are packed differently on macOS and Linux, so compare the live site with the `site` folder its workflow run
// built, not one built on a Mac: see docs/reference/web-hosting.md.
const [address, folder = "dist/site"] = process.argv.slice(2);
if (!address) throw new Error("Which address?");
const base = new URL(address);
let failed = false;
const check = (what: string, ok: boolean, found: unknown = "") => { failed ||= !ok; console.log(ok ? "ok  " : "FAIL", what, ok ? "" : found); };
// Cloudflare only adds scripts to pages it thinks a browser asked for.
const get = (url: URL) => fetch(url, { redirect: "manual", headers: { accept: "text/html,*/*", "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36" } });
const same = async (path: string, file: string, status: number, type: RegExp) => {
  const r = await get(new URL(path, base)), body = Buffer.from(await r.arrayBuffer()), built = Buffer.from(await Bun.file(`${folder}/${file}`).arrayBuffer());
  check(`${path} is ${status}`, r.status === status, r.status);
  check(`${path} is byte for byte ${file}`, body.equals(built), `${body.length} bytes, built ${built.length}`);
  check(`${path} has the right type`, type.test(r.headers.get("content-type") ?? ""), r.headers.get("content-type"));
  // These would set cookies, or have browsers report to or fetch from somewhere else.
  const extra = ["set-cookie", "nel", "report-to", "reporting-endpoints", "speculation-rules", "link"].filter((h) => r.headers.has(h));
  check(`${path} has no extra headers`, !extra.length, extra);
};
// Cloudflare leaves the charset out, and the pages say it themselves.
const page = /^text\/html(; charset=utf-8)?$/i;
await same("/", "index.html", 200, page);
await same("/no-such-page", "404.html", 404, page);
await same("/no/such/page", "404.html", 404, page);
await same("/404.jpg", "404.jpg", 200, /^image\/jpeg$/);
await same("/preview.jpg", "preview.jpg", 200, /^image\/jpeg$/);
await same("/favicon.ico", "favicon.ico", 200, /^image\/(x-icon|vnd\.microsoft\.icon)$/);
if (base.hostname === "everywhereiglow.app") {
  const goes = async (from: string, to: string) => { const r = await get(new URL(from)); check(`${from} goes to ${to}`, r.status === 301 && r.headers.get("location") === to, `${r.status} ${r.headers.get("location")}`); };
  await goes("https://www.everywhereiglow.app/a?b=c", "https://everywhereiglow.app/a?b=c");
  await goes("http://www.everywhereiglow.app/a", "https://everywhereiglow.app/a");
  await goes("https://xdgfx.github.io/everywhere-i-glow/", "https://everywhereiglow.app/");
  // Not a failure: browsers never use plain HTTP for .app addresses.
  if ((await get(new URL("http://everywhereiglow.app/"))).status !== 301) console.log("note http://everywhereiglow.app isn't sent to https");
}
if (failed) process.exit(1);
