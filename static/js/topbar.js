/* The bar over the board: find, undo, what's unsaved, and Save. */
import { addItem } from "./actions.js";
import { $, $$, recall, setText, svg } from "./dom.js";
import { openReview } from "./review.js";
import { isSaving, save } from "./save.js";
import { app, changed, doc, onChange, redo, undo, unsaved } from "./store.js";
import { setPreference } from "./preferences.js";

const search = $("#search");
const saveButton = $("#save");
let savedAt = 0;

export function setFilter(text) {
  app.filter = text.trim();
  if (search.value.trim() !== app.filter) search.value = text;
  changed("filter");
}

function drawSave(count) {
  const justSaved = !count && Date.now() - savedAt < 2000;
  saveButton.disabled = !count || isSaving();
  if (justSaved) saveButton.replaceChildren(svg("check"), "Saved");
  else setText(saveButton, isSaving() ? "Saving" : "Save");
}

function draw(why) {
  const d = doc();
  const count = unsaved().reduce((n, each) => n + each.changes().count, 0);
  if (why === "saved") {
    savedAt = Date.now();
    setTimeout(draw, 2050);
  }
  drawSave(count);
  $("#unsaved").hidden = !count;
  setText($("#unsaved-count"), String(count));
  $("#undo").disabled = !d.past.length;
  $("#redo").disabled = !d.future.length;
  search.placeholder = `Find a ${d.cfg.item}`;
  if (search.value.trim() !== app.filter) search.value = app.filter;
  $("#search-clear").hidden = !app.filter;
  $(".search kbd").hidden = !!app.filter;
  document.title = `${count ? "• " : ""}${d.kind === "bookmarks" ? "Bookmarks" : "Services"}, Homepage GUI`;
}

search.addEventListener("input", () => setFilter(search.value));
search.addEventListener("keydown", (e) => {
  const first = $("#board .tile:not([hidden])");
  if ((e.key === "ArrowDown" || e.key === "Enter") && first) { e.preventDefault(); first.focus(); }
});
$("#search-clear").addEventListener("click", () => { setFilter(""); search.focus(); });
$("#undo").addEventListener("click", undo);
$("#redo").addEventListener("click", redo);
$("#unsaved").addEventListener("click", () => openReview("changes"));
$("#show-yaml").addEventListener("click", () => openReview("whole"));
$("#add-item").addEventListener("click", () => { if (app.filter) setFilter(""); addItem(); });
saveButton.addEventListener("click", save);
$$(".topbar [data-layout]").forEach((b) => b.addEventListener("click", () => setPreference("layout", b.dataset.layout)));
setPreference("layout", recall("hg-layout", "tiles"));

onChange((why) => { if (why !== "here") draw(why); });
