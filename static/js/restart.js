/* Restarting the Homepage container, and the tile over the foot of the sidebar
 * that says when it's time to: Homepage only looks for icons when it starts. */
import { api } from "./api.js";
import { $, plural, setText } from "./dom.js";
import { paint } from "./icon-render.js";
import { toast, toastError } from "./toast.js";

const tile = $("#waiting");
const button = $("#waiting-restart");

function draw({ icons, can_restart: can }) {
  document.documentElement.classList.toggle("has-waiting", icons.length > 0);
  tile.hidden = !icons.length;
  if (!icons.length) return;   // its words stay while it leaves
  const them = icons.length === 1 ? "it" : "them";
  setText($("#waiting-title"), plural(icons.length, "new icon"));
  setText($("#waiting-note"), can ? `Homepage shows ${them} after a restart.` : `Restart Homepage to show ${them}.`);
  button.hidden = !can;
  paint($("#waiting-icon"), icons[0]);
}

export const lookForWaiting = () => api("/api/homepage/waiting").then(draw).catch(() => { /* asked again before long */ });

export async function restartHomepage() {
  button.disabled = true;
  try {
    draw(await api("/api/homepage/restart", { method: "POST" }));
    toast("Homepage is restarting. Give it a few seconds.");
  } catch (err) {
    toastError(err);
  }
  button.disabled = false;
}

button.addEventListener("click", restartHomepage);
$("#waiting-close").addEventListener("click", () => api("/api/homepage/waiting", { method: "DELETE" }).then(draw).catch(toastError));
// It may have been restarted somewhere else meanwhile.
document.addEventListener("visibilitychange", () => { if (!document.hidden) lookForWaiting(); });
lookForWaiting();
