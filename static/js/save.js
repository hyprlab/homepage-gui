/* Writing to disk. One Save for both files: whichever has changes. */
import { api } from "./api.js";
import { tileOf } from "./board.js";
import { $ } from "./dom.js";
import { problemWith, showProblem, unreadable } from "./inspector.js";
import { app, changed, editItem, show, unsaved } from "./store.js";
import { toast, toastError } from "./toast.js";
import { ask } from "./windows.js";

let saving = false;

// The first thing Homepage would choke on, among what is about to be written
// anew. What was already in the file isn't this save's to refuse.
function firstProblem(docs) {
  for (const d of docs) {
    const marks = d.changes();
    for (const group of d.groups) {
      if (marks.groups.has(group.id) && !group.name.trim()) return { d, text: `A ${d.cfg.group} needs a name.`, gid: group.id };
      const item = group.items.find((x) => marks.items.has(x.id) && problemWith(x, d.cfg));
      if (item) return { d, id: item.id, text: problemWith(item, d.cfg).text };
    }
  }
  return null;
}

function refuse({ d, id, gid, text }) {
  $("#review").close();
  if (!app.dashboard || !id) show(d.kind);
  if (id) {
    editItem(d.kind, id);
    showProblem();
    tileOf(id).scrollIntoView({ block: "center" });
  } else {
    $(`#group-${gid} .group-name`).focus();
  }
  toast(text, { error: true });
  return false;
}

async function write(d, force = false) {
  const version = d.version;
  const sent = structuredClone(d.groups);
  try {
    const result = await api(d.cfg.url, { body: { ...d.payload(), mtime: force ? null : d.mtime } });
    d.stamp(result);
    // Typing went on while it saved: that part is still unsaved.
    if (version !== d.version - 1) d.saved = sent;
    d.touch();
    return true;
  } catch (err) {
    if (!err.data || !err.data.changed_on_disk) throw err;
    const sure = await ask({
      title: `${d.cfg.file} was changed by something else`,
      text: "Another program or person wrote to the file after you opened it. Saving replaces their version. It's kept in Backups, where you can compare the two.",
      action: "Replace it",
    });
    return sure && write(d, true);
  }
}

// Resolves to whether everything was written.
export async function save() {
  const docs = unsaved();
  if (saving || !docs.length) return false;
  const bad = unreadable();
  if (bad) {
    $("#review").close();
    $("#more").open = true;
    bad.focus();
    toast("Fix the YAML in the panel first, or clear it.", { error: true });
    return false;
  }
  const problem = firstProblem(docs);
  if (problem) return refuse(problem);
  saving = true;
  changed("saving");
  let done = false;
  try {
    done = (await Promise.all(docs.map((d) => write(d)))).every(Boolean);
  } catch (err) {
    toastError(err);
  }
  saving = false;
  changed(done ? "saved" : "edit");
  return done;
}

export const isSaving = () => saving;

// The dashboard is there to follow the file; it needs no telling.
const tellOf = (d) => app.dashboard || toast(`${d.cfg.file} changed on disk. This is the new version.`);

// Someone may edit the file by hand while this page is open in another
// window. Coming back, take the new version unless there is work to lose;
// then Save will say so.
export async function catchUp() {
  for (const d of Object.values(app.docs)) {
    if (!d.loaded || d.changes().count || saving) continue;
    const found = await api(d.cfg.url).catch(() => null);
    if (!found || found.mtime === d.mtime || d.changes().count) continue;
    await d.load();
    if (d.kind === app.kind) app.selected = null;
    changed("load");
    tellOf(d);
  }
}
