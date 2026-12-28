import { leaveAddress, linkTo } from "../link";
import { lights } from "../map";
import { hasTrips } from "../trips";
import { h, toast } from "./dom";
import { above, app, backButton, globe, onBack, sheet } from "./stage";

/** Says along the top, on every screen, that this is a shared map, with the one way out of it. */
export function mark() {
  app.classList.add("guest");
  app.append(h("div", { className: "whose" }, h("span", {}, "Someone else's map"), h("button", { onclick: () => {
    leaveAddress();
    location.reload();
  } }, hasTrips() ? "Go to my map" : "Start my own")));
}

/** Says what sharing means, then hands over a link to the map as it is now. */
export function share(from: () => void) {
  const link = linkTo(lights), sheets = !!window.Android || !!navigator.share;
  const field = h("input", { className: "field after", readOnly: true, hidden: true, value: link, "aria-label": "Link to your map", onfocus: () => field.select() });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Link copied.");
    } catch {
      field.hidden = false;
      toast("The link couldn't be copied for you. Copy it from the box.");
    }
  };
  const send = async () => {
    if (window.Android) return window.Android.share(link);
    if (!navigator.share) return copy();
    try { await navigator.share({ url: link }); } catch (e) {
      // Closing the share sheet isn't a problem.
      if ((e as Error).name !== "AbortError") await copy();
    }
  };
  sheet("share", h("header", {}, backButton(), h("h1", {}, "Share your map")),
    h("p", {}, "Send a link that shows your map as it is now. What you wrote under \"When\" is left out."),
    h("p", { className: "after" }, "Anyone with the link can see the map. You can't take it back or update it."),
    field, h("div", { className: "acts" }, h("button", { className: "go", onclick: send }, sheets ? "Share link" : "Copy link")));
  globe.roam();
  void globe.slide(above());
  globe.onRest = () => {};
  onBack(from);
}
