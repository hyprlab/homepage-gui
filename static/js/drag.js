/* Dragging an item within the board, or onto a section in the sidebar, which
 * saves carrying it down a long page. */
import { moveItem } from "./actions.js";
import { $$ } from "./dom.js";
import { app, changed } from "./store.js";

const root = document.documentElement;
let over = null;   // the sidebar row under the pointer

function track(e) {
  const under = document.elementFromPoint(e.clientX, e.clientY);
  const row = under && under.closest(".sections .navrow[data-takes]");
  if (row === over) return;
  if (over) over.classList.remove("is-drop");
  over = row;
  if (over) over.classList.add("is-drop");
  root.classList.toggle("is-dropping", !!over);
}

function start() {
  root.classList.add("is-dragging");
  document.addEventListener("pointermove", track);
}

function end({ item, to }) {
  root.classList.remove("is-dragging", "is-dropping");
  document.removeEventListener("pointermove", track);
  const dropped = over;
  if (over) over.classList.remove("is-drop");
  over = null;
  const id = item.dataset.iid;
  const moved = dropped
    ? moveItem(id, dropped.dataset.gid)
    : moveItem(id, to.dataset.gid, $$("[data-iid]", to).indexOf(item));
  if (!moved) changed("order");   // put the element back where the file has it
}

export function makeSortable(list) {
  return window.Sortable.create(list, {
    group: "items", draggable: "[data-iid]", animation: 140, forceFallback: true, fallbackOnBody: true,
    fallbackTolerance: 5, fallbackClass: "is-lifted", delay: 220, delayOnTouchOnly: true, touchStartThreshold: 6,
    scrollSensitivity: 90, scrollSpeed: 14,
    // With some of them hidden, "between these two" has no one meaning.
    onMove: () => !app.filter,
    onStart: start, onEnd: end,
  });
}
