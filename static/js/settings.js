/* The settings window: its rail, and one pane at a time. On a phone the rail
 * is a screen of its own, and Escape goes back to it. */
import { drawBackups } from "./backups.js";
import { drawDashboardSettings } from "./dashboard-settings.js";
import { $, $$, markTab, railKeys, setText } from "./dom.js";
import { drawHomepage } from "./homepage.js";
import "./updates.js";
import { setSidebar } from "./views.js";

const dialog = $("#settings");
const rail = $(".settings-rail");
const narrow = window.matchMedia("(max-width: 700px)");
const DRAW = { homepage: drawHomepage, dashboard: drawDashboardSettings, backups: drawBackups };
let last = "homepage";

function showPane(id) {
  last = id;
  const tab = $(`#tab-${id}`);
  markTab(rail, tab);
  $$(".pane", dialog).forEach((pane) => { pane.hidden = pane.id !== `pane-${id}`; });
  setText($("#pane-title"), $(".navrow-name", tab).textContent);
  dialog.classList.add("is-showing-pane");
  if (DRAW[id]) DRAW[id]();
}

export function openSettings(pane) {
  setSidebar(false);
  showPane(pane || last);
  if (!pane && narrow.matches) dialog.classList.remove("is-showing-pane");
  if (!dialog.open) dialog.showModal();
}

function back() {
  dialog.classList.remove("is-showing-pane");
  $(`#tab-${last}`).focus();
}

$$('[role="tab"]', rail).forEach((tab) => tab.addEventListener("click", () => showPane(tab.dataset.pane)));
railKeys(rail, (tab) => showPane(tab.dataset.pane));
$("#settings-back").addEventListener("click", back);
$$("[data-settings]").forEach((b) => b.addEventListener("click", () => openSettings()));
dialog.addEventListener("cancel", (e) => {
  if (e.target !== dialog || !narrow.matches || !dialog.classList.contains("is-showing-pane")) return;
  e.preventDefault();
  back();
});
