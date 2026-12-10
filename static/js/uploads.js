/* A person's own icon files: listing, adding and deleting them. */
import { api } from "./api.js";
import { $, plural } from "./dom.js";
import { lookForWaiting, restartHomepage } from "./restart.js";
import { toast, toastError } from "./toast.js";
import { ask } from "./windows.js";

export const listUploads = () => api("/api/icons").then((data) => data.icons || []);

async function upload(files) {
  const wanted = [...files].filter((file) => /\.(png|svg)$/i.test(file.name));
  if (!wanted.length) throw new Error("Icons can be PNG or SVG files.");
  for (const file of wanted) {
    const body = new FormData();
    body.append("file", file);
    await api("/api/icons", { body }).catch((err) => { throw new Error(`${file.name}: ${err.message}`); });
  }
  toast(`Uploaded ${plural(wanted.length, "icon")}. Homepage needs a restart to show ${wanted.length === 1 ? "it" : "them"}.`,
    { action: "Restart now", run: restartHomepage });
}

export async function deleteUpload(name) {
  const sure = await ask({
    title: `Delete ${name}?`, text: "Anything on your dashboard that uses it will lose its icon.", action: "Delete", danger: true,
  });
  if (!sure) return false;
  return api(`/api/icons/${encodeURIComponent(name)}`, { method: "DELETE" })
    .then(() => { lookForWaiting(); return true; }, (err) => { toastError(err); return false; });
}

// Files from the button, or dropped anywhere on the chooser.
export function watchUploads(done) {
  const main = $("#chooser-main");
  const zone = $("#dropzone");
  const input = $("#upload-input");
  const send = (files) => upload(files).then(done).catch(toastError).finally(lookForWaiting);
  const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");

  $("#upload-button").addEventListener("click", () => input.click());
  input.addEventListener("change", () => { send(input.files); input.value = ""; });
  main.addEventListener("dragover", (e) => { if (hasFiles(e)) { e.preventDefault(); zone.hidden = false; } });
  main.addEventListener("dragleave", (e) => { if (!main.contains(e.relatedTarget)) zone.hidden = true; });
  main.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    zone.hidden = true;
    send(e.dataTransfer.files);
  });
}
