import { canSync, canUndo, lights, places, readBackup, restore, trouble } from "../map";
import * as sound from "../sound";
import { h, toast } from "./dom";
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
  if (showing() !== "settings") return toast("Nothing was imported, because you left Settings.");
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
  if (showing() !== "settings") return toast("Nothing was restored, because you left Settings.");
  if (!next) return toast("That file isn't an Everywhere I Glow map. Nothing changed.");
  if (lights.length && !confirm(`Replace the ${places(lights.length)} on your map with the ${next.length} in this copy?${pairing ? " Your other devices will change too." : ""}`)) return;
  const say = restore(next);
  home();
  void sweep();
  if (!trouble) toast(say, { name: "Undo", go: undo });
}

export function settings() {
  const line = (name: string, onclick: () => void) => h("button", { className: "line", onclick }, name);
  const link = (name: string, href: string) => h("a", { href, target: "_blank", rel: "noreferrer" }, name);
  const more = (name: string, ...lines: Node[]) => h("details", { className: "soft" }, h("summary", {}, name), ...lines);
  const sounds = h("input", { type: "checkbox", checked: sound.isOn(), onchange: async () => {
    await sound.turn(sounds.checked);
    if (sounds.checked) sound.light({ stay: 2 });
  } });
  sheet("settings", h("header", {}, backButton(), h("h1", {}, "Settings")),
    h("section", {}, h("h2", {}, "Backup"), h("div", { className: "acts" },
      line("Save a copy", saveCopy), line("Restore", () => file.click())),
      // Undoing is only offered until the next change.
      canUndo() && h("div", { className: "acts" }, line(`Undo the last ${canUndo()}`, undo))),
    canSync() && h("section", {}, h("h2", {}, "Sync"), h("div", { className: "acts" }, line("Sync your devices", () => sync(settings)))),
    lights.length > 0 && h("section", {}, h("h2", {}, "Share"), h("div", { className: "acts" }, line("Share your map", () => share(settings)))),
    inAppleTab() && h("section", {}, h("h2", {}, "Keep your map"), h("div", { className: "signs" }, h("button", { className: "sign", "aria-label": "Add to your Home Screen", onclick: () => keep(settings) }, picture("home", "Add to Home Screen")))),
    canGetApp() && h("section", {}, h("h2", {}, "On your phone"), h("div", { className: "signs" }, h("a", { className: "sign", href: PLAY, target: "_blank", rel: "noreferrer", "aria-label": "Get it on Google Play" }, picture("play", "Google Play")), lights.length > 0 && h("button", { className: "sign", "aria-label": `Move your map ${onAndroid() ? "to the app" : "to your phone"}`, onclick: () => getApp(settings, "Move your map") }, picture("move", "Move your map")))),
    h("section", {}, h("h2", {}, "Import"), h("div", { className: "acts" }, line("Add places from a file", () => adding.click())),
      more("How to export your Timeline", h("p", {}, "On your phone, open Settings, Location, Location services, Timeline, then Export Timeline data."))),
    h("section", {}, h("h2", {}, "Sound"), h("label", { className: "switch warm" }, h("span", {}, "Music and sounds"), sounds)),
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
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(stats);
}
