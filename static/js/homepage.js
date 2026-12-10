/* Settings > Homepage: which files are edited, and which container restarts. */
import { api } from "./api.js";
import { $, h, setText } from "./dom.js";
import { Finder } from "./finder.js";
import { restartHomepage } from "./restart.js";
import { saveAll } from "./save.js";
import { app, changed } from "./store.js";
import { toast, toastError } from "./toast.js";
import { ask } from "./windows.js";

const container = $("#container");
let finder = null;
let savedContainer = "";

function fileRow(label, path, host, problem) {
  return h("div", { class: "row" }, h("div", {}, h("strong", {}, label), h("span", { class: "path" }, path),
    host && host !== path && h("span", { class: "note" }, `On the host: ${host}`),
    problem && h("span", { class: "error" }, problem)));
}

const trouble = (exists, writable) => (writable ? "" : exists ? "This container isn't allowed to write to it." : "This container can't create it.");

function draw(state) {
  $("#files-now").replaceChildren(
    fileRow("Services", state.services_path, state.host_path, trouble(state.exists, state.writable)),
    fileRow("Bookmarks", state.bookmarks_path, null, trouble(state.bookmarks_exists, state.bookmarks_writable)));
  savedContainer = state.homepage_container || "";
  container.value = savedContainer;
  $("#container-save").disabled = true;
  setText($("#container-note"), state.docker_available ? "" : "Docker isn't connected");
  $("#restart").disabled = !state.docker_available;
}

export function drawHomepage() {
  setFinding(false);
  api("/api/connection").then(draw).catch(toastError);
}

function setFinding(on) {
  $("#files-finder").hidden = !on;
  $("#files-change").hidden = on;
  $("#files-now").hidden = on;
  if (!on) return;
  finder ||= new Finder($("#finder"), "/api/connection/detect");
  finder.look();
}

// With no services.yaml where it should be, start by finding it.
export const findFile = () => setFinding(true);

async function useFile() {
  if (!await saveAll()) {
    const sure = await ask({ title: "Switch files?", text: "Some changes to the file you have open couldn't be saved, and will be lost.", action: "Switch", danger: true });
    if (!sure) return;
  }
  const state = await finder.use();
  if (!state) return;
  app.selected = null;
  await Promise.all(Object.values(app.docs).map((d) => d.load())).catch(toastError);
  changed("load");
  $("#settings").close();
  toast(`Now editing ${state.services_path}`);
}

$("#files-change").addEventListener("click", () => setFinding(true));
$("#files-cancel").addEventListener("click", () => setFinding(false));
$("#files-use").addEventListener("click", useFile);
$("#restart").addEventListener("click", async (e) => {
  e.target.disabled = true;
  await restartHomepage();
  e.target.disabled = false;
});
container.addEventListener("input", () => { $("#container-save").disabled = container.value.trim() === savedContainer; });
$("#container-save").addEventListener("click", () =>
  api("/api/connection", { body: { homepage_container: container.value.trim() } }).then(draw).catch(toastError));
