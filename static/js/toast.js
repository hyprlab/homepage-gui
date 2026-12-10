/* One message at a time, with an optional action such as Undo. */
import { $, $$, h } from "./dom.js";

let current = null;
let timer = null;

export function dismissToast() {
  clearTimeout(timer);
  if (current) current.remove();
  current = null;
}

// toast("Deleted Plex", { action: "Undo", run: undo }) · toast(message, { error: true })
export function toast(message, { action, run, error = false } = {}) {
  dismissToast();
  const button = action && h("button", { type: "button", onclick: () => { dismissToast(); run(); } }, action);
  current = h("div", { class: `toast${error ? " is-error" : ""}`, role: error ? "alert" : "status" },
    h("span", {}, message), button);
  // An open window paints over everything outside it, messages included.
  ($$("dialog[open]").at(-1) || document.body).append(current);
  timer = setTimeout(dismissToast, action || error ? 8000 : 3500);
}

export function toastError(err) {
  if (!err.told) toast(err.message || String(err), { error: true });
}

// After another edit, Undo would undo that one instead.
export function dropUndo() {
  if (current && $("button", current) && !current.classList.contains("is-error")) dismissToast();
}
