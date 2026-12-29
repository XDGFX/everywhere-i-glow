import { canSync, canUndo, lights, places, readBackup, restore, trouble } from "../map";
import * as sound from "../sound";
import { h, sign, toast } from "./dom";
import { donate } from "./donate";
import { look, undo } from "./found";
import { home, sweep } from "./home";
import { canGetApp, getApp, inAppleTab, keep, onAndroid, PLAY, saveCopy } from "./move";
import { pairing } from "../pairing";
import { share } from "./shared";
import { picture } from "./signs";
import { stats } from "./stats";
import { sync } from "./sync";
import { above, app, backButton, globe, onBack, sheet, showing } from "./stage";

// Kept in the page, because Android answers a file input long after the button was pressed.
const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: () => void chosen() });
const adding = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: () => {
  const picked = adding.files?.[0];
  adding.value = "";
  if (!picked) return;
  if (showing() !== "import") return toast("Nothing was imported, because you left that page.");
  void look(picked);
} });
app.append(file, adding);
addEventListener("exported", (e) => toast((e as CustomEvent<boolean>).detail ? `Saved ${places(lights.length)}.` : "The copy couldn't be saved. Try another folder."));

async function chosen() {
  const picked = file.files?.[0];
  if (!picked) return;
  const next = readBackup(await picked.text().catch(() => ""));
  file.value = "";
  // Reading it can take a while from somewhere like Drive.
  if (showing() !== "backup") return toast("Nothing was restored, because you left that page.");
  if (!next) return toast("That file isn't an Everywhere I Glow map. Nothing changed.");
  if (lights.length && !confirm(`Replace the ${places(lights.length)} on your map with the ${next.length} in this copy?${pairing ? " Your other devices will change too." : ""}`)) return;
  const say = restore(next);
  home();
  void sweep();
  if (!trouble) toast(say, { name: "Undo", go: undo });
}

const line = (name: string, onclick: () => void) => h("button", { className: "line", onclick }, name);
function settle(from: () => void) {
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(from);
}

/** Saving the whole map as a file, or swapping it for one saved before. */
function backup() {
  sheet("backup", h("header", {}, backButton(), h("h1", {}, "Back up or restore")),
    h("p", {}, "A copy is a file with your whole map in it. It isn't encrypted, so keep it somewhere you trust."),
    h("p", { className: "after" }, "Restoring a copy replaces the map that's here now."),
    h("div", { className: "acts" }, line("Restore a copy", () => file.click()), h("button", { className: "go", onclick: saveCopy }, "Save a copy")));
  settle(settings);
}
/** Adding places from a file to the map that's here. */
export function importing() {
  sheet("import", h("header", {}, backButton(), h("h1", {}, "Import places")),
    h("p", {}, "Add places from a Google Maps Timeline export, or a copy of an Everywhere I Glow map. You choose which ones, and your map keeps what it has."),
    h("p", { className: "after" }, "To export your Timeline from an Android phone, open its Settings, then Location, Location services, Timeline, Export Timeline data."),
    h("div", { className: "acts" }, h("button", { className: "go", onclick: () => adding.click() }, "Choose a file")));
  settle(settings);
}

/** How loud a part is, on the same dial as a stay. The dot is where it starts out. */
function dial(part: sound.Part, name: string) {
  const says = h("b", { className: "num" }), along = (v: number) => `calc(30px + (100% - 60px)*${v / 100})`;
  const input = h("input", { type: "range", min: "0", max: "100", step: "1", value: String(sound.volume(part)), "aria-label": name });
  const face = h("div", { className: "dial" }, input, h("i", { style: `left:${along(sound.USUAL[part])}` }));
  const paint = () => {
    const v = +input.value;
    says.textContent = v ? String(v) : "Muted";
    input.setAttribute("aria-valuetext", says.textContent);
    face.style.setProperty("--at", along(v));
    face.style.setProperty("--r", `${7 + 0.17 * v}px`);
  };
  input.oninput = () => {
    paint();
    void sound.setVolume(part, +input.value);
  };
  input.onchange = async () => {
    await sound.setVolume(part, +input.value);
    // Music can be heard already. A tick is as loud as most sounds, where a light is far louder.
    if (part === "sounds" && +input.value) sound.tick(2);
  };
  paint();
  return [h("p", { className: "say" }, h("span", {}, name), says), face];
}

