/* The icon chooser: one search over every source Homepage can draw from. */
import { $, $$, h, keep, markTab, plural, railKeys, recall, setText, svg } from "./dom.js";
import { iconColor } from "./icon-model.js";
import { paint } from "./icon-render.js";
import { SOURCES, search } from "./icon-sources.js";
import { deleteUpload, listUploads, watchUploads } from "./uploads.js";

const dialog = $("#chooser");
const rail = $("#chooser-rail");
const input = $("#icon-search");
const results = $("#results");
const blank = $("#chooser-blank");
const tintOn = $("#tint-on");
const IDEAS = ["server", "router", "camera", "database", "film", "cloud"];

let source = SOURCES[recall("hg-icon-src")] ? recall("hg-icon-src") : "all";
let current = "";
let choose = () => {};
let turn = 0;        // only the latest search may draw
let timer = null;

export function openChooser(icon, onChoose) {
  current = icon;
  choose = onChoose;
  dialog.showModal();
  useSource(source);
  countUploads();
  input.select();
}

function useSource(id) {
  source = id;
  keep("hg-icon-src", id);
  markTab(rail, $(`[data-src="${id}"]`, rail));
  input.placeholder = SOURCES[id].placeholder;
  tintOn.disabled = !!SOURCES[id].fixed;
  $("#tint-color").disabled = tintOn.disabled || !tintOn.checked;
  setText($("#tint-note"), SOURCES[id].fixed || "");
  results.replaceChildren();
  run();
}

async function run() {
  clearTimeout(timer);
  const mine = ++turn;
  const query = input.value.trim();
  if (!query && !SOURCES[source].browse) {
    showBlank(SOURCES[source].title, SOURCES[source].text, IDEAS.map((word) => [word, () => { input.value = word; run(); }]));
    return;
  }
  if (!$(".result:not(.is-waiting)", results)) wait();
  setText($("#chooser-status"), "Searching");
  try {
    // "Everywhere" answers twice: logos at once, then the rest.
    for await (const found of search(source, query)) {
      if (mine !== turn) return;
      draw(found, query);
    }
  } catch (err) {
    if (mine === turn) showBlank("The search didn't finish", err.message, [["Try again", run]]);
  }
}

function showResults(on) {
  blank.hidden = on;
  results.hidden = !on;
}

function wait() {
  showResults(true);
  results.replaceChildren(...Array.from({ length: 24 }, () =>
    h("div", { class: "result is-waiting" }, h("span", { class: "plate" }), h("span", { class: "result-name" }))));
}

function draw({ icons, done, note }, query) {
  if (!icons.length) {
    if (done) nothing(query);
    return;
  }
  showResults(true);
  // What is on screen stays put as more arrives under it.
  const old = new Map($$(".result[data-value]", results).map((el) => [el.dataset.key, el]));
  results.replaceChildren(...icons.map((icon) => old.get(icon.value) || makeResult(icon)));
  const count = () => setText($("#chooser-status"), done ? note || plural($$(".result", results).length, "icon") : "Searching");
  count();
  results.recount = count;
}

function makeResult(icon) {
  const plate = h("span", { class: "plate" });
  const el = h("div", {
    class: "result", role: "button", tabindex: 0, title: icon.value, dataset: { key: icon.value, value: icon.value },
  }, plate, h("span", { class: "result-name" }, icon.label), icon.from && source === "all" && h("span", { class: "result-from" }, icon.from),
  icon.upload && h("button", {
    class: "iconbtn iconbtn--small iconbtn--danger result-delete", "aria-label": `Delete ${icon.upload}`, title: "Delete this upload",
    onclick: async (e) => { e.stopPropagation(); if (await deleteUpload(icon.upload)) { countUploads(); results.replaceChildren(); run(); } },
  }, svg("close")));
  tint(el);
  paint(plate, el.dataset.value, icon.label.slice(0, 1)).then((ok) => {
    if (ok || icon.upload) return;
    el.remove();
    if (results.recount) results.recount();
  });
  return el;
}

// Show every icon in the color it would be given. The drawing is on the page
// already, so this asks for nothing.
function tint(el) {
  const color = iconColor(el.dataset.key);
  const hex = tintOn.checked && !tintOn.disabled ? $("#tint-color").value : null;
  if (color) el.dataset.value = color.paint(hex);
  const drawing = $(".plate svg", el);
  if (drawing && color) drawing.style.color = hex || "";
  el.classList.toggle("is-current", el.dataset.value === current);
}

function showBlank(title, text, actions = []) {
  results.replaceChildren();
  setText($("#chooser-status"), "");
  blank.replaceChildren(h("h3", {}, title), h("p", {}, text), h("div", {}, actions.map(([label, run]) =>
    h("button", { class: "btn btn--small", onclick: run }, label))));
  showResults(false);
}

function nothing(query) {
  if (source === "uploads" && !query) showBlank("Nothing uploaded yet", "Drop PNG or SVG files anywhere in this window.");
  else if (source === "all") showBlank(`Nothing matches “${query}”`, "Try a shorter or more general word.");
  else showBlank(`Nothing matches “${query}” here`, "Another source may have it.", [["Look everywhere", () => useSource("all")]]);
}

function countUploads() {
  listUploads().then((files) => setText($("#upload-count"), String(files.length || ""))).catch(() => {});
}

function pick(el) {
  dialog.close();
  choose(el.dataset.value);
}

function onResultKey(e) {
  const el = e.target;
  if (!el.matches(".result")) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(el); return; }
  const all = $$(".result", results);
  const across = all.filter((x) => x.offsetTop === all[0].offsetTop).length;
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[e.key];
  if (!step) return;
  e.preventDefault();
  (all[Math.min(all.indexOf(el) + step, all.length - 1)] || input).focus();
}

$$('[role="tab"]', rail).forEach((tab) => tab.addEventListener("click", () => { useSource(tab.dataset.src); input.focus(); }));
railKeys(rail, (tab) => useSource(tab.dataset.src));
input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 200); });
input.addEventListener("keydown", (e) => {
  const first = $(".result", results);
  if (e.key === "Enter") { e.preventDefault(); run(); }
  if (e.key === "ArrowDown" && first) { e.preventDefault(); first.focus(); }
});
results.addEventListener("click", (e) => { const el = e.target.closest(".result[data-value]"); if (el) pick(el); });
results.addEventListener("keydown", onResultKey);
tintOn.addEventListener("change", () => { $("#tint-color").disabled = !tintOn.checked; $$(".result[data-key]", results).forEach(tint); });
$("#tint-color").addEventListener("input", () => $$(".result[data-key]", results).forEach(tint));
dialog.addEventListener("close", () => { turn++; });
watchUploads(() => { input.value = ""; countUploads(); useSource("uploads"); });
