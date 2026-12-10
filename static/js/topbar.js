/* The bar over the board: find, undo, and whether everything is saved. */
import { addItem } from "./actions.js";
import { $, $$, recall, setText } from "./dom.js";
import { openYaml } from "./review.js";
import { hasWork, isHeld, resolve } from "./save.js";
import { app, changed, doc, onChange, redo, show, undo } from "./store.js";
import { setPreference } from "./preferences.js";
import { toastError } from "./toast.js";

const search = $("#search");
const state = $("#save-state");
const SHOWN = 2000;
let savedAt = 0;

export function setFilter(text) {
  app.filter = text.trim();
  if (search.value.trim() !== app.filter) search.value = text;
  changed("filter");
}

// "Saving", "Saved" for a moment, or that something is in the way.
function drawSaving(pending) {
  const justSaved = !pending && Date.now() - savedAt < SHOWN;
  document.documentElement.dataset.work = isHeld() ? "held" : pending ? "pending" : "saved";
  const quiet = !isHeld() && !pending && !justSaved;
  state.toggleAttribute("data-quiet", quiet);
  state.disabled = !isHeld();
  state.title = isHeld() ? "See what is in the way" : "";
  if (!quiet) setText($("#save-word"), isHeld() ? "Not saved" : pending ? "Saving" : "Saved");
}

function draw(why) {
  const d = doc();
  const pending = hasWork();
  if (why === "saved") {
    savedAt = Date.now();
    setTimeout(draw, SHOWN + 50);
  }
  drawSaving(pending);
  $("#shell").classList.toggle("is-editing", pending || isHeld() || !!app.selected);
  $("#undo").disabled = !d.past.length;
  $("#redo").disabled = !d.future.length;
  if (!app.dashboard) search.placeholder = `Find a ${d.cfg.item}`;
  if (search.value.trim() !== app.filter) search.value = app.filter;
  $("#search-clear").hidden = !app.filter;
  $(".search kbd").hidden = !!app.filter;
  if (!app.dashboard) document.title = `${isHeld() ? "• " : ""}${d.kind === "bookmarks" ? "Bookmarks" : "Services"}, Tiles`;
}

search.addEventListener("input", () => setFilter(search.value));
search.addEventListener("keydown", (e) => {
  if (app.dashboard) return;   // dashboard.js has its own use for Enter
  const first = $("#board .tile:not([hidden])");
  if ((e.key === "ArrowDown" || e.key === "Enter") && first) { e.preventDefault(); first.focus(); }
});
$("#search-clear").addEventListener("click", () => { setFilter(""); search.focus(); });
$("#undo").addEventListener("click", undo);
$("#redo").addEventListener("click", redo);
state.addEventListener("click", resolve);
$("#show-yaml").addEventListener("click", () => openYaml().catch(toastError));
$("#add-item").addEventListener("click", () => { if (app.filter) setFilter(""); addItem(); });
$$(".topbar [data-layout]").forEach((b) => b.addEventListener("click", () => {
  const { layout } = b.dataset;
  if (layout !== "dashboard") setPreference("layout", layout);
  show(layout === "dashboard" ? layout : app.kind);
}));
setPreference("layout", recall("hg-layout", "tiles"));

onChange((why) => { if (why !== "here") draw(why); });
