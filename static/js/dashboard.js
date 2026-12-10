/* The dashboard: every service and bookmark as a link, and whether it is up.
 * What moves on it by itself is live.js. */
import { matches } from "./board.js";
import { config, onConfig, onStyle } from "./dashboard-config.js";
import { wear } from "./dashboard-style.js";
import { drawCell, forgetCells, markSelected, NAMES } from "./dash-tile.js";
import { $, h, setChildren, setText } from "./dom.js";
import { paint } from "./icon-render.js";
import { isNested, isPlain } from "./kinds.js";
import { keepLevel } from "./level.js";
import { app, onChange, show } from "./store.js";

const grid = $("#dash-groups");
const search = $("#search");
let status = null;
let tiles = [];         // { el, cell, item, checks, section }
const sections = new Map();   // group id -> element, until the layout changes
let onlyDown = false;   // the count of them has been pressed

// ————— One link —————

// What status calls each thing a service asks to have checked (probes.py).
const checksOf = (c) => [
  c.ping && ["ping", String(c.ping)],
  c.siteMonitor && ["site", String(c.siteMonitor)],
  c.container && ["container", `${c.server || ""}/${c.container}`],
].filter(Boolean);

function makeTile(key, item, section, fresh) {
  const cell = drawCell(key, item, section.dataset.kind, fresh);
  tiles.push({ el: cell.firstChild, cell, item, checks: checksOf(isPlain(item) ? item.config : {}), section });
  return cell;
}

// An entry that holds a list is a group of its own, inside this one.
const inside = (item) => item.config.flatMap((each) => Object.entries(each || {}).map(([name, value]) => ({ name, config: value })));

const makeLinks = (items, section, marks, within = "") => items.map((item, i) => {
  const key = item.id || `${within}/${i}`;
  return isNested(item)
    ? h("div", { class: "dash-nested" }, h("h3", {}, item.name), makeLinks(inside(item), section, marks, key))
    : makeTile(key, item, section, marks.has(item.id));
});

// ————— All of them —————

// Those settings.yaml lays out, in its order; then the rest in theirs.
export function inOrder(groups) {
  const place = new Map(config.layout.groups.map((g, i) => [g.name, i]));
  const rank = (g) => place.get(g.name) ?? Infinity;
  return groups.map((g, i) => [g, i]).sort(([a, i], [b, j]) => (rank(a) === rank(b) ? i - j : rank(a) - rank(b))).map(([g]) => g);
}

function makeHead(group, shape, names) {
  if (shape.header === false) return null;
  const plate = shape.icon && h("span", { class: "plate" });
  if (plate) paint(plate, shape.icon, group.name.slice(0, 1));
  return h("h2", { class: `dash-name ${names.head}` }, plate, group.name);
}

function makeGroup(group, kind) {
  const shape = config.layout.groups.find((g) => g.name === group.name) || {};
  const look = [shape.row && "is-row", shape.iconsOnly && "is-icons"].filter(Boolean).join(" ");
  const section = h("section", { class: `dash-group ${NAMES[kind].group} ${look}`, dataset: { gid: group.id, kind } });
  if (shape.row) section.style.setProperty("--columns", shape.columns);
  section.append(...[makeHead(group, shape, NAMES[kind]), h("div", { class: "dash-tiles" })].filter(Boolean));
  section.dataset.name = group.name;
  sections.set(group.id, section);
  return section;
}

function drawGroup(group) {
  const kind = app.docs.bookmarks.groups.includes(group) ? "bookmarks" : "services";
  const was = sections.get(group.id);
  const section = was && was.dataset.name === group.name ? was : makeGroup(group, kind);
  setChildren($(".dash-tiles", section), makeLinks(group.items, section, app.docs[kind].changes().items));
  return section;
}

