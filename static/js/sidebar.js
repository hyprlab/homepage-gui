/* The sidebar: the two files, and the groups of the one in front. Groups are
 * put in order here, and items can be dropped on them. */
import { moveGroup } from "./actions.js";
import { matches, startGroup } from "./board.js";
import { $, $$, h, setChildren, setText } from "./dom.js";
import { groupMenu } from "./group-menu.js";
import { capital } from "./kinds.js";
import { openMenu } from "./menu.js";
import { app, changed, doc, onChange, selected, show } from "./store.js";

const sidebar = $("#sidebar");
const list = $("#sections");
const rows = new Map();
let aimed = null;   // the group last gone to, or last worked in

export function setSidebar(open) {
  sidebar.classList.toggle("is-open", open);
  $("#scrim").hidden = !open;
}

// The section may be on the screen already, among others: point it out.
function goTo(id) {
  setSidebar(false);
  const section = $(`#group-${id}`);
  section.scrollIntoView({ behavior: "smooth", block: "start" });
  $(".group-name", section).animate([{ background: "var(--pressed)", offset: 0.5 }], { duration: 1100, easing: "ease-out" });
  aimed = id;
  findHere();
}

function makeRow(id) {
  const row = h("button", {
    class: "navrow", type: "button", dataset: { gid: id },
    onclick: () => goTo(id),
    oncontextmenu: (e) => { e.preventDefault(); openMenu({ x: e.clientX, y: e.clientY }, groupMenu(id)); },
  }, h("span", { class: "navrow-name" }), h("span", { class: "fresh", title: "Not saved yet" }), h("span", { class: "navrow-count" }));
  rows.set(id, row);
  return row;
}

function drawRow(group, marks) {
  const row = rows.get(group.id) || makeRow(group.id);
  const found = app.filter ? group.items.filter(matches).length : group.items.length;
  setText($(".navrow-name", row), group.name || `New ${doc().cfg.group}`);
  setText($(".navrow-count", row), group.type === "raw" ? "" : String(found));
  $(".fresh", row).hidden = !(marks.groups.has(group.id) || group.items.some((item) => marks.items.has(item.id)));
  row.classList.toggle("is-empty-result", !!app.filter && !found);
  row.toggleAttribute("data-takes", group.type !== "raw");
  return row;
}

function drawFiles() {
  $$(".navlist .navrow").forEach((row) => {
    const d = app.docs[row.dataset.kind];
    const on = row.dataset.kind === app.kind;
    row.classList.toggle("is-active", on);
    if (on) row.setAttribute("aria-current", "page"); else row.removeAttribute("aria-current");
    setText($(".navrow-count", row), d.loaded ? String(d.total()) : "");
    $(".fresh", row).hidden = !d.changes().count;
  });
}

function draw() {
  const d = doc();
  const marks = d.changes();
  drawFiles();
  setText($("#sections-title"), capital(d.cfg.groups));
  const add = $("#add-section");
  add.title = `Add a ${d.cfg.group}`;
  add.setAttribute("aria-label", add.title);
  setChildren(list, d.groups.map((group) => drawRow(group, marks)));
  for (const id of rows.keys()) if (!d.group(id)) rows.delete(id);
}

// Mark the group being looked at as the page scrolls. Several stand side by
// side: that is the one last used while it is in view, or the row's first.
function findHere() {
  const line = 140;
  const shown = $$(".group:not([hidden])").map((el) => ({ el, box: el.getBoundingClientRect() }));
  const inView = ({ el, box }) => el.dataset.gid === aimed && box.bottom > line && box.top < window.innerHeight - line;
  const passed = shown.filter(({ box }) => box.top <= line).at(-1);
  const first = passed && shown.find(({ box }) => Math.abs(box.top - passed.box.top) < 2);
  const { el: here } = shown.find(inView) || first || shown[0] || {};
  const id = here ? here.dataset.gid : null;
  if (id === app.here) return;
  app.here = id;
  changed("here");
}

function markHere() {
  for (const [id, row] of rows) {
    const on = id === app.here;
    if (on && !row.classList.contains("is-active")) row.scrollIntoView({ block: "nearest" });
    row.classList.toggle("is-active", on);
  }
}

$$(".navlist .navrow").forEach((row) => row.addEventListener("click", (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // a new tab, as any link
  e.preventDefault();
  setSidebar(false);
  show(row.dataset.kind);
}));
$("#add-section").addEventListener("click", () => { setSidebar(false); startGroup(); });
$("#menu-open").addEventListener("click", () => setSidebar(true));
$("#sidebar-close").addEventListener("click", () => setSidebar(false));
$("#scrim").addEventListener("click", () => setSidebar(false));

window.Sortable.create(list, {
  animation: 140, forceFallback: true, fallbackTolerance: 5, delay: 220, delayOnTouchOnly: true,
  onEnd: ({ item, newIndex }) => { moveGroup(item.dataset.gid, newIndex); changed("order"); },
});

$("#main").addEventListener("scroll", () => requestAnimationFrame(findHere), { passive: true });
onChange((why) => {
  if (why !== "here") draw();
  const at = selected();
  if (at) aimed = at.group.id;
  findHere();
  markHere();
});
