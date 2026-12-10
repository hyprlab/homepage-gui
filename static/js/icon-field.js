/* The icon in the panel: what it is, its color, and, for something that has
 * none yet, the logos that go by its name. */
import { openChooser } from "./chooser.js";
import { $, h, setText } from "./dom.js";
import { iconColor, sixDigits } from "./icon-model.js";
import { paint } from "./icon-render.js";
import { logoFiles } from "./icon-sources.js";
import { setField } from "./inspector.js";
import { isPlain } from "./kinds.js";
import { selected } from "./store.js";

const input = $("#f-icon");
const suggest = $("#icon-suggest");
let suggestedFor = "";

export function setIcon(value) {
  input.value = value;
  setField("icon", value);
}

function choose() {
  openChooser(input.value.trim(), setIcon);
}

// "Home Assistant (copy)" -> home-assistant, and the files that start so.
function logosFor(name, files) {
  const words = name.toLowerCase().replace(/\(.*?\)/g, "").match(/[a-z0-9]+/g) || [];
  const slug = words.join("-");
  if (slug.length < 3) return [];
  const score = (file) => {
    const stem = file.replace(/\.svg$/, "");
    if (stem === slug || stem === words.join("")) return 0;
    if (stem.startsWith(`${slug}-`)) return 1;
    if (stem.startsWith(slug)) return 2;
    return words[0].length > 3 && (stem === words[0] || stem.startsWith(`${words[0]}-`)) ? 3 : 9;
  };
  return files.map((file) => [score(file), file]).filter(([n]) => n < 9)
    .sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, 6).map(([, file]) => file);
}

async function drawSuggestions(item) {
  const wanted = isPlain(item) && !item.config.icon ? item.name.trim() : "";
  if (!wanted) suggest.hidden = true;
  if (wanted === suggestedFor) { suggest.hidden = !wanted || !suggest.childElementCount; return; }
  suggestedFor = wanted;
  const found = wanted ? logosFor(wanted, await logoFiles().catch(() => [])) : [];
  if (suggestedFor !== wanted) return;
  suggest.replaceChildren(...(found.length ? [h("span", { class: "note" }, "Logos that match the name")] : []), ...found.map((file) => {
    const plate = h("span", { class: "plate" });
    paint(plate, file);
    return h("button", { type: "button", title: file, "aria-label": `Use ${file}`, onclick: () => setIcon(file) }, plate);
  }));
  suggest.hidden = !found.length;
}

export function drawIconField(item) {
  const config = isPlain(item) ? item.config : {};
  const icon = String(config.icon ?? "");
  const color = iconColor(icon);
  const plate = $("#icon-plate");
  const art = `${icon}|${item.name}`;
  if (plate.dataset.drawn !== art) {
    plate.dataset.drawn = art;
    paint(plate, icon, String(config.abbr || item.name.slice(0, 1))).then((ok) => {
      if (plate.dataset.drawn === art) setText($("#icon-note"), icon && !ok ? "Can't be found" : "");
    });
  }
  const swatch = $("#icon-color");
  swatch.hidden = !color;
  if (color) swatch.value = sixDigits(color.color);
  swatch.classList.toggle("is-unset", !(color && color.color));
  $("#icon-color-reset").hidden = !(color && color.color);
  drawSuggestions(item);
}

$("#icon-open").addEventListener("click", choose);
$("#icon-browse").addEventListener("click", choose);
$("#icon-color").addEventListener("input", (e) => setIcon(iconColor(selected().item.config.icon).paint(e.target.value)));
$("#icon-color-reset").addEventListener("click", () => setIcon(iconColor(selected().item.config.icon).paint(null)));
