/* The groups and their items, down the page. Elements are kept and updated,
 * not rebuilt, so typing in a heading or beside the board never loses focus. */
import { addGroup, addItem, deleteItem, duplicateItem } from "./actions.js";
import { makeSortable, sortSections } from "./drag.js";
import { $, h, setChildren, setText, svg } from "./dom.js";
import { groupMenu } from "./group-menu.js";
import { paint } from "./icon-render.js";
import { capital, hostOf, isNested, isPlain } from "./kinds.js";
import { openMenu } from "./menu.js";
import { app, doc, edit, onChange, select } from "./store.js";

const board = $("#board");
const sections = new Map();   // group id -> element
const tiles = new Map();      // item id -> element

// ————— One item —————

const summary = (item) => {
  if (isNested(item)) return `Group of ${item.config.length}`;
  const config = isPlain(item) ? item.config : {};
  return String(config.description || hostOf(config.href) || config.href || config.ping || "");
};

function makeTile(id) {
  const tile = h("div", {
    class: "tile", role: "button", tabindex: -1, dataset: { iid: id },
    onclick: () => select(id),
    oncontextmenu: (e) => { e.preventDefault(); itemMenu(id, e); },
  },
  h("span", { class: "plate" }),
  h("div", {}, h("div", { class: "tile-name" }), h("div", { class: "tile-sub" })),
  h("div", { class: "tile-cell tile-desc" }), h("div", { class: "tile-cell tile-host" }), h("div", { class: "tile-cell tile-ping" }),
  h("span", { class: "fresh", title: "Not saved yet", hidden: true }));
  tiles.set(id, tile);
  return tile;
}

function drawArt(tile, item, config) {
  const letter = String(config.abbr || item.name || "").slice(0, config.abbr ? 2 : 1);
  const art = config.icon ? String(config.icon) : `letter ${letter}`;
  if (tile.dataset.drawn === art) return;
  tile.dataset.drawn = art;
  paint($(".plate", tile), config.icon, letter);
}

function drawWords(tile, item, config) {
  const name = $(".tile-name", tile);
  setText(name, item.name || `New ${doc().cfg.item}`);
  name.classList.toggle("is-blank", !item.name);
  setText($(".tile-sub", tile), summary(item));
  setText($(".tile-desc", tile), String(config.description || ""));
  setText($(".tile-host", tile), hostOf(config.href) || String(config.href || ""));
  setText($(".tile-ping", tile), config.ping ? `Pings ${config.ping}` : "");
}

function setSelected(tile, on) {
  tile.classList.toggle("is-selected", on);
  tile.setAttribute("aria-pressed", String(on));
}

function drawTile(item, fresh) {
  const tile = tiles.get(item.id) || makeTile(item.id);
  const config = isPlain(item) ? item.config : {};
  drawWords(tile, item, config);
  drawArt(tile, item, config);
  $(".fresh", tile).hidden = !fresh;
  setSelected(tile, item.id === app.selected);
  tile.hidden = !matches(item);
  return tile;
}

function itemMenu(id, at) {
  select(id);
  const { item } = doc().find(id);
  const href = isPlain(item) && item.config.href;
  openMenu({ x: at.clientX, y: at.clientY }, [
    { label: "Open in a new tab", icon: "open", disabled: !hostOf(href), run: () => window.open(href, "_blank", "noopener") },
    { label: "Duplicate", icon: "copy", run: () => duplicateItem(id) },
    null,
    { label: "Delete", icon: "delete", danger: true, run: () => deleteItem(id) },
  ]);
}

// ————— One group —————

function makeSection(group) {
  const { cfg } = doc();
  const id = group.id;
  const raw = group.type === "raw";
  const more = h("button", {
    class: "iconbtn iconbtn--small", "aria-label": `More for this ${cfg.group}`, "aria-haspopup": "menu",
    onclick: () => openMenu(more, groupMenu(id)),
  }, svg("more"));
  const head = h("div", { class: "group-head" },
    h("span", { class: "group-grip", title: `Drag to move this ${cfg.group}` }, svg("grip")),
    h("input", {
      class: "group-name", "aria-label": `${capital(cfg.group)} name`, placeholder: `New ${cfg.group}`, spellcheck: "false",
      // Pressing on it may be the start of dragging the section, so it is only
      // for typing once it has been clicked.
      onmousedown: (e) => { if (e.target !== document.activeElement) e.preventDefault(); },
      onclick: (e) => { if (e.target !== document.activeElement) e.target.select(); },
      oninput: (e) => edit(`group:${id}`, () => { doc().group(id).name = e.target.value; }),
      onkeydown: (e) => { if (e.key === "Enter" || e.key === "Escape") { e.stopPropagation(); e.target.blur(); } },
    }),
    h("span", { class: "group-count" }), h("span", { class: "fresh", title: "Not saved yet", hidden: true }),
    !raw && h("button", {
      class: "iconbtn iconbtn--small", "aria-label": `Add a ${cfg.item} here`, title: `Add a ${cfg.item}`, onclick: () => addItem(id),
    }, svg("plus")), more);
  const list = h("div", { class: "tiles", dataset: { gid: id } },
    h("button", { class: "tiles-empty", onclick: () => addItem(id) }, `Drop a ${cfg.item} here, or add one`));
  const section = h("section", { class: "group", id: `group-${id}`, dataset: { gid: id } }, head,
    raw ? h("p", { class: "group-note" }, `This ${cfg.group} holds settings rather than a list of ${cfg.items}. They stay in the file as they are.`) : list);
  if (!raw) makeSortable(list);
  sections.set(id, section);
  return section;
}

