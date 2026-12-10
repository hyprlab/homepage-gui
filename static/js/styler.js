/* The Customize panel beside the dashboard. Every control carries the name of its
 * option (data-style), shows at once on the dashboard, and is kept a moment after
 * the last touch. */
import { api } from "./api.js";
import { changeConfig, config, onStyle, tryStyle } from "./dashboard-config.js";
import { $, $$, h, setText } from "./dom.js";
import { PALETTES } from "./palettes.js";
import { slidePanel } from "./panel.js";
import { PRESETS } from "./presets.js";
import { app, onChange, select, show } from "./store.js";
import { toast, toastError } from "./toast.js";

const panel = $("#styler");
const button = $("#customize");
const controls = $$("[data-style]", panel);
const file = $("#style-file");

// ————— Keeping —————

let waiting = {};
let timer = null;

function keepNow(leaving = false) {
  clearTimeout(timer);
  const style = waiting;
  waiting = {};
  if (Object.keys(style).length) changeConfig({ style }, { leaving }).catch(toastError);
}

function change(changes) {
  Object.assign(waiting, changes);
  tryStyle(changes);
  clearTimeout(timer);
  timer = setTimeout(keepNow, 450);
}

// ————— The controls —————

const valueOf = (el) => {
  if (el.type === "checkbox") return el.checked;
  return el.type === "range" ? Number(el.value) : el.value;
};

// What a color is while none has been chosen, as a color input needs to have it.
function currentColor(key) {
  const token = { page: "--bg", text: "--ink", accent: "--accent", card: "--surface", group: "--surface" }[key];
  const probe = $("#dashboard").appendChild(h("i"));
  probe.style.color = `var(${token})`;
  const context = document.createElement("canvas").getContext("2d");
  context.fillStyle = getComputedStyle(probe).color;
  context.fillRect(0, 0, 1, 1);
  probe.remove();
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function fillControl(el) {
  const key = el.dataset.style;
  const value = config.style[key];
  if (el.type === "checkbox") el.checked = value;
  else if (el.type === "radio") el.checked = el.value === value;
  else if (el.type === "color") {
    el.value = value || currentColor(key);
    el.classList.toggle("is-unset", !value);
    $(`[data-clear="${key}"]`, panel).hidden = !value;
  } else if (el !== document.activeElement || el.type === "range") el.value = value;
  if (el.type === "range") {
    el.style.setProperty("--filled", `${((value - el.min) / (el.max - el.min)) * 100}%`);
    setText($("output", el.parentElement), `${value}${el.dataset.unit}`);
  }
}

// What only counts for some choices is only offered with them.
function fitControls() {
  $$("[data-when]", panel).forEach((el) => {
    const [key, wanted] = el.dataset.when.split("=");
    el.hidden = !wanted.split(",").includes(String(config.style[key]));
  });
  $("#style-homepage-css").hidden = !config.customCss;
}

function fill() {
  if (panel.inert || !config.style.items) return;
  controls.forEach(fillControl);
  $$("#style-palettes button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.color === config.style.color)));
  fitControls();
}

controls.forEach((el) => el.addEventListener("input", () => change({ [el.dataset.style]: valueOf(el) })));
$$("[data-clear]", panel).forEach((b) => b.addEventListener("click", () => change({ [b.dataset.clear]: "" })));

$("#style-palettes").replaceChildren(...["", ...Object.keys(PALETTES)].map((name) => h("button", {
  type: "button", class: name ? "" : "is-none", dataset: { color: name }, title: name || "The app's own", "aria-label": name || "The app's own",
  style: name ? `--light: ${PALETTES[name][3]}; --deep: ${PALETTES[name][5]}` : null,
  // Colors picked one by one would hide it.
  onclick: () => change({ color: name, page: "", text: "", accent: "", card: "", group: "" }),
})));

// ————— All at once —————

async function replace(style) {
  const before = { ...config.chosen, ...waiting };
  waiting = {};
  clearTimeout(timer);
  const put = (wanted) => changeConfig({ style: wanted, replace: true }).then(() => true, (err) => { toastError(err); return false; });
  if (await put(style)) toast("The dashboard has a new look.", { action: "Undo", run: () => put(before) });
}

// All but the picture and the CSS, which are the person's own work.
function wearPreset(look) {
  const own = Object.entries(config.style).filter(([key, value]) => ["image", "css", "homepageCss"].includes(key) && value !== config.unstyled[key]);
  replace({ ...look, ...Object.fromEntries(own) });
}

$("#style-presets").replaceChildren(...PRESETS.map(({ name, look }) => h("button", {
  type: "button", class: "preset", dataset: { preset: name.toLowerCase() }, onclick: () => wearPreset(look),
}, h("span", { class: "preset-view", "aria-hidden": "true" }, ...Array.from({ length: 4 }, () => h("i"))), name)));
$("#style-reset").addEventListener("click", () => replace({}));

// ————— A picture —————

async function sendPicture() {
  const [chosen] = file.files;
  file.value = "";
  if (!chosen) return;
  if (chosen.size > 8e6) {
    toast("That picture is over 8 MB. Make it smaller and try again.", { error: true });
    return;
  }
  const body = new FormData();
  body.append("file", chosen);
  try {
    const { image } = await api("/api/dashboard/picture", { body });
    change({ image, backdrop: "picture" });
  } catch (err) {
    toastError(err);
  }
}
$("#style-upload").addEventListener("click", () => file.click());
file.addEventListener("change", sendPicture);

// ————— Opening —————

export function openStyler(open = true) {
  if (open && !app.dashboard) show("dashboard");
  if (open && app.selected) select(null);
  if (!open) keepNow();
  slidePanel(panel, open, null);
  button.setAttribute("aria-expanded", String(open));
  if (open) fill();
}

// Returns whether there was anything to close.
export function closeStyler() {
  if (panel.inert) return false;
  openStyler(false);
  button.focus();
  return true;
}

button.addEventListener("click", () => openStyler(panel.inert));
$("#styler-close").addEventListener("click", closeStyler);
$("#dash-set-customize").addEventListener("click", () => { $("#settings").close(); openStyler(); });
window.addEventListener("pagehide", () => keepNow(true));
onStyle(fill);
// Both panels stand in the same place.
onChange(() => { if ((app.selected || !app.dashboard) && !panel.inert) openStyler(false); });
