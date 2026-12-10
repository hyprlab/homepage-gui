/* A menu at a button, or where the pointer is. */
import { $$, h, svg } from "./dom.js";

let open = null;

export function closeMenu() {
  if (!open) return;
  const { el, anchor } = open;
  open = null;
  if (el.contains(document.activeElement) && anchor) anchor.focus();
  el.remove();
  if (anchor) anchor.setAttribute("aria-expanded", "false");
}

// entries: [{ label, icon, run, danger, disabled }], null for a rule between.
// at: the button it belongs to, or { x, y }.
export function openMenu(at, entries) {
  const again = open && open.anchor === at;
  closeMenu();
  if (again) return;
  const el = h("div", { class: "menu", role: "menu" }, entries.map((entry) => entry === null ? h("hr") :
    h("button", {
      type: "button", role: "menuitem", class: entry.danger && "is-danger", disabled: entry.disabled,
      onclick: () => { closeMenu(); entry.run(); },
    }, entry.icon && svg(entry.icon), entry.label)));
  document.body.append(el);
  const anchor = at instanceof Element ? at : null;
  const box = anchor ? anchor.getBoundingClientRect() : { right: at.x + el.offsetWidth, bottom: at.y, top: at.y };
  const left = Math.max(8, Math.min(box.right - el.offsetWidth, innerWidth - el.offsetWidth - 8));
  const below = box.bottom + 4 + el.offsetHeight < innerHeight;
  el.style.left = `${left}px`;
  el.style.top = `${below ? box.bottom + 4 : Math.max(8, box.top - el.offsetHeight - 4)}px`;
  if (anchor) anchor.setAttribute("aria-expanded", "true");
  open = { el, anchor };
  const first = el.querySelector("button:enabled");
  if (first) first.focus();
}

function onKey(e) {
  if (!open) return;
  if (e.key === "Escape" || e.key === "Tab") {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    return;
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  e.stopPropagation();
  const choices = $$("button:enabled", open.el);
  choices[(choices.indexOf(document.activeElement) + step + choices.length) % choices.length].focus();
}

document.addEventListener("keydown", onKey, true);
document.addEventListener("pointerdown", (e) => {
  if (open && !open.el.contains(e.target) && !(open.anchor && open.anchor.contains(e.target))) closeMenu();
});
window.addEventListener("scroll", closeMenu, { passive: true, capture: true });
