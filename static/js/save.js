/* Writing to disk. Arranging, deleting and undoing are written by themselves, a
 * moment after the last change; what the panel changed waits for its Save
 * (drafts.js). What can't be written yet is held, and the bar says so. */
import { api } from "./api.js";
import { tileOf } from "./board.js";
import { compare } from "./compare.js";
import { $ } from "./dom.js";
import { commitDraft, draftIds, forWrite, isDraft } from "./drafts.js";
import { problemWith, showProblem } from "./inspector.js";
import { app, changed, doc, editItem, onChange, selected, show } from "./store.js";
import { toast, toastError } from "./toast.js";
import { ask } from "./windows.js";

const PAUSE = 600;       // after the last change: a word is one save, not five
const RETRY = 5000;
const SMALL = 60000;     // what a browser promises to send for a page being left
const root = document.documentElement;

let timer = null;
let running = null;
let held = null;         // { text } of what is in the way, with { d, id } or { d, gid } of where

export const isHeld = () => !!held;

// Whether a file has something to write: what it would be differs from what it is.
const writable = (d) => d.loaded && compare(d.saved, forWrite(d)).count > 0;
const withWork = () => Object.values(app.docs).filter(writable);
export const hasWork = () => withWork().length > 0;

// ————— What can't be written —————

// The first thing Homepage would choke on, among what is about to be written
// anew. What was already in the file isn't ours to refuse.
function problemIn(d) {
  const groups = forWrite(d);
  const marks = compare(d.saved, groups);
  for (const group of groups) {
    if (marks.groups.has(group.id) && !group.name.trim()) return { d, text: `A ${d.cfg.group} needs a name.`, gid: group.id };
    const item = group.items.find((x) => marks.items.has(x.id) && problemWith(x, d.cfg));
    if (item) return { d, id: item.id, text: problemWith(item, d.cfg).text };
  }
  return null;
}

// “Not saved” in the bar was pressed: to what is in the way, or try again.
export function resolve() {
  if (!held) return;
  const { d, id, gid, text } = held;
  if (!d) {
    save();
    return;
  }
  if (!app.dashboard || !id) show(d.kind);
  if (id) {
    editItem(d.kind, id);
    showProblem();
    tileOf(id).scrollIntoView({ block: "center" });
  } else {
    $(`#group-${gid} .group-name`).focus();
  }
  toast(text, { error: true });
}

// ————— Writing —————

