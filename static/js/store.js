/* What the page is showing: both files, which one is in front, and the item
 * being edited. Modules change it here and redraw when told it changed. */
import { Doc } from "./doc.js";
import { keep } from "./dom.js";
import { glide } from "./glide.js";
import { dropUndo } from "./toast.js";

export const app = {
  docs: { services: new Doc("services"), bookmarks: new Doc("bookmarks") },
  kind: "services",
  dashboard: false,   // in front of both files; kind is the one last edited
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

// From the dashboard, where both kinds are.
export function editItem(kind, id) {
  if (kind !== app.kind) {
    leave();
    Object.assign(app, { kind, selected: null });
  }
  select(id);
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

// place: "dashboard", "services" or "bookmarks".
export function show(place, { push = true } = {}) {
  const dashboard = place === "dashboard";
  const kind = dashboard ? app.kind : place;
  if (kind === app.kind && dashboard === app.dashboard) return;
  const swaps = dashboard !== app.dashboard;
  leave();
  dropUndo();
  Object.assign(app, { kind, dashboard, selected: null, filter: "", here: null });
  if (push) history.pushState({ place }, "", `/?view=${place}`);
  keep("hg-place", place);
  const draw = () => {
    document.getElementById("main").scrollTo(0, 0);
    changed("load");
  };
  if (swaps) glide(draw); else draw();
}
