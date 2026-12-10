/* Keys that work from anywhere, and moving about the board without a mouse. */
import { addItem, deleteItem, duplicateItem, nudgeItem } from "./actions.js";
import { tileOf } from "./board.js";
import { arranged } from "./drafts.js";
import { $, $$ } from "./dom.js";
import { keepDraft } from "./save.js";
import { app, redo, select, undo, unsaved } from "./store.js";
import { closeStyler } from "./styler.js";
import { setFilter } from "./topbar.js";
import { toggleFullScreen } from "./views.js";

const typing = (el) => el.matches("input, textarea, select") || el.isContentEditable;
const focusTile = (id) => { const tile = tileOf(id); if (tile) tile.focus(); };

// The nearest tile in a direction, by where they are drawn: straight ahead
// first, so down stays in its column and across goes to the next one.
const AHEAD = { ArrowUp: ["top", "left", -1], ArrowDown: ["top", "left", 1], ArrowLeft: ["left", "top", -1], ArrowRight: ["left", "top", 1] };
function neighbor(from, key) {
  const [along, aside, way] = AHEAD[key];
  const here = from.getBoundingClientRect();
  const down = along === "top";
  const far = ({ box }) => Math.abs(box[along] - here[along]) * (down ? 1 : 10) + Math.abs(box[aside] - here[aside]) * (down ? 10 : 1);
  const boxes = $$("#board .tile, #dashboard .dash-tile").filter((tile) => tile.offsetParent)
    .map((tile) => ({ tile, box: tile.getBoundingClientRect() }))
    .filter(({ box }) => (box[along] - here[along]) * way > 4);
  return boxes.length ? boxes.reduce((a, b) => (far(b) < far(a) ? b : a)).tile : null;
}

function tileKey(e, tile) {
  const id = tile.dataset.iid;
  if (e.key.startsWith("Arrow")) {
    if (e.altKey) {
      select(id);
      arranged(id);
      nudgeItem(e.key);
      focusTile(id);
      tileOf(id).scrollIntoView({ block: "nearest" });
      return true;
    }
    const next = neighbor(tile, e.key);
    if (next) {
      next.focus();
      if (app.selected) select(next.dataset.iid);
    }
    return true;
  }
  if (e.key === "Enter" || e.key === " ") { select(id); $("#f-name").focus(); return true; }
  if (e.key === "Delete" || e.key === "Backspace") { focusTile(deleteItem(id)); return true; }
  return false;
}

function commandKey(e) {
  const key = e.key.toLowerCase();
  if (key === "s") { keepDraft(); return true; }
  // Over a field the browser's own undo would only know that field.
  if (key === "z") { (e.shiftKey ? redo : undo)(); return true; }
  if (key === "y") { redo(); return true; }
  if (key === "d" && app.selected) { duplicateItem(); return true; }
  if (key === "k") { $("#search").focus(); return true; }
  return false;
}

function escape() {
  const id = app.selected;
  const searching = document.activeElement === $("#search") && app.filter;
  if (id && !searching) { select(null); focusTile(id); } else if (app.filter) setFilter("");
  else document.activeElement.blur();
  return true;
}

function plainKey(e) {
  if (e.key === "/") { $("#search").focus(); $("#search").select(); return true; }
  if (e.key.toLowerCase() === "n") { addItem(); return true; }
  return false;
}

// The dashboard is for looking: find, move about, full screen. What changes
// something is for while something is being changed.
function pencilKey() {
  const tile = document.activeElement.closest(".dash-tile[data-iid]");
  if (!tile) return false;
  $(".dash-edit", tile.parentElement).click();
  $("#f-name").focus();
  return true;
}
const DASHBOARD = { "/": plainKey, e: pencilKey, f: () => { toggleFullScreen(); return true; } };
function moveKey(e) {
  const tile = document.activeElement.closest(".dash-tile");
  const next = tile && e.key.startsWith("Arrow") && neighbor(tile, e.key);
  if (next) next.focus();
  return !!next;
}
const hasCommand = (key) => "sk".includes(key) || !!app.selected || unsaved().length > 0;
function dashboardKey(e) {
  if (e.ctrlKey || e.metaKey) return hasCommand(e.key.toLowerCase()) && commandKey(e);
  if (e.key === "Escape") return closeStyler() || escape();
  if (moveKey(e)) return true;
  const run = !typing(e.target) && !e.altKey && DASHBOARD[e.key.toLowerCase()];
  return !!run && run(e);
}

// Whether the key was this page's to use.
function onKey(e) {
  if (app.dashboard) return dashboardKey(e);
  if (e.ctrlKey || e.metaKey) return commandKey(e);
  if (e.key === "Escape") return escape();
  const tile = document.activeElement.closest(".tile");
  if (tile && tileKey(e, tile)) return true;
  return !e.altKey && !typing(e.target) && plainKey(e);
}

document.addEventListener("keydown", (e) => {
  // A window has the keyboard to itself, but Ctrl+S, an old habit, never means "save page as".
  const saving = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s";
  if ($("dialog[open]") ? saving : onKey(e)) e.preventDefault();
});
