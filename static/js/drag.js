/* Dragging an item within the board, or onto a section in the sidebar, which
 * saves carrying it down a long page. And dragging whole sections. */
import { moveGroup, moveItem } from "./actions.js";
import { arranged } from "./drafts.js";
import { $, $$ } from "./dom.js";
import { glide } from "./glide.js";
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
  arranged(id);
  const moved = dropped
    ? moveItem(id, dropped.dataset.gid)
    : moveItem(id, to.dataset.gid, $$("[data-iid]", to).indexOf(item));
  if (!moved) changed("order");   // put the element back where the file has it
}

// ————— What every drag has in common —————

const FEEL = {
  animation: 140, forceFallback: true, fallbackOnBody: true, fallbackTolerance: 5, fallbackClass: "is-lifted",
  delay: 220, delayOnTouchOnly: true, touchStartThreshold: 6, scrollSensitivity: 90, scrollSpeed: 14,
};

// Firefox follows a drop with a click on what was dropped. Letting go of
// something is not choosing it. Sortable has a listener like this on the
// document, which lets some through: it must hear each click first, or it
// swallows the next one.
let dragging = false;
document.addEventListener("click", (e) => {
  if (!dragging) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

export function sortable(list, { onStart, onEnd, ...options }) {
  return window.Sortable.create(list, {
    ...FEEL, ...options,
    onStart: (e) => {
      dragging = true;
      if (onStart) onStart(e);
    },
    onEnd: (e) => {
      setTimeout(() => { dragging = false; }, 50);
      onEnd(e);
    },
  });
}

export function makeSortable(list) {
  sortable(list, {
    group: "items", draggable: "[data-iid]",
    // With some of them hidden, "between these two" has no one meaning.
    onMove: () => !app.filter,
    onStart: start, onEnd: end,
  });
}

// ————— Whole sections —————

// While one is held, the sections fold up until they are all in reach: to the
// first few services as tiles, to their names as a list. The held one stays
// under the pointer, with room made above it if the page is now too short.
let settled = false;

function fold(board, section) {
  const main = $("#main");
  const top = section.getBoundingClientRect().top;
  root.dataset.sorting = board.dataset.layout;
  const short = top - section.getBoundingClientRect().top - main.scrollTop;
  board.style.setProperty("--lead", `${Math.max(0, short)}px`);
}

export function sortSections(board) {
  sortable(board, {
    group: "sections", draggable: ".group", handle: ".group-head",
    // A name being typed in is text to select, not a handle.
    filter: (e) => !!e.target.closest("button") || e.target === document.activeElement, preventOnFilter: false,
    onMove: () => settled && !app.filter,
    onStart: ({ item }) => {
      root.classList.add("is-dragging");
      document.activeElement.blur();
      settled = false;
      glide(() => fold(board, item), item).then(() => { settled = true; });
    },
    onEnd: ({ item, newDraggableIndex }) => glide(() => {
      root.classList.remove("is-dragging");
      delete root.dataset.sorting;
      board.style.removeProperty("--lead");
      moveGroup(item.dataset.gid, newDraggableIndex);
      changed("order");
    }, item, { show: true }),
  });
}
