/* Settings > Backups: earlier versions of each file. */
import { api } from "./api.js";
import { $, $$, h, plural, setText } from "./dom.js";
import { openComparison } from "./review.js";
import { saveAll } from "./save.js";
import { app, changed } from "./store.js";
import { toast, toastError } from "./toast.js";
import { ask } from "./windows.js";

let kind = null;

// "Today at 2:14 PM", "Yesterday at 9:03 AM", "Dec 3 at 11:20 AM"
export function when(seconds) {
  const date = new Date(seconds * 1000);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 864e5);
  const day = days === 0 ? "Today" : days === 1 ? "Yesterday" : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${day} at ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

function backupRow(d, backup) {
  return h("div", { class: "row" },
    h("div", {}, h("strong", {}, when(backup.mtime)), h("span", { class: "note" }, `${(backup.size / 1024).toFixed(1)} KB`)),
    h("button", { class: "btn btn--small btn--quiet", onclick: () => see(d, backup).catch(toastError) }, "Compare"),
    h("button", { class: "btn btn--small", onclick: () => restore(d, backup).catch(toastError) }, "Restore"));
}

async function see(d, backup) {
  const { yaml } = await api(`${d.cfg.base}/backups/${encodeURIComponent(backup.name)}`);
  openComparison(`Changed since ${when(backup.mtime)}`, d.path, yaml, d.text);
}

async function restore(d, backup) {
  const lost = await saveAll() || !d.changes().count ? "" : " What couldn't be saved will be lost.";
  const sure = await ask({
    title: `Go back to ${when(backup.mtime)}?`,
    text: `${d.cfg.file} is replaced with that version right away. The one there now is backed up first.${lost}`,
    action: "Restore",
  });
  if (!sure) return;
  await api(`${d.cfg.base}/backups/restore`, { body: { name: backup.name } });
  await d.load();
  app.selected = null;
  changed("load");
  $("#settings").close();
  toast(`Restored ${d.cfg.file} from ${when(backup.mtime)}`);
}

export async function drawBackups() {
  kind ||= app.kind;
  const d = app.docs[kind];
  $$("[data-backups]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.backups === kind)));
  const data = await api(`${d.cfg.base}/backups`).catch((err) => { toastError(err); return { backups: [] }; });
  setText($("#backups-text"), `Changes are saved as you make them. The version before each round of them is kept${data.keep_days ? ` for ${plural(data.keep_days, "day")}` : ""}.`);
  $("#backups-list").replaceChildren(...(data.backups.length ? data.backups.map((b) => backupRow(d, b))
    : [h("div", { class: "row" }, h("span", { class: "text" }, `No backups of ${d.cfg.file} yet. The next change makes one.`))]));
}

$$("[data-backups]").forEach((b) => b.addEventListener("click", () => { kind = b.dataset.backups; drawBackups(); }));
