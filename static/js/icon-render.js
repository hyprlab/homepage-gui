/* Drawing an icon on its plate.
 *
 * Pictures load as images. Iconify glyphs come through this app's own cache,
 * every one asked for in the same moment in a single request: one request per
 * icon got the whole network rate limited. They are drawn inline, so they take
 * the text color and recoloring costs nothing. */
import { api } from "./api.js";
import { h } from "./dom.js";
import { resolveIcon } from "./icon-model.js";
import { toast } from "./toast.js";

const SVG = "http://www.w3.org/2000/svg";
const SEEN = 0.13;           // how much of a logo has to stand out for it to be recognized
const known = new Map();     // "prefix:name" -> entry, or null for no such icon
let waiting = new Map();     // "prefix:name" -> [resolve, ...]
let warnedAt = 0;

function loadGlyph(key) {
  if (known.has(key)) return Promise.resolve(known.get(key));
  return new Promise((resolve) => {
    if (!waiting.size) setTimeout(fetchWaiting, 20);
    waiting.set(key, [...(waiting.get(key) || []), resolve]);
  });
}

async function fetchWaiting() {
  const batch = waiting;
  waiting = new Map();
  const keys = [...batch.keys()];
  const chunks = Array.from({ length: Math.ceil(keys.length / 100) }, (_, i) => keys.slice(i * 100, i * 100 + 100));
  await Promise.all(chunks.map(async (chunk) => {
    // A failed request is not "no such icon": don't remember it as one.
    const data = await api(`/api/iconify/icons?icons=${encodeURIComponent(chunk.join(","))}`).catch(() => null);
    const sure = data && !data.rateLimited;
    if (data && data.rateLimited) warnLimited();
    chunk.forEach((key) => {
      const entry = (data && data.icons && data.icons[key]) || null;
      if (entry || sure) known.set(key, entry);
      batch.get(key).forEach((resolve) => resolve(entry));
    });
  }));
}

function warnLimited() {
  if (Date.now() - warnedAt < 60000) return;
  warnedAt = Date.now();
  toast("Iconify is limiting requests from your network. Some icons will be missing for a minute.", { error: true });
}

// Iconify's drawing, parsed as SVG rather than trusted as HTML.
function drawGlyph(entry, color) {
  const { width: w = 24, height: t = w, left: x = 0, top: y = 0 } = entry;
  const parsed = new DOMParser().parseFromString(`<svg xmlns="${SVG}" xmlns:xlink="http://www.w3.org/1999/xlink">${entry.body}</svg>`, "image/svg+xml");
  const body = document.createElementNS(SVG, "g");
  body.append(...document.importNode(parsed.documentElement, true).childNodes);
  body.querySelectorAll("*").forEach((node) => {
    if (/^(script|foreignobject)$/i.test(node.localName)) node.remove();
    [...node.attributes].forEach((a) => { if (/^on/i.test(a.name)) node.removeAttribute(a.name); });
  });
  const turns = [];
  if (entry.rotate) turns.push(`rotate(${(entry.rotate % 4) * 90} ${x + w / 2} ${y + t / 2})`);
  if (entry.hFlip) turns.push(`translate(${x * 2 + w} 0) scale(-1 1)`);
  if (entry.vFlip) turns.push(`translate(0 ${y * 2 + t}) scale(1 -1)`);
  if (turns.length) body.setAttribute("transform", turns.join(" "));
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `${x} ${y} ${w} ${t}`);
  svg.setAttribute("aria-hidden", "true");
  if (color) svg.style.color = color;
  svg.append(body);
  return svg;
}

function loadPicture(url) {
  const img = h("img", { alt: "", draggable: "false" });
  // Measuring a picture needs permission from where it lives; only ask the
  // hosts that give it, since a refusal would stop the picture loading.
  const ours = url.startsWith("/") || url.startsWith("https://cdn.jsdelivr.net/");
  if (ours) img.crossOrigin = "anonymous";
  return new Promise((resolve) => {
    img.onload = () => resolve([img, ours ? tone(img) : {}]);
    img.onerror = () => resolve([null, {}]);
    img.src = url;
  });
}

// art: "pale" or "dark" for a logo that is nearly all one or the other, and does
// better on a plate of the opposite shade. lost: hardly any of it would be seen
// with no plate at all, on a page of its own shade; a vivid color still is.
function tone(img) {
  const size = 16;
  const ctx = Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
  let light = 0;
  let solid = 0;
  let onDark = 0;
  let onLight = 0;
  try {
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      const rgb = data.subarray(i, i + 3);
      solid += alpha;
      light += alpha * (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]);
      if (Math.max(...rgb) > 110) onDark += alpha;
      if (Math.min(...rgb) < 170) onLight += alpha;
    }
  } catch {
    return {};
  }
  const average = solid ? light / solid / 255 : 0.5;
  if (average > 0.78) return { art: "pale", lost: onLight / solid < SEEN };
  return average < 0.27 ? { art: "dark", lost: onDark / solid < SEEN } : {};
}

// Draw `icon` on the plate, or a letter when there is none. What was there
// stays until the new one is ready. Resolves to whether an icon was drawn.
export async function paint(plate, icon, letter = "") {
  const turn = (plate.paintTurn = (plate.paintTurn || 0) + 1);
  const src = resolveIcon(icon);
  let art = null;
  let shade = {};
  if (src && src.url) [art, shade] = await loadPicture(src.url);
  else if (src) {
    const entry = await loadGlyph(`${src.prefix}:${src.name}`);
    art = entry && drawGlyph(entry, src.color);
  }
  if (plate.paintTurn !== turn) return false;
  plate.dataset.art = shade.art || "";
  plate.toggleAttribute("data-lost", !!shade.lost);
  plate.replaceChildren(art || h("span", { class: "letter" }, letter.trim().slice(0, 2) || "?"));
  return !!art;
}
