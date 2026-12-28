import type { End } from "../line";
import { syncLink } from "../link";
import { canSync, lights, onArrival, places, trouble } from "../map";
import { pairing } from "../pairing";
import { readCode, spaced } from "../secret";
import { erase, join, off, onDeleted, onStatus, status, type Status } from "../sync";
import { about, label, open, round } from "./country";
import { h, toast } from "./dom";
import { undo } from "./found";
import { home } from "./home";
import { APP, canGetApp, code as picture, onAndroid } from "./move";
import { above, backButton, body, globe, island, onBack, sheet, showing } from "./stage";
import { stats } from "./stats";

const SAYS: Record<Status, string> = {
  off: "", waiting: "Not connected. Changes are kept here and sent later.", elsewhere: "Another tab is keeping this map in sync.",
  sending: "Sending your changes.", synced: "Up to date.", full: "Your map is too big to sync, so changes stay on this device.",
  unreadable: "The synced copy can't be read. Your map here is fine. Stop syncing, then start again with a new code.",
  newer: "Another device has a newer version. Update this one to keep syncing.",
};
const WRONG: Partial<Record<End, string>> = {
  none: "There's no map for that code. Check it and try again.", deleted: "The synced copy for that code was deleted. Start again with a new code.",
  refused: "There's no map for that code. Check it and try again.", busy: "Too many tries. Wait a minute, then try again.",
  newer: "That map is from a newer version. Update this one first.", unreadable: "The synced copy for that code can't be read. Start again with a new code.",
};

function settle() {
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
}
const line = (name: string, onclick: () => void) => h("button", { className: "line", onclick }, name);
const top = (name: string) => h("header", {}, backButton(), h("h1", {}, name));

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied.`);
  } catch {
    toast(`The ${what.toLowerCase()} couldn't be copied for you.`);
  }
}

/** Starts syncing, with a code from another device if there is one. */
async function connect(from: () => void, code?: string) {
  const button = body.querySelector<HTMLButtonElement>(".go"), before = lights.length;
  if (button) button.disabled = true;
  let found: Awaited<ReturnType<typeof join>>;
  try { found = await join(code); } catch (e) {
    console.error("Could not start syncing", e);
    found = "lost";
  }
  if (button) button.disabled = false;
  const here = button?.isConnected && showing() === "sync";
  if (found !== "there") return toast(WRONG[found] ?? "Couldn't connect, so nothing changed. Check your internet and try again.");
  if (!here) return toast("Syncing is on.");
  if (!code) return sync(from);
  home();
  toast(before ? "Syncing is on. Both maps are being combined." : "Syncing is on.");
}

/** Everything about syncing, for before and after it's turned on. */
export function sync(from: () => void) {
  const again = () => sync(from);
  if (!pairing) {
    sheet("sync", top("Sync your devices"),
      h("p", {}, "Keep your map the same on your phone and computer. There's no account."),
      h("p", { className: "after" }, "It's encrypted before it leaves this device, and only your code opens it. Anyone with the code can see and change your map."),
      h("div", { className: "acts" }, line("Enter a code", () => enter(again)), h("button", { className: "go", onclick: () => void connect(from) }, "Start")));
  } else {
    const { code } = pairing, link = syncLink(code), says = h("p", { className: "soft", role: "status" }, SAYS[status]);
    told = () => { says.textContent = SAYS[status]; };
    sheet("sync", top("Sync your devices"), says, picture(link),
      h("p", { className: "scan" }, "Scan with your other device, or enter this code in its Settings."),
      h("p", { className: "secret" }, spaced(code)),
      h("div", { className: "acts" }, line("Copy code", () => void copy(spaced(code), "Code")), line("Copy link", () => void copy(link, "Link"))),
      h("p", { className: "after" }, "Keep the code somewhere safe and private. If you lose your devices, it's the only way to get this map back."),
      h("div", { className: "acts" }, line("Stop on this device", () => {
        if (!confirm("Stop syncing on this device? Your map stays here. You'll need the code to sync again.")) return;
        off();
        from();
        toast("This device has stopped syncing.");
      }), line("Delete synced copy", () => void remove(from))));
  }
  settle();
  onBack(from);
}
/** Changes what the sheet on show says about how syncing is going. */
let told = () => {};
onStatus(() => told());

async function remove(from: () => void) {
  if (!confirm("Delete the synced copy? Every device stops syncing and keeps the map it has. The code stops working.")) return;
  const gone = await erase();
  if (gone && showing() === "sync") from();
  toast(gone ? "The synced copy is deleted. Your map is still here." : "Couldn't connect, so the synced copy is still there. Try again later.");
}

function enter(from: () => void) {
  const field = h("input", { className: "field", placeholder: "Code or link", autocomplete: "off", autocapitalize: "characters", spellcheck: false, "aria-label": "Code from your other device" });
  const go = () => {
    const code = readCode(field.value);
    if (!code) return toast("That isn't a whole code. It has 24 letters and numbers.");
    field.blur();
    void connect(from, code);
  };
  field.onkeydown = (e) => { if (e.key === "Enter") go(); };
  sheet("sync", top("Enter a code"), h("p", {}, "On your other device, open Settings, then Sync your devices."), h("div", { className: "after" }, field),
    lights.length > 0 && h("p", { className: "soft after" }, "Both maps will be combined."), h("div", { className: "acts" }, h("button", { className: "go", onclick: go }, "Sync")));
  settle();
  onBack(from);
}

/** Asks before syncing with a code that arrived in a link, because anyone can send one. */
export function asked(text: string) {
  const code = readCode(text);
  home();
  if (!code) return toast("That link is broken or was cut short. Try scanning it again.");
  if (!canSync()) return toast("This map can't be synced.");
  if (pairing?.code === code) return toast("This device already syncs with that map.");
  if (pairing) return toast("This device already syncs with another map. Stop that first, in Settings.");
  sheet("sync", top("Sync this device?"),
    h("p", {}, "Only do this if the code came from your own device. Whoever has it can see and change your map."),
    lights.length > 0 && h("p", { className: "after" }, `The ${places(lights.length)} here will be combined with the synced map.`),
    h("p", { className: "soft after" }, "To sync somewhere else on this device, such as a Home Screen app, copy the code and enter it in Settings there."),
    h("div", { className: "acts" }, line("Copy code", () => void copy(spaced(code), "Code")),
      canGetApp() && onAndroid() && h("a", { className: "line", href: `intent://sync/${code}#Intent;scheme=everywhereiglow;package=${APP};end` }, "Use the app"),
      h("button", { className: "go", onclick: () => void connect(home, code) }, "Sync")));
  settle();
  onBack(home);
}

onDeleted(() => {
  if (showing() === "sync") home();
  toast("The synced copy was deleted, so syncing has stopped. Your map is still here.");
});
onArrival((restored) => {
  // Anything being chosen is left alone.
  if (showing() === "stats") stats(body.scrollTop);
  if (showing() === "land" && open && !round) {
    island.redraw();
    about(open);
    label();
  }
  if (restored && !trouble) toast("Your map was replaced from another device.", { name: "Undo", go: undo });
});
