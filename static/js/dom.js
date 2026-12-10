/* Small page helpers. Elements are built with h(), never from strings, so
 * what a person typed is always text. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// h("button", { class: "btn", onclick: save }, svg("plus"), "Add")
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name.startsWith("on")) el.addEventListener(name.slice(2), value);
    else if (name === "dataset") Object.assign(el.dataset, value);
    else el.setAttribute(name, value === true ? "" : value);
  }
  el.append(...children.flat().filter((child) => child != null && child !== false));
  return el;
}

// An icon from the page's sprite (icons.py).
export function svg(name, cls = "") {
  const ns = "http://www.w3.org/2000/svg";
  const el = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", `#i-${name}`);
  el.setAttribute("class", `i ${cls}`);
  el.setAttribute("aria-hidden", "true");
  el.append(use);
  return el;
}

// Make parent's children exactly these, touching only what moved: an element
// taken out and put back loses its focus and its scroll.
export function setChildren(parent, wanted) {
  const keep = new Set(wanted);
  [...parent.children].forEach((child) => { if (!keep.has(child)) child.remove(); });
  wanted.forEach((child, i) => {
    if (parent.children[i] !== child) parent.insertBefore(child, parent.children[i] || null);
  });
}

export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

// Per-browser conveniences. A private window can refuse storage; do without.
export function recall(key, fallback = null) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function keep(key, value) {
  try { localStorage.setItem(key, value); } catch { /* nothing to do */ }
}

// Tabs down a rail: arrow keys move and choose as they go.
export function railKeys(rail, choose) {
  rail.addEventListener("keydown", (e) => {
    const tabs = $$('[role="tab"]', rail);
    const at = tabs.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const tab = tabs[(to + tabs.length) % tabs.length];
    choose(tab);
    tab.focus();
  });
}
export function markTab(rail, chosen) {
  $$('[role="tab"]', rail).forEach((tab) => {
    const on = tab === chosen;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
  });
}