function drawSection(group, marks) {
  const section = sections.get(group.id) || makeSection(group);
  const name = $(".group-name", section);
  if (name.value !== group.name) name.value = group.name;
  $(".fresh", section).hidden = !marks.groups.has(group.id);
  if (group.type === "raw") {
    section.hidden = !!app.filter;
    return section;
  }
  const list = $(".tiles", section);
  const wanted = group.items.map((item) => drawTile(item, marks.items.has(item.id)));
  setChildren(list, [...wanted, $(".tiles-empty", list)]);
  const found = wanted.filter((tile) => !tile.hidden).length;
  setText($(".group-count", section), app.filter ? `${found} of ${wanted.length}` : String(wanted.length));
  section.hidden = !!app.filter && !found;
  return section;
}

// ————— The whole board —————

export function matches(item) {
  if (!app.filter) return true;
  const config = isPlain(item) ? item.config : {};
  const text = [item.name, config.href, config.description, config.ping, config.abbr].join(" ").toLowerCase();
  return app.filter.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

const blank = (title, text, label, run) => h("div", { class: "blank" },
  h("h2", {}, title), h("p", {}, text), h("button", { class: "btn btn--main", onclick: run }, svg("plus"), label));

function emptyBoard(d) {
  const { cfg } = d;
  if (app.filter) {
    const name = app.filter;
    return blank(`Nothing matches “${name}”`, `Names, addresses and descriptions were searched.`,
      `Add a ${cfg.item} called ${name}`, () => { app.filter = ""; addItem(undefined, name); });
  }
  return blank(d.missing ? `No ${cfg.items} yet` : `This file has no ${cfg.items}`,
    `${capital(cfg.items)} live in ${cfg.groups}, such as ${cfg.items === "services" ? "Media or Network" : "Reading or Work"}. Start with one of those.`,
    `Add a ${cfg.group}`, startGroup);
}

export function startGroup() {
  const id = addGroup();
  const name = $(".group-name", sections.get(id));
  sections.get(id).scrollIntoView({ block: "center", behavior: "smooth" });
  name.focus({ preventScroll: true });
}

// Choosing another one changes nothing else here.
let drawn = "";
const stateOf = (d) => [d.kind, d.version, app.filter].join();
function drawSelected() {
  board.querySelectorAll(".tile.is-selected").forEach((tile) => setSelected(tile, false));
  const tile = tiles.get(app.selected);
  if (tile) setSelected(tile, true);
}

// One stop for the Tab key; arrows move from there.
function setTabStop() {
  board.querySelectorAll('.tile[tabindex="0"]').forEach((tile) => { tile.tabIndex = -1; });
  const first = tiles.get(app.selected) || $(".tile:not([hidden])", board);
  if (first) first.tabIndex = 0;
}

function draw() {
  const d = doc();
  if (!d.loaded) return;
  drawn = stateOf(d);
  const marks = d.changes();
  const wanted = d.groups.map((group) => drawSection(group, marks));
  const shown = wanted.some((section) => !section.hidden);
  setChildren(board, shown ? wanted : [...wanted, emptyBoard(d)]);
  forget(d);
}

function forget(d) {
  const items = new Set(d.groups.flatMap((g) => g.items.map((item) => item.id)));
  for (const id of tiles.keys()) if (!items.has(id)) tiles.delete(id);
  for (const id of sections.keys()) if (!d.group(id)) sections.delete(id);
}

// Where it is being looked at: here or on the dashboard.
export const tileOf = (id) => (app.dashboard ? $(`#dashboard [data-iid="${id}"]`) : tiles.get(id));

onChange((why, { focus }) => {
  if (why === "here") return;
  if (why === "select" && drawn === stateOf(doc())) drawSelected();
  else draw();
  setTabStop();
  // Something just added may be below the fold.
  if (focus) tileOf(app.selected).scrollIntoView({ block: "nearest" });
});
sortSections(board);
