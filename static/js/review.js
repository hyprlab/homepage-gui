/* What a save will write, against the file as it is on disk right now. Also
 * the whole file, and what an older version had. */
import { api } from "./api.js";
import { $, $$, h, plural, setText } from "./dom.js";
import { diffLines, shorten } from "./diff.js";
import { save } from "./save.js";
import { app, changed, doc, undo, unsaved } from "./store.js";
import { toast, toastError } from "./toast.js";

const dialog = $("#review");
const body = $("#review-body");
const SIGN = { add: "+", del: "−", same: "" };

function drawDiff(before, now, whole) {
  const rows = diffLines(before, now);
  let number = 0;
  if (whole) return h("div", { class: "diff" }, rows.filter(([kind]) => kind !== "del").map(([, text]) => row("same", String(++number), text)));
  return h("div", { class: "diff" }, shorten(rows).map(([kind, text]) =>
    kind === "gap" ? row("gap", "", `${plural(text, "line")} the same`) : row(kind, SIGN[kind], text)));
}
const row = (kind, mark, text) => h("div", { class: kind }, h("span", {}, mark), h("span", {}, text));

async function drawFiles(mode) {
  const docs = mode === "changes" ? unsaved() : [doc()];
  const parts = await Promise.all(docs.map(async (d) => {
    const { yaml } = await api(`${d.cfg.base}/preview`, { body: d.payload() });
    return [h("p", { class: "review-file" }, d.path), drawDiff(d.text, yaml, mode === "whole")];
  }));
  body.replaceChildren(...parts.flat());
  if (!docs.length) body.replaceChildren(h("p", { class: "review-none" }, "Nothing has changed since the last save."));
  body.scrollTo(0, 0);
}

function setMode(mode) {
  $$("#review-mode button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  drawFiles(mode).catch(toastError);
}

export function openReview(mode) {
  const count = unsaved().reduce((n, d) => n + d.changes().count, 0);
  setText($("#review-title"), count ? plural(count, "unsaved change") : doc().cfg.file);
  $("#review-mode").hidden = !count;
  $("#review-foot").hidden = !count;
  setMode(mode);
  if (!dialog.open) dialog.showModal();
}

// A backup beside the file as it is now.
export function openComparison(title, path, before, now) {
  setText($("#review-title"), title);
  $("#review-mode").hidden = true;
  $("#review-foot").hidden = true;
  body.replaceChildren(h("p", { class: "review-file" }, path),
    before === now ? h("p", { class: "review-none" }, "It's the same as the file now.") : drawDiff(before, now, false));
  dialog.showModal();
}

function discard() {
  const docs = unsaved();
  docs.forEach((d) => d.change(null, () => { d.groups = structuredClone(d.saved); }));
  dialog.close();
  if (!doc().find(app.selected)) app.selected = null;
  changed("history");
  if (docs.includes(doc())) toast("Discarded your changes", { action: "Undo", run: undo });
}

$$("#review-mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
$("#review-discard").addEventListener("click", discard);
$("#review-save").addEventListener("click", async () => { if (await save()) dialog.close(); });
