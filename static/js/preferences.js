/* Theme and layout: kept in this browser, set from the page or Settings. */
import { $, $$, keep, recall } from "./dom.js";
import { glide } from "./glide.js";
import { drawViews, fitSidebar } from "./views.js";

const root = document.documentElement;
const dark = window.matchMedia("(prefers-color-scheme: dark)");
const theme = () => recall("hg-theme", "system");

const APPLY = {
  theme: (value) => { root.dataset.theme = value === "system" ? (dark.matches ? "dark" : "light") : value; },
  layout: (value) => {
    $("#board").dataset.layout = value;
    drawViews();
  },
  sidebar: () => glide(fitSidebar),
};

export function setPreference(name, value) {
  keep(`hg-${name}`, value);
  APPLY[name](value);
  const radio = $(`input[name="${name}"][value="${value}"]`);
  if (radio) radio.checked = true;
}

$$('input[name="theme"], input[name="layout"]').forEach((radio) =>
  radio.addEventListener("change", () => setPreference(radio.name, radio.value)));
$("#sidebar-always").addEventListener("change", (e) => setPreference("sidebar", e.target.checked ? "always" : "auto"));
$("#sidebar-always").checked = recall("hg-sidebar") === "always";
$("#theme-toggle").addEventListener("click", () => setPreference("theme", root.dataset.theme === "dark" ? "light" : "dark"));
dark.addEventListener("change", () => { if (theme() === "system") APPLY.theme("system"); });
setPreference("theme", theme());
