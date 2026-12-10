/* The panel beside the board. Every keystroke is already the edit: there is
 * nothing to apply, only Undo, and Save for the file. */
import { deleteItem, duplicateItem, moveItem } from "./actions.js";
import { tileOf } from "./board.js";
import { $, $$, h, setText } from "./dom.js";
import { drawIconField } from "./icon-field.js";
import { capital, hostOf, isNested, isPlain } from "./kinds.js";
import { app, doc, edit, onChange, select, selected } from "./store.js";
import { toast } from "./toast.js";

const panel = $("#inspector");
const shell = $("#shell");
const name = $("#f-name");
const more = $("#f-more");
const FIELDS = ["href", "description", "ping", "abbr", "icon"];
let shown = null;   // the id the fields were last filled from

// ————— Writing —————

// An emptied field leaves the file altogether. Keys not touched keep their
// place and their value, however they were written.
export function setField(key, value) {
  edit(`${app.selected}:${key}`, () => {
    const { item } = selected();
    if (value === "") delete item.config[key];
    else item.config = { ...item.config, [key]: value };
  });
}

function parseMore(text) {
  const common = doc().cfg.fields;
  if (!text.trim()) return {};
  let parsed;
  try {
    parsed = window.jsyaml.load(text);
  } catch (err) {
    throw new Error(`Line ${err.mark ? err.mark.line + 1 : 1}: ${err.reason || err.message}.`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Write settings as “name: value”, one to a line.");
  const twice = common.find((key) => key in parsed);
  if (twice) throw new Error(`“${twice}” has its own field above.`);
  return parsed;
}

function onMore() {
  let parsed;
  try {
    parsed = parseMore(more.value);
  } catch (err) {
    setText($("#more-error"), err.message);
    return;
  }
  setText($("#more-error"), "");
  edit(`${app.selected}:more`, () => {
    const { item } = selected();
    const kept = Object.entries(item.config).filter(([key]) => doc().cfg.fields.includes(key));
    item.config = { ...Object.fromEntries(kept), ...parsed };
  });
}

// What Homepage can't do without. Said once the field has been left, and
// again by Save.
export function problemWith(item, cfg) {
  if (!item.name.trim()) return { field: "name", text: `Give this ${cfg.item} a name.` };
  if (cfg.items === "bookmarks" && !(isPlain(item) && item.config.href)) {
    return { field: "href", text: "A bookmark needs an address." };
  }
  return null;
}
export function showProblem() {
  const at = selected();
  const problem = at && problemWith(at.item, doc().cfg);
  setText($("#name-error"), problem && problem.field === "name" ? problem.text : "");
  setText($("#href-error"), problem && problem.field === "href" ? problem.text : "");
}

// Text in the YAML box that can't be read yet, so isn't in the edit.
export const unreadable = () => (shown && $("#more-error").textContent ? more : null);

// ————— Filling —————

const extras = (item) => Object.entries(item.config).filter(([key]) => !doc().cfg.fields.includes(key));

function fillMore(item) {
  const rest = extras(item);
  more.value = rest.length ? window.jsyaml.dump(Object.fromEntries(rest), { lineWidth: -1 }).trimEnd() : "";
  setText($("#more-error"), "");
}

function fill(item) {
  const config = isPlain(item) ? item.config : {};
  name.value = item.name;
  FIELDS.forEach((key) => { $(`#f-${key}`).value = config[key] ?? ""; });
  setText($("#name-error"), "");
  setText($("#href-error"), "");
  if (isPlain(item)) fillMore(item);
  $("#inspector-body").scrollTop = shown === item.id ? $("#inspector-body").scrollTop : 0;
  shown = item.id;
}

function drawNotes(item) {
  const { cfg } = doc();
  const nested = $("#nested-note");
  nested.hidden = isPlain(item);
  setText(nested, isNested(item)
    ? `This is a group inside the ${cfg.group}. It can be renamed and moved here; what's in it stays as written in ${cfg.file}.`
    : `This ${cfg.item} is written in a way the editor can't show. It stays as it is in ${cfg.file}.`);
  const keys = Object.keys(item.extra || {});
  const note = $("#extra-note");
  note.hidden = !keys.length;
  setText(note, `In the file, ${keys.join(", ")} ${keys.length === 1 ? "is" : "are"} under the same dash as this ${cfg.item}. ` +
    "Homepage ignores that, so it isn't shown, but it's kept. Check the dashes and the indentation.");
}

// What follows from the fields, redrawn on every edit.
function drawDerived({ item, group }) {
  const { cfg } = doc();
  const config = isPlain(item) ? item.config : {};
  const host = hostOf(config.href);
  $$("[data-plain]", panel).forEach((el) => { el.hidden = !isPlain(item) || (!!el.dataset.only && el.dataset.only !== app.kind); });
  const open = $("#href-open");
  open.hidden = !host;
  if (host) open.href = config.href;
  const ping = $("#ping-fill");
  ping.hidden = !host || !!config.ping;
  setText(ping, `Use ${host}`);
  const rest = isPlain(item) ? extras(item) : [];
  setText($("#more-title"), cfg.moreTitle);
  setText($("#more-keys"), rest.map(([key]) => key).join(", "));
  $("#f-section").replaceChildren(...doc().homes().map((g) =>
    h("option", { value: g.id, selected: g === group }, g.name || `New ${cfg.group}`)));
  drawIconField(item);
  drawNotes(item);
}

function setWords() {
  const { cfg } = doc();
  setText($("#inspector-title"), capital(cfg.item));
  setText($("#section-label"), capital(cfg.group));
  setText($("#more-hint"), cfg.moreHint);
  name.placeholder = `New ${cfg.item}`;
  more.placeholder = cfg.morePlaceholder;
}

// ————— Opening and closing —————

// The board changes width as the panel slides, and its sections reflow: keep
// the tile that was clicked where the pointer is, all the way.
const main = $("#main");
let held = null;
function hold(what) {
  held = what;
  main.style.overflowAnchor = what ? "none" : "";   // the browser's own try would double it
}
const topOf = (tile) => tile.getBoundingClientRect().top;
function keepHeld() {
  if (held) main.scrollBy(0, topOf(held.tile) - held.top);
}
new ResizeObserver(keepHeld).observe($("#board"));

function setOpen(id) {
  const open = !!id;
  if (panel.inert === !open) return;
  const tile = tileOf(id || shown);
  const top = tile ? topOf(tile) : -1;
  const now = top > 0 && top < window.innerHeight ? { tile, top } : null;
  hold(now);
  panel.inert = !open;
  shell.classList.toggle("has-inspector", open);
  keepHeld();
  Promise.allSettled(panel.getAnimations().map((slide) => slide.finished)).then(() => { if (held === now) hold(null); });
}

function putAway() {
  if (unreadable()) toast("Those settings weren't valid YAML, so they were left as they were.", { error: true });
  shown = null;
}

function draw(why, { focus }) {
  const at = selected();
  const id = at && at.item.id;
  setOpen(id);
  if (shown && shown !== id) putAway();
  if (!at) return;
  if (!shown) {
    setWords();
    $("#more").open = isPlain(at.item) && extras(at.item).length > 0;
  }
  if (!shown || why === "history") fill(at.item);
  drawDerived(at);
  if (focus) { name.focus(); name.select(); }
}

// These wrap, but hold one line: Enter is done, and pasted breaks are spaces.
$$("[data-one-line]", panel).forEach((field) => {
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); field.blur(); } });
  field.addEventListener("input", () => { if (field.value.includes("\n")) field.value = field.value.replace(/\s*\n\s*/g, " "); });
});
name.addEventListener("input", () => edit(`${app.selected}:name`, () => { selected().item.name = name.value; }));
FIELDS.forEach((key) => {
  const input = $(`#f-${key}`);
  input.addEventListener("input", () => setField(key, input.value.trim()));
});
["f-name", "f-href"].forEach((id) => $(`#${id}`).addEventListener("change", showProblem));
more.addEventListener("input", onMore);
$("#f-section").addEventListener("change", (e) => {
  moveItem(app.selected, e.target.value);
  tileOf(app.selected).scrollIntoView({ block: "center", behavior: "smooth" });
});
$("#ping-fill").addEventListener("click", (e) => {
  e.preventDefault();
  const host = hostOf($("#f-href").value);
  $("#f-ping").value = host;
  setField("ping", host);
});
$("#item-duplicate").addEventListener("click", () => duplicateItem());
$("#item-delete").addEventListener("click", () => deleteItem());
$("#inspector-close").addEventListener("click", () => select(null));

onChange((why, detail) => { if (why !== "here" && why !== "filter") draw(why, detail); });
