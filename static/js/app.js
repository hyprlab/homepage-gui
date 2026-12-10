/* Homepage GUI: where the page starts. Each module looks after its own part
 * of it, and redraws when the store says something changed. */
import "./views.js";
import "./preferences.js";
import "./windows.js";
import "./board.js";
import "./sidebar.js";
import "./inspector.js";
import "./topbar.js";
import "./keyboard.js";
import "./dashboard.js";
import "./live.js";
import "./styler.js";
import { $, h, recall } from "./dom.js";
import { findFile } from "./homepage.js";
import { catchUp } from "./save.js";
import { openSettings } from "./settings.js";
import { app, changed, doc, show, unsaved } from "./store.js";

// The address says, or it's the dashboard if that was the last thing open.
function placeNow() {
  const asked = new URLSearchParams(location.search).get("view");
  if (["dashboard", "services", "bookmarks"].includes(asked)) return asked;
  return recall("hg-place") === "dashboard" ? "dashboard" : "services";
}

function cantRead(err) {
  $("#board").replaceChildren(h("div", { class: "blank" },
    h("h2", {}, `${doc().cfg.file} can't be read`),
    h("p", {}, `${err.message} Fix it in the file and try again, or go back to an earlier version.`),
    h("button", { class: "btn btn--main", onclick: start }, "Try again"), " ",
    h("button", { class: "btn", onclick: () => openSettings("backups") }, "See backups")));
}

async function start() {
  const place = placeNow();
  history.replaceState({ place }, "");
  app.dashboard = place === "dashboard";
  app.kind = place === "bookmarks" ? "bookmarks" : "services";
  const other = app.docs[app.kind === "services" ? "bookmarks" : "services"];
  try {
    await doc().load();
  } catch (err) {
    cantRead(err);
    return;
  }
  changed("load");
  other.load().then(() => changed("load")).catch(() => { /* said when it's opened */ });
  if (app.docs.services.missing && app.kind === "services") {
    openSettings("homepage");
    findFile();
  }
}

window.addEventListener("popstate", (e) => show((e.state && e.state.place) || placeNow(), { push: false }));
window.addEventListener("beforeunload", (e) => { if (unsaved().length) e.preventDefault(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) catchUp(); });
start();
