/* What the page is showing: both files, which one is in front, and the item
 * being edited. Modules change it here and redraw when told it changed. */
import { Doc } from "./doc.js";
import { dropUndo } from "./toast.js";

export const app = {
  docs: { services: new Doc("services"), bookmarks: new Doc("bookmarks") },
  kind: "services",
  selected: null,
  filter: "",
  here: null,      // the group at the top of the window
};

export const doc = () => app.docs[app.kind];
export const selected = () => (app.selected ? doc().find(app.selected) : null);
export const unsaved = () => Object.values(app.docs).filter((d) => d.changes().count);

const listeners = [];
export const onChange = (fn) => listeners.push(fn);

// why: "load", "edit", "history", "select", "filter", "saved" or "here".
export function changed(why, detail = {}) {
  listeners.forEach((fn) => fn(why, detail));
}

export function edit(key, fn) {
  dropUndo();
  doc().change(key, fn);
  changed("edit");
}

export function undo() { travel("undo"); }
export function redo() { travel("redo"); }
function travel(way) {
  dropUndo();
  if (!doc()[way]()) return;
  if (!selected()) app.selected = null;
  changed("history");
}

// focus: put the cursor in the name, for something just added.
export function select(id, { focus = false } = {}) {
  if (id !== app.selected) leave();
  app.selected = id;
  changed("select", { focus });
}

// Something added and then left without a word in it was never wanted.
function leave() {
  const was = selected();
  if (!was || was.item.name || Object.keys(was.item.config || {}).length) return;
  const d = doc();
  if (d.lastKey === `new:${was.item.id}`) {
    d.undo();
    d.future = [];
  } else {
    d.change(null, () => was.group.items.splice(was.index, 1));
  }
}

export function show(kind, { push = true } = {}) {
  if (kind === app.kind) return;
  leave();
  dropUndo();
  Object.assign(app, { kind, selected: null, filter: "", here: null });
  if (push) history.pushState({}, "", kind === "bookmarks" ? "/?view=bookmarks" : "/");
  document.getElementById("main").scrollTo(0, 0);
  changed("load");
}
