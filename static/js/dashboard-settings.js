/* Settings > Dashboard: what stands at the top of it. Each choice is kept at
 * once, in this app; Homepage's own files are left alone. */
import { api } from "./api.js";
import { changeConfig, config, loadConfig } from "./dashboard.js";
import { $, $$, h, setText } from "./dom.js";
import { toastError } from "./toast.js";

const title = $("#dash-set-title");
const engine = $("#dash-set-search");
const town = $("#dash-set-town");
const towns = $("#dash-set-towns");

function draw() {
  if (document.activeElement !== title) title.value = config.title;
  $("#dash-set-clock").checked = !!config.clock;
  $("#dash-set-resources").checked = !!config.resources;
  engine.replaceChildren(h("option", { value: "" }, "None"), ...(config.engines || []).map(({ id, name }) => h("option", { value: id }, name)));
  engine.value = config.search || "";
  const place = config.weather;
  $("#dash-set-place").hidden = !place;
  $("#dash-set-find").hidden = !!place;
  if (!place) return;
  setText($("#dash-set-place-name"), place.name || `${place.latitude}, ${place.longitude}`);
  $$('input[name="units"]').forEach((radio) => { radio.checked = radio.value === place.units; });
}

// With another on its way, what the page shows is already newer than the answer.
const change = (body) => changeConfig(body).then((latest) => { if (latest) draw(); }).catch((err) => { toastError(err); draw(); });

export function drawDashboardSettings() {
  towns.replaceChildren();
  draw();
  loadConfig().then(draw).catch(toastError);
}

async function findTown() {
  const name = town.value.trim();
  if (name.length < 2) return;
  try {
    const { places } = await api(`/api/dashboard/places?name=${encodeURIComponent(name)}`);
    towns.replaceChildren(...places.map((place) => h("button", {
      type: "button", class: "navrow",
      onclick: () => { towns.replaceChildren(); town.value = ""; change({ weather: { ...place, units: "metric" } }); },
    }, h("span", { class: "navrow-name" }, place.name))));
    if (!places.length) towns.replaceChildren(h("p", { class: "note" }, `No place called ${name} was found.`));
  } catch (err) {
    toastError(err);
  }
}

title.addEventListener("change", () => change({ title: title.value }));
$("#dash-set-clock").addEventListener("change", (e) => change({ clock: e.target.checked }));
$("#dash-set-resources").addEventListener("change", (e) => change({ resources: e.target.checked }));
engine.addEventListener("change", () => change({ search: engine.value }));
$("#dash-set-look").addEventListener("click", findTown);
town.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); findTown(); } });
$("#dash-set-forget").addEventListener("click", () => change({ weather: null }));
$$('input[name="units"]').forEach((radio) => radio.addEventListener("change", () => change({ weather: { ...config.weather, units: radio.value } })));