// Comments don't survive: the file is written anew from what is in it.
const comments = (text) => (text.match(/^\s*#/gm) || []).length;

async function write(d, { keepalive, force = false }) {
  const sent = forWrite(d);
  const had = comments(d.text);
  try {
    const result = await api(d.cfg.url, { body: { ...d.payload(sent), mtime: force ? null : d.mtime }, keepalive });
    d.stamp(result);
    // What is on the page beyond that, typed meanwhile or in the panel, is still to come.
    d.saved = sent;
    d.touch();
    if (had > comments(d.text)) toast(`Comments in ${d.cfg.file} can't be kept here. The version with them is in Settings > Backups.`);
  } catch (err) {
    if (!err.data || !err.data.changed_on_disk) throw err;
    await settle(d);
  }
}

// Theirs or ours. Whichever is left is still there: theirs in the backups, ours
// behind Undo.
async function settle(d) {
  const ours = await ask({
    title: `${d.cfg.file} was changed by something else`,
    text: "Another program or person wrote to the file after you opened it. If you keep yours, their version goes to Backups, where you can compare the two.",
    action: "Keep mine", other: "Use theirs",
  });
  if (ours) {
    await write(d, { force: true });
    return;
  }
  const mine = d.groups;
  await d.load();
  d.past.push(mine);
  if (d.kind === app.kind) app.selected = null;
  changed("load");
}

// Drawing the board again would pull away what is in the hand.
async function handsFree() {
  while (root.matches(".is-dragging, [data-sorting]")) await new Promise((done) => setTimeout(done, 150));
}

// A draft is held once its panel has been left.
function waitingDraft() {
  const id = draftIds().find((each) => each !== app.selected);
  const d = id && Object.values(app.docs).find((each) => each.find(id));
  return d ? { d, id, text: `${d.find(id).item.name || "This"} has changes that aren't saved. Press Save in the panel, or Discard.` } : null;
}

function hold(what) {
  held = what || waitingDraft();
  root.classList.toggle("is-held", !!held || draftIds().length > 0);
}

// Resolves to what went wrong, if anything did.
async function attempt(docs, keepalive) {
  try {
    // On the way out there is no second turn. Otherwise one by one: each may ask.
    if (keepalive) await Promise.all(docs.map((d) => write(d, { keepalive })));
    else for (const d of docs) await write(d, {});
    return null;
  } catch (err) {
    return err;
  }
}

function onFailure(err) {
  if (!held || held.text !== err.message) toastError(err);
  hold({ text: err.message });
  // Signed out: trying again is for when someone is back.
  if (err.status !== 401) timer = setTimeout(save, RETRY);
}

async function writeAll({ keepalive = false } = {}) {
  if (!keepalive) await handsFree();
  const ready = withWork().filter((d) => !problemIn(d));
  const failed = await attempt(ready, keepalive);
  await handsFree();
  if (failed) {
    onFailure(failed);
  } else {
    hold(withWork().map(problemIn).find(Boolean) || null);
    if (withWork().some((d) => !problemIn(d))) soon();
  }
  changed(ready.length && !failed ? "saved" : "held");
}

// Now, rather than in a moment. One at a time: the next has to know when the file
// was written by the last.
export function save(options) {
  clearTimeout(timer);
  running ||= writeAll(options).finally(() => { running = null; });
  return running;
}

// Before something that replaces the file. Resolves to whether nothing is left.
export async function saveAll() {
  if (running) await running;
  if (hasWork()) await save();
  return !hasWork() && !draftIds().length;
}

// Save in the panel, or Ctrl+S.
export function keepDraft() {
  const at = selected();
  if (at && isDraft(at.item.id)) {
    const problem = problemWith(at.item, doc().cfg);
    if (problem) {
      showProblem();
      toast(problem.text, { error: true });
      return;
    }
    commitDraft(at.item.id);
    changed("kept");
  }
  save();
}
$("#draft-save").addEventListener("click", keepDraft);

function soon() {
  clearTimeout(timer);
  timer = setTimeout(save, PAUSE);
}

onChange((why) => {
  if (["saved", "held", "here", "filter"].includes(why)) return;
  if (hasWork() || held || draftIds().length) soon();
  root.classList.toggle("is-held", !!held || draftIds().length > 0);
});

// ————— Leaving and coming back —————

const size = () => withWork().reduce((n, d) => n + JSON.stringify(d.payload(forWrite(d))).length, 0);

document.addEventListener("visibilitychange", () => { if (hasWork()) save({ keepalive: document.hidden && size() < SMALL }); });
window.addEventListener("online", () => { if (hasWork()) save(); });
window.addEventListener("beforeunload", (e) => {
  if (draftIds().length || held || running || size() > SMALL) e.preventDefault();
  else if (!hasWork()) return;
  else save({ keepalive: true });
});

// The dashboard is there to follow the file; it needs no telling.
const tellOf = (d) => app.dashboard || toast(`${d.cfg.file} changed on disk. This is the new version.`);

// Someone may edit the file by hand while this page is open in another
// window. Coming back, take the new version unless there is work to lose;
// then saving it will say so.
const idle = (d) => d.loaded && !d.changes().count && !running;
export async function catchUp() {
  for (const d of Object.values(app.docs).filter(idle)) {
    const found = await api(d.cfg.url).catch(() => null);
    if (!found || found.mtime === d.mtime || !idle(d)) continue;
    await d.load();
    if (d.kind === app.kind) app.selected = null;
    changed("load");
    tellOf(d);
  }
}
