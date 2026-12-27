import { backup, canUndo, lights, places, readBackup, restore, trouble } from "../map";
import { exportBackup } from "../trips";
import { h, toast } from "./dom";
import { look, undo } from "./found";
import { home } from "./home";
import { stats } from "./stats";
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
  if (!next) return toast("That file isn't a Have Been map. Nothing changed.");
  if (lights.length && !confirm(`Replace the ${places(lights.length)} on your map with the ${next.length} in this copy?`)) return;
  const say = restore(next);
  home();
  void globe.sweep();
  if (!trouble) toast(say, { name: "Undo", go: undo });
}

export function settings() {
  const line = (name: string, onclick: () => void) => h("button", { className: "line", onclick }, name);
  const link = (name: string, href: string) => h("a", { href, target: "_blank", rel: "noreferrer" }, name);
  sheet("settings", h("header", {}, backButton(), h("h1", {}, "Settings")),
    h("section", {}, h("h2", {}, "Backup"), h("div", { className: "acts" },
      line("Save a copy", () => exportBackup(`have-been-${new Date().toLocaleDateString("en-CA")}.json`, backup())), line("Restore", () => file.click())),
      // Undoing is only offered until the next change.
      canUndo() && h("div", { className: "acts" }, line(`Undo the last ${canUndo()}`, undo))),
    h("section", {}, h("h2", {}, "Import"), h("div", { className: "acts" }, line("Add places from a file", () => adding.click())),
      h("p", { className: "soft hint" }, "Reads a Google Timeline export or a Have Been file, and asks before adding anything. To export Timeline on Android, open Settings, then Location, Location services, Timeline, and Export Timeline data. The file never leaves your device.")),
    h("section", { className: "credits soft" }, h("p", {}, "Have Been never sends your map anywhere. On Android, your phone's encrypted backup can include it."),
      h("p", {}, "Towns and areas: ", link("GeoNames", "https://www.geonames.org"), ", CC BY 4.0. Countries: ", link("mledoze/countries", "https://github.com/mledoze/countries"), ", ODbL. Borders: Natural Earth. Small places: ", link("geoBoundaries", "https://www.geoboundaries.org"), ", CC BY 4.0, and OpenStreetMap contributors, ODbL. Type: Figtree and Josefin Sans, OFL.")));
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(stats);
}
