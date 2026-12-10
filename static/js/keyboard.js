/* Keys that work from anywhere, and moving about the board without a mouse. */
import { addItem, deleteItem, duplicateItem, nudgeItem } from "./actions.js";
import { tileOf } from "./board.js";
import { $, $$ } from "./dom.js";
import { save } from "./save.js";
import { app, redo, select, undo } from "./store.js";
import { setFilter } from "./topbar.js";

const typing = (el) => el.matches("input, textarea, select") || el.isContentEditable;
const focusTile = (id) => { const tile = tileOf(id); if (tile) tile.focus(); };

// The nearest tile in a direction, by where they are drawn: rows differ in
// length from one section to the next.
function neighbor(from, key) {
  const here = from.getBoundingClientRect();
  const all = $$("#board .tile").filter((tile) => tile.offsetParent);
  if (key === "ArrowLeft" || key === "ArrowRight") return all[all.indexOf(from) + (key === "ArrowLeft" ? -1 : 1)];
  const down = key === "ArrowDown";
  const boxes = all.map((tile) => ({ tile, box: tile.getBoundingClientRect() }))
    .filter(({ box }) => (down ? box.top > here.top + 4 : box.top < here.top - 4));
  const far = ({ box }) => Math.abs(box.top - here.top) * 10 + Math.abs(box.left - here.left);
  return boxes.length ? boxes.reduce((a, b) => (far(b) < far(a) ? b : a)).tile : null;
}

function tileKey(e, tile) {
  const id = tile.dataset.iid;
  if (e.key.startsWith("Arrow")) {
    if (e.altKey) {
      select(id);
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
  if (key === "s") { save(); return true; }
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

// Whether the key was this page's to use.
function onKey(e) {
  if (e.ctrlKey || e.metaKey) return commandKey(e);
  if (e.key === "Escape") return escape();
  const tile = document.activeElement.closest(".tile");
  if (tile && tileKey(e, tile)) return true;
  return !e.altKey && !typing(e.target) && plainKey(e);
}

document.addEventListener("keydown", (e) => {
  // A window has the keyboard to itself, but Ctrl+S never means "save page as".
  const saving = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s";
  if ($("dialog[open]") ? saving : onKey(e)) e.preventDefault();
});
