/* The groups and their items, down the page. Elements are kept and updated,
 * not rebuilt, so typing in a heading or beside the board never loses focus. */
import { addGroup, addItem, deleteItem, duplicateItem } from "./actions.js";
import { makeSortable } from "./drag.js";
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

function drawTile(item, fresh) {
  const tile = tiles.get(item.id) || makeTile(item.id);
  const config = isPlain(item) ? item.config : {};
  drawWords(tile, item, config);
  drawArt(tile, item, config);
  $(".fresh", tile).hidden = !fresh;
  tile.classList.toggle("is-selected", item.id === app.selected);
  tile.setAttribute("aria-pressed", String(item.id === app.selected));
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
    h("input", {
      class: "group-name", "aria-label": `${capital(cfg.group)} name`, placeholder: `New ${cfg.group}`, spellcheck: "false",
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

function draw() {
  const d = doc();
  if (!d.loaded) return;
  const marks = d.changes();
  const drawn = d.groups.map((group) => drawSection(group, marks));
  const shown = drawn.some((section) => !section.hidden);
  setChildren(board, shown ? drawn : [...drawn, emptyBoard(d)]);
  // One stop for the Tab key; arrows move from there.
  const first = tiles.get(app.selected) || $(".tile:not([hidden])", board);
  board.querySelectorAll('.tile[tabindex="0"]').forEach((tile) => { tile.tabIndex = -1; });
  if (first) first.tabIndex = 0;
  forget(d);
}

function forget(d) {
  const items = new Set(d.groups.flatMap((g) => g.items.map((item) => item.id)));
  for (const id of tiles.keys()) if (!items.has(id)) tiles.delete(id);
  for (const id of sections.keys()) if (!d.group(id)) sections.delete(id);
}

export const tileOf = (id) => tiles.get(id);

onChange((why, { focus }) => {
  if (why === "here") return;
  draw();
  // Something just added may be below the fold.
  if (focus) tiles.get(app.selected).scrollIntoView({ block: "nearest" });
});
