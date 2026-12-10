/* The dashboard or the editor: which one shows, where the sidebar is while it
 * does, and full screen. */
import { $, $$, recall } from "./dom.js";
import { app, onChange } from "./store.js";
import { toastError } from "./toast.js";

const root = document.documentElement;
const sidebar = $("#sidebar");
const board = $("#board");
const full = $("#fullscreen");
const narrow = window.matchMedia("(max-width: 1000px)");

// ————— The sidebar —————

// Only means something while it is a drawer: in a narrow window, and beside the
// dashboard unless it has been asked to stay.
export function setSidebar(open) {
  sidebar.classList.toggle("is-open", open);
  $("#scrim").hidden = !open;
}

export function fitSidebar() {
  const drawer = narrow.matches || (app.dashboard && recall("hg-sidebar") !== "always");
  root.classList.toggle("has-drawer", drawer);
  if (!drawer) setSidebar(false);
}

// ————— Full screen —————

export async function toggleFullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.requestFullscreen();
  } catch {
    toastError(new Error("This browser won't go full screen."));
  }
}

// On a wall, only the dashboard: the bar and the pointer go until the next move.
let idle = null;
function wake() {
  clearTimeout(idle);
  root.classList.remove("is-idle");
  if (!document.fullscreenElement || !app.dashboard) return;
  idle = setTimeout(() => {
    const busy = app.filter || $(".inspector.is-open") || sidebar.classList.contains("is-open") || $("dialog[open]") || document.activeElement === $("#search");
    root.classList.toggle("is-idle", !busy);
  }, 3000);
}

// ————— Which one —————

export function drawViews() {
  const layout = app.dashboard ? "dashboard" : board.dataset.layout;
  $("#shell").classList.toggle("is-dashboard", app.dashboard);
  board.hidden = app.dashboard;
  $("#dashboard").hidden = !app.dashboard;
  $("#dash-backdrop").hidden = !app.dashboard;
  $$(".topbar [data-layout]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layout === layout)));
}

onChange((why) => {
  if (why !== "load") return;
  drawViews();
  fitSidebar();
  if (!app.dashboard && document.fullscreenElement) document.exitFullscreen();
  wake();
});
narrow.addEventListener("change", fitSidebar);
full.hidden = !document.fullscreenEnabled;
full.addEventListener("click", toggleFullScreen);
document.addEventListener("fullscreenchange", () => {
  root.classList.toggle("is-full", !!document.fullscreenElement);
  wake();
});
["pointermove", "pointerdown", "keydown", "wheel"].forEach((type) => document.addEventListener(type, wake, { passive: true }));
