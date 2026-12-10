/* The <dialog> windows: closing by button or backdrop, and the one that asks. */
import { $, $$ } from "./dom.js";

const outside = (el, e) => {
  const box = el.getBoundingClientRect();
  return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
};

$$("dialog").forEach((dialog) => {
  // Both the press and the release: a text selection that ends outside the
  // window must not close it.
  let pressed = false;
  dialog.addEventListener("pointerdown", (e) => { pressed = e.target === dialog && outside(dialog, e); });
  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]") || (pressed && e.target === dialog && outside(dialog, e))) dialog.close();
    pressed = false;
  });
});

// For what can't be undone. Resolves to whether the action was chosen.
export function ask({ title, text, action, other = "Cancel", danger = false }) {
  const dialog = $("#ask");
  $("#ask-title").textContent = title;
  $("#ask-text").textContent = text;
  $("#ask-no").textContent = other;
  const yes = $("#ask-yes");
  yes.textContent = action;
  yes.classList.toggle("btn--danger", danger);
  yes.classList.toggle("btn--main", !danger);
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true });
  });
}
