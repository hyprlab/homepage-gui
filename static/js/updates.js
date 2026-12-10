/* Settings > About: Check for updates. */
import { api } from "./api.js";
import { $, setText } from "./dom.js";

const button = $("#update-check");

async function check() {
  const label = button.textContent;
  button.style.minWidth = `${button.offsetWidth}px`;   // so it doesn't shrink around the shorter word
  button.disabled = true;
  setText(button, "Checking…");
  let newer = null;
  let says;
  try {
    ({ newer } = await api("/api/updates"));
    says = newer ? `Homepage GUI ${newer} is available.` : "Homepage GUI is up to date.";
  } catch (err) {
    says = err.message;
  }
  setText($("#update-status"), says);
  $("#update-how").hidden = !newer;
  setText(button, label);
  button.disabled = false;
}

// Not there when SOURCE_URL isn't on GitHub.
if (button) button.addEventListener("click", check);
