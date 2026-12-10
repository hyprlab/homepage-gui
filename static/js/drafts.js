/* What is changed in the panel waits for its Save. Until then it shows on the
 * page as it is typed and stays out of the file; arranging, deleting and
 * duplicating save themselves, the draft's own place included unless the panel
 * moved it. */
import { app, changed, doc, edit } from "./store.js";

const drafts = new Set();   // ids of what the panel has changed
const moved = new Set();    // and of those whose section it changed

const json = (x) => JSON.stringify(x);

function savedPlace(d, id) {
  for (const group of d.saved) {
    const index = group.items.findIndex((item) => item.id === id);
    if (index >= 0) return { gid: group.id, index, item: group.items[index] };
  }
  return null;
}

const docOf = (id) => Object.values(app.docs).find((d) => d.find(id));

// Whether it is a draft now: changed in the panel, and different from what is
// saved or never saved. One put back stays known until Save, so undoing Discard
// brings back a draft and not a save.
export function isDraft(id) {
  const d = id && drafts.has(id) && docOf(id);
  const at = d && d.find(id);
  const was = d && savedPlace(d, id);
  return !!at && (!was || json(at.item) !== json(was.item) || (moved.has(id) && at.group.id !== was.gid));
}

export const draftIds = () => [...drafts].filter(isDraft);

function forget(id) {
  drafts.delete(id);
  moved.delete(id);
}

export const markDraft = (id) => drafts.add(id);

// A change made in the panel, to the one open in it.
export function editDraft(key, fn) {
  drafts.add(app.selected);
  edit(key, fn);
}
export function moveDraft(fn) {
  drafts.add(app.selected);
  moved.add(app.selected);
  fn();
}

// Dragged or nudged: where it is now is to be saved.
export const arranged = (id) => moved.delete(id);

// Put the saved one back in place of the draft, in `groups`.
function putBack(groups, d, id) {
  const was = savedPlace(d, id);
  const from = groups.find((g) => g.items.some((item) => item.id === id));
  if (!from) return;
  const at = from.items.findIndex((item) => item.id === id);
  if (!was) {
    from.items.splice(at, 1);
    return;
  }
  const home = moved.has(id) ? groups.find((g) => g.id === was.gid) : from;
  if (!home) return;
  from.items.splice(at, 1);
  home.items.splice(moved.has(id) ? Math.min(was.index, home.items.length) : at, 0, structuredClone(was.item));
}

// The file as it is to be written: everything, but the drafts as they were saved.
export function forWrite(d) {
  const groups = structuredClone(d.groups);
  draftIds().filter((id) => d.find(id)).forEach((id) => putBack(groups, d, id));
  return groups;
}

// Save in the panel: from now on it is written like the rest.
export const commitDraft = (id) => forget(id);

// Discard in the panel. It can be undone.
export function discardDraft(id) {
  const d = doc();
  if (!isDraft(id)) return;
  edit(null, (groups) => putBack(groups, d, id));
  changed("history");   // the fields show it again
}