function draw() {
  tiles = [];
  const { services, bookmarks } = app.docs;
  const groups = inOrder([...services.groups, ...bookmarks.groups].filter((g) => g.type !== "raw" && g.items.length));
  setChildren(grid, groups.map(drawGroup));
  for (const id of sections.keys()) if (!groups.some((g) => g.id === id)) sections.delete(id);
  forgetCells(new Set(tiles.map(({ cell }) => cell)));
  markSelected();
  keepLevel();
  setText($("#dash-title"), config.title || "Dashboard");
  $("#dash-title").hidden = !config.heading;
  document.title = config.title || "Dashboard, Tiles";
  search.placeholder = config.engine ? `Find, or search ${config.engine.name}` : "Find";
  drawFound();
  drawStatus();
}

// ————— Finding —————

const webSearch = () => config.engine && window.open(config.engine.url + encodeURIComponent(app.filter), config.target, "noopener");
const firstLink = () => tiles.find(({ el }) => !el.hidden && el.href);

function blank() {
  if (!app.filter) {
    return h("div", { class: "blank" }, h("h2", {}, "Nothing on the dashboard yet"), h("p", {}, "Services and bookmarks show up here once you add some."),
      h("button", { class: "btn btn--main", onclick: () => show("services") }, "Add services"));
  }
  return h("div", { class: "blank" }, h("h2", {}, `Nothing here matches “${app.filter}”`),
    config.engine && h("button", { class: "btn btn--main", onclick: webSearch }, `Search ${config.engine.name}`));
}

function drawFound() {
  tiles.forEach((tile) => { tile.cell.hidden = tile.el.hidden = !matches(tile.item) || (onlyDown && !tile.down); });
  [...grid.children].forEach((section) => { section.hidden = !tiles.some((t) => t.section === section && !t.el.hidden); });
  grid.querySelectorAll(".blank").forEach((el) => el.remove());
  if (!tiles.some(({ el }) => !el.hidden)) grid.append(blank());
}

search.addEventListener("keydown", (e) => {
  if (!app.dashboard || !["Enter", "ArrowDown"].includes(e.key)) return;
  const first = firstLink();
  e.preventDefault();
  if (e.key === "ArrowDown") { if (first) first.el.focus(); } else if (first && app.filter) first.el.click();
  else if (app.filter) webSearch();
});

// ————— Up or down —————

const answersFor = (tile) => tile.checks.map(([kind, key]) => status[kind][key]).filter(Boolean);

// A name is worth more room than the reason, which is there to be pointed at.
function wordFor({ up, text }) {
  if (up === false) return "Down";
  return up && config.style.status === "words" ? "Up" : text;
}

function drawState(tile) {
  const answers = answersFor(tile);
  const worst = answers.find((a) => a.up === false) || answers.find((a) => a.up) || answers[0] || { text: "" };
  const state = $(".dash-state", tile.el);
  tile.down = worst.up === false;
  tile.el.classList.toggle("is-down", tile.down);
  tile.el.classList.toggle("is-up", worst.up === true);
  setText(state, wordFor(worst));
  state.title = worst.text;
}

// How many are checked and which are down, for the figure at the top.
export function tally() {
  const checked = status ? tiles.filter((t) => answersFor(t).some((a) => a.up !== null)) : [];
  return { checked: checked.length, down: checked.filter((t) => t.down).map((t) => t.item.name), alone: onlyDown };
}

// Show just those, or everything again.
export function showDown(on) {
  onlyDown = on && tiles.some((t) => t.down);
  drawFound();
}

function drawStatus() {
  if (!status) return;
  tiles.forEach(drawState);
  if (onlyDown) showDown(true);
}

export function setStatus(found) {
  status = found;
  drawStatus();
}

onConfig(() => {
  sections.clear();
  if (app.dashboard) draw();
});
onStyle((style) => {
  wear(style);
  drawStatus();
});
onChange((why) => {
  if (why === "load") wear(config.style);
  if (!app.dashboard) return;
  if (["load", "edit", "history", "saved", "held"].includes(why)) draw();
  if (why === "select") markSelected();
  if (why === "filter") drawFound();
});
