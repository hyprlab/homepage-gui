/* Writing to disk. There is no Save: every change is written by itself, a moment
 * after the last one. What can't be written yet is held, and the bar says so. */
import { api } from "./api.js";
import { tileOf } from "./board.js";
import { $ } from "./dom.js";
import { problemWith, showProblem } from "./inspector.js";
import { app, changed, editItem, onChange, show, unsaved } from "./store.js";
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

// ————— What can't be written —————

// The first thing Homepage would choke on, among what is about to be written
// anew. What was already in the file isn't ours to refuse.
function problemIn(d) {
  const marks = d.changes();
  for (const group of d.groups) {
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
  const version = d.version;
  const sent = structuredClone(d.groups);
  const had = comments(d.text);
  try {
    const result = await api(d.cfg.url, { body: { ...d.payload(), mtime: force ? null : d.mtime }, keepalive });
    d.stamp(result);
    // Typing went on while it saved: that part is still unsaved.
    if (version !== d.version - 1) d.saved = sent;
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

function hold(what) {
  held = what;
  root.classList.toggle("is-held", !!what);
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
  const ready = unsaved().filter((d) => !problemIn(d));
  const failed = await attempt(ready, keepalive);
  await handsFree();
  if (failed) {
    onFailure(failed);
  } else {
    hold(unsaved().map(problemIn).find(Boolean) || null);
    if (unsaved().some((d) => !problemIn(d))) soon();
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
  if (unsaved().length) await save();
  return !unsaved().length;
}

function soon() {
  clearTimeout(timer);
  timer = setTimeout(save, PAUSE);
}

onChange((why) => {
  if (["saved", "held", "here", "filter"].includes(why)) return;
  if (unsaved().length || held) soon();
});

// ————— Leaving and coming back —————

const size = () => unsaved().reduce((n, d) => n + JSON.stringify(d.payload()).length, 0);

document.addEventListener("visibilitychange", () => { if (unsaved().length) save({ keepalive: document.hidden && size() < SMALL }); });
window.addEventListener("online", () => { if (unsaved().length) save(); });
window.addEventListener("beforeunload", (e) => {
  if (!unsaved().length) return;
  if (held || running || size() > SMALL) e.preventDefault();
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