export function settings() {
  const link = (name: string, href: string) => h("a", { href, target: "_blank", rel: "noreferrer" }, name);
  const more = (name: string, ...lines: Node[]) => h("details", { className: "soft" }, h("summary", {}, name), ...lines);
  const way = (picture: Parameters<typeof sign>[0], name: string, what: string, onclick: () => void) =>
    h("button", { className: "row way", onclick }, sign(picture), h("span", { className: "grow" }, name, h("small", {}, what)));
  sheet("settings", h("header", {}, backButton(), h("h1", {}, "Settings")),
    h("section", {}, h("h2", {}, "Your map"),
      canSync() && way("sync", "Sync your devices", pairing ? "On. Your map is the same on each of them" : "Keep one map on your phone and computer", () => sync(settings)),
      lights.length > 0 && way("share", "Share your map", "Send someone a link to look at it", () => share(settings)),
      way("bring", "Import places", "Add them from Google Timeline or a file", importing),
      way("copy", "Back up or restore", "Save your map as a file, or go back to one", backup),
      // Undoing is only offered until the next change.
      canUndo() && h("div", { className: "acts" }, line(`Undo the last ${canUndo()}`, undo))),
    inAppleTab() && h("section", {}, h("h2", {}, "Keep your map"), h("div", { className: "signs" }, h("button", { className: "sign", "aria-label": "Add to your Home Screen", onclick: () => keep(settings) }, picture("home", "Add to Home Screen")))),
    canGetApp() && h("section", {}, h("h2", {}, "On your phone"), h("div", { className: "signs" }, h("a", { className: "sign", href: PLAY, target: "_blank", rel: "noreferrer", "aria-label": "Get it on Google Play" }, picture("play", "Google Play")), lights.length > 0 && h("button", { className: "sign", "aria-label": `Move your map ${onAndroid() ? "to the app" : "to your phone"}`, onclick: () => getApp(settings, "Move your map") }, picture("move", "Move your map")))),
    h("section", { className: "sound" }, h("h2", {}, "Sound"), ...dial("music", "Music"), ...dial("sounds", "Sounds")),
    h("section", {}, h("h2", {}, "Support Everywhere I Glow"), donate()),
    more("Privacy, borders and credits",
      h("p", {}, "Your map stays on this device, apart from your phone's own encrypted backup, anything you share, and an encrypted copy if you sync your devices. ", link("Privacy policy", "https://github.com/XDGFX/everywhere-i-glow/blob/main/PRIVACY.md")),
      h("p", {}, "The 197 countries are the UN's 193 members, its two observers, Taiwan and Kosovo. Disputed borders mostly follow the UN's view."),
      h("p", {}, "Towns and populations: ", link("GeoNames", "https://www.geonames.org"), ", CC BY 4.0"),
      h("p", {}, "Countries: ", link("mledoze/countries", "https://github.com/mledoze/countries"), ", ODbL"),
      h("p", {}, "Climate: ", link("Climatic Research Unit", "https://crudata.uea.ac.uk/cru/data/hrg/"), ", University of East Anglia, ODbL, and ERA5, Copernicus Climate Change Service, CC BY 4.0, through the World Bank"),
      h("p", {}, "Highest points: ", link("Wikidata", "https://www.wikidata.org"), ", CC0, and the CIA World Factbook"),
      h("p", {}, "Borders: Natural Earth, changed where disputed"),
      h("p", {}, "Small places: ", link("geoBoundaries", "https://www.geoboundaries.org"), ", CC BY 4.0, and OpenStreetMap contributors, ODbL"),
      h("p", {}, "Type: Figtree and Josefin Sans, OFL")));
  settle(stats);
}
