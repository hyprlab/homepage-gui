/* The dashboard: every service and bookmark as a link, and whether it is up.
 * It shows what is saved, as Homepage would, and changes nothing. What moves on
 * it by itself is live.js. */
import { api } from "./api.js";
import { matches } from "./board.js";
import { $, h, setText } from "./dom.js";
import { paint } from "./icon-render.js";
import { hostOf, isNested, isPlain } from "./kinds.js";
import { app, changed, onChange, show } from "./store.js";

const view = $("#dashboard");
const grid = $("#dash-groups");
const search = $("#search");
// Until the server says otherwise.
export let config = { title: "", target: "_blank", engine: null, layout: { groups: [], across: 4 } };
let status = null;
let tiles = [];      // { el, item, checks, section }

// ————— One link —————

// What status calls each thing a service asks to have checked (probes.py).
const checksOf = (c) => [
  c.ping && ["ping", String(c.ping)],
  c.siteMonitor && ["site", String(c.siteMonitor)],
  c.container && ["container", `${c.server || ""}/${c.container}`],
].filter(Boolean);

const linkTo = (c) => (c.href && !/^\s*javascript:/i.test(c.href)
  ? { href: String(c.href), target: String(c.target || config.target), rel: "noopener" } : null);

function makeTile(item, section) {
  const c = isPlain(item) ? item.config : {};
  const link = linkTo(c);
  const plate = h("span", { class: "plate" });
  const el = h(link ? "a" : "div", { class: "dash-tile", ...link }, plate,
    h("span", { class: "dash-words" }, h("span", { class: "dash-label" }, item.name),
      h("span", { class: "dash-sub" }, String(c.description || hostOf(c.href) || ""))),
    h("span", { class: "dash-state" }));
  paint(plate, c.icon, String(c.abbr || item.name.slice(0, 1)));
  tiles.push({ el, item, checks: checksOf(c), section });
  return el;
}

// An entry that holds a list is a group of its own, inside this one.
const inside = (item) => item.config.flatMap((each) => Object.entries(each || {}).map(([name, value]) => ({ name, config: value })));

function makeLinks(items, section) {
  return items.map((item) => (isNested(item)
    ? h("div", { class: "dash-nested" }, h("h3", {}, item.name), makeLinks(inside(item), section))
    : makeTile(item, section)));
}

// ————— All of them —————

// Those settings.yaml lays out, in its order; then the rest in theirs.
export function inOrder(groups) {
  const place = new Map(config.layout.groups.map((g, i) => [g.name, i]));
  const rank = (g) => place.get(g.name) ?? Infinity;
  return groups.map((g, i) => [g, i]).sort(([a, i], [b, j]) => (rank(a) === rank(b) ? i - j : rank(a) - rank(b))).map(([g]) => g);
}

function makeGroup(group) {
  const shape = config.layout.groups.find((g) => g.name === group.name) || {};
  const section = h("section", { class: `dash-group${shape.row ? " is-row" : ""}`, dataset: { gid: group.id } });
  if (shape.row) section.style.setProperty("--columns", shape.columns);
  section.append(...[shape.header !== false && h("h2", { class: "dash-name" }, group.name),
    h("div", { class: "dash-tiles" }, makeLinks(group.items, section))].filter(Boolean));
  return section;
}

function draw() {
  tiles = [];
  const { services, bookmarks } = app.docs;
  const groups = inOrder([...services.saved, ...bookmarks.saved].filter((g) => g.type !== "raw" && g.items.length));
  view.style.setProperty("--across", config.layout.across);
  grid.replaceChildren(...groups.map(makeGroup));
  setText($("#dash-title"), config.title || "Dashboard");
  document.title = config.title || "Dashboard, Homepage GUI";
  search.placeholder = config.engine ? `Find, or search ${config.engine.name}` : "Find";
  drawFound();
  drawStatus();
}

// ————— Finding —————

const webSearch = () => config.engine && window.open(config.engine.url + encodeURIComponent(app.filter), config.target, "noopener");
const firstLink = () => tiles.find(({ el }) => !el.hidden && el.href);

function blank() {
  if (!app.filter) {
    return h("div", { class: "blank" }, h("h2", {}, "Nothing on the dashboard yet"), h("p", {}, "Services and bookmarks show up here once they are saved."),
      h("button", { class: "btn btn--main", onclick: () => show("services") }, "Add services"));
  }
  return h("div", { class: "blank" }, h("h2", {}, `Nothing here matches “${app.filter}”`),
    config.engine && h("button", { class: "btn btn--main", onclick: webSearch }, `Search ${config.engine.name}`));
}

function drawFound() {
  tiles.forEach(({ el, item }) => { el.hidden = !matches(item); });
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

function drawState(tile) {
  const answers = answersFor(tile);
  const worst = answers.find((a) => a.up === false) || answers.find((a) => a.up) || answers[0];
  const state = $(".dash-state", tile.el);
  tile.down = !!worst && worst.up === false;
  tile.el.classList.toggle("is-down", tile.down);
  // A name is worth more room than the reason, which is there to be pointed at.
  setText(state, tile.down ? "Down" : worst ? worst.text : "");
  state.title = worst ? worst.text : "";
}

function summary() {
  const checked = tiles.filter((t) => answersFor(t).some((a) => a.up !== null));
  const down = checked.filter((t) => t.down);
  if (!checked.length) return "";
  if (!down.length) return checked.length === 1 ? "The one being checked is up" : `All ${checked.length} being checked are up`;
  if (down.length > 3) return `${down.length} of ${checked.length} are down`;
  return `${new Intl.ListFormat("en").format(down.map((t) => t.item.name))} ${down.length === 1 ? "is" : "are"} down`;
}

function drawStatus() {
  if (!status) return;
  tiles.forEach(drawState);
  const line = $("#dash-summary");
  setText(line, summary());
  line.classList.toggle("is-down", tiles.some((t) => t.down));
}

export function setStatus(found) {
  status = found;
  drawStatus();
}

// ————— Keeping up —————

function setConfig(found) {
  if (JSON.stringify(found) === JSON.stringify(config)) return;
  config = found;
  if (app.dashboard) draw();
  changed("dashboard");
}

// From Homepage's files and Settings > Dashboard. One change at a time, and an
// answer is only good if nothing has been asked since.
let asked = 0;
let last = Promise.resolve();
export async function loadConfig() {
  const mine = ++asked;
  const found = await api("/api/dashboard");
  if (mine === asked) setConfig(found);
}
// Resolves to whether it is the latest.
export function changeConfig(body) {
  const mine = ++asked;
  const answer = last.then(() => api("/api/dashboard", { body }));
  last = answer.catch(() => { /* told by whoever asked */ });
  return answer.then((found) => {
    if (mine === asked) setConfig(found);
    return mine === asked;
  });
}

onChange((why) => {
  if (!app.dashboard) return;
  if (why === "load" || why === "saved") draw();
  if (why === "filter") drawFound();
});
loadConfig().catch(() => { /* the first look at live.js's tick says so */ });
