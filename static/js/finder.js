/* "Where is your services.yaml?", asked during setup and in Settings. The
 * server does the looking (discovery.py); this shows what it found, and why. */
import { api } from "./api.js";
import { $, h, plural, setText, svg } from "./dom.js";
import { capital } from "./kinds.js";
import { ask } from "./windows.js";

const ELSEWHERE = "elsewhere";

function status(data, found) {
  if (found.length) return ["is-good", "check", found.length === 1 ? "Found it." : `Found ${plural(found.length, "file")}. The likeliest is first.`];
  if (data.unmounted_host_config_dir) return ["", "info", "Homepage is running here, but this container can't see its files."];
  return ["", "info", "No services.yaml in any folder this container can see. Choose where to start one."];
}

// Homepage is right there, and this is the exact line that fixes it.
function howToShare(dir) {
  return h("div", {}, h("p", { class: "text" }, "Homepage keeps its files in ", h("code", {}, dir),
    " on the host. Add that folder to this app in your compose file, recreate the container, then look again:"),
  h("pre", { class: "snippet" }, `volumes:\n  - ${dir}:/config`));
}

function describe(place, inUse) {
  if (!place.exists) return "Nothing there yet. A new file will be started.";
  if (!place.writable) return "Found, but this container isn't allowed to write to it.";
  const when = place.mtime ? `last changed ${new Date(place.mtime * 1000).toLocaleDateString(undefined, { dateStyle: "medium" })}` : "";
  return capital([inUse ? "in use now" : place.reason, when].filter(Boolean).join(", ") || "found");
}

export class Finder {
  constructor(root, detectUrl) {
    this.detectUrl = detectUrl;
    this.places = [];
    this.status = h("p", { class: "finder-status" });
    this.help = h("div");
    this.list = h("div", { class: "finder-list" });
    this.error = h("p", { class: "error", role: "alert" });
    this.again = h("button", { type: "button", class: "btn btn--small btn--quiet", onclick: () => this.look(true) }, svg("refresh"), "Look again");
    root.replaceChildren(this.status, this.help, this.list, this.error, h("p", { style: "margin: 0 0 14px -11px" }, this.again));
  }

  async look(again = false) {
    this.status.className = "finder-status";
    this.status.replaceChildren(svg("refresh", "spin"), "Looking for services.yaml");
    this.again.disabled = true;
    setText(this.error, "");
    const data = await api(this.detectUrl + (again ? "?refresh=1" : "")).catch((err) => {
      setText(this.error, err.message);
      return { candidates: [] };
    });
    this.again.disabled = false;
    this.draw(data);
    return data;
  }

  draw(data) {
    this.places = data.candidates || [];
    const [tone, glyph, text] = status(data, this.places.filter((p) => p.exists));
    this.status.className = `finder-status ${tone}`;
    this.status.replaceChildren(svg(glyph), text);
    this.help.replaceChildren(...(data.unmounted_host_config_dir ? [howToShare(data.unmounted_host_config_dir)] : []));
    const now = data.current && data.current.services_path;
    this.typed = h("input", {
      class: "input input--code", placeholder: "/config/services.yaml", "aria-label": "Path", spellcheck: "false",
      onfocus: () => { $('[value="elsewhere"]', this.list).checked = true; },
    });
    this.list.replaceChildren(...this.places.map((place, i) => this.option(place.path, i === 0, [
      h("span", { class: "path" }, place.path),
      place.host_path && place.host_path !== place.path && h("span", { class: "note" }, "On the host: ", place.host_path, h("br")),
      h("span", { class: "note" }, describe(place, place.path === now)),
    ])), this.option(ELSEWHERE, !this.places.length, [h("strong", {}, "Somewhere else"), this.typed]));
  }

  option(value, checked, content) {
    return h("label", { class: "place" }, h("input", { type: "radio", name: "place", value, checked }), h("div", {}, content));
  }

  get path() {
    const chosen = $('input[name="place"]:checked', this.list);
    return chosen && (chosen.value === ELSEWHERE ? this.typed.value.trim() : chosen.value);
  }

  // Resolves to the new connection, or null when there is nothing to use.
  async use() {
    const path = this.path;
    setText(this.error, path ? "" : "Choose a file, or type where it is.");
    if (!path) return null;
    const offered = this.places.find((p) => p.path === path);
    try {
      return await this.send(path, !!offered && !offered.exists);
    } catch (err) {
      setText(this.error, err.message);
      return null;
    }
  }

  // A path on offer that isn't there yet says it will be started. One typed
  // by hand is more likely a slip, so ask.
  async send(path, create) {
    try {
      return await api("/api/connection", { body: { path, create } });
    } catch (err) {
      if (!err.data || !err.data.can_create) throw err;
      const sure = await ask({ title: "There's no file there yet", text: `Start an empty services.yaml at ${path}?`, action: "Start one" });
      if (!sure) throw new Error("Choose a file that exists, or start a new one.");
      return api("/api/connection", { body: { path, create: true } });
    }
  }
}
