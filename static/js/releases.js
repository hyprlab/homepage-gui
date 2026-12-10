/* Settings > About: the release notes, from the changelog the app ships with. */
import { api } from "./api.js";
import { $, h, svg } from "./dom.js";

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
let drawn = false;

function inline(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    out.push(text.slice(at, m.index));
    if (m[1]) out.push(h("code", {}, m[1]));
    else if (m[2]) out.push(h("strong", {}, m[2]));
    else if (m[3]) out.push(h("em", {}, m[3]));
    else out.push(h("a", { class: "textlink", href: m[5], target: "_blank", rel: "noopener" }, m[4]));
    at = m.index + m[0].length;
  }
  return [...out, text.slice(at)];
}

// The little Markdown the changelog uses, its wrapped lines joined back up.
function blocks(text) {
  const joined = text.trim().replace(/\n(?!\s*\n|\s*[-*] |#|\s*$)\s*/g, " ");
  return joined.split("\n").map((line) => line.trim()).filter((line) => line && !/^\[[^\]]+\]:/.test(line)).map((line) => {
    const heading = line.match(/^#+\s+(.*)/);
    const bullet = line.match(/^[-*]\s+(.*)/);
    if (heading) return h("h5", {}, heading[1]);
    return bullet ? h("li", {}, inline(bullet[1])) : h("p", {}, inline(line));
  });
}

function release(part, open) {
  const [title, ...rest] = part.split("\n");
  const m = title.match(/^\[?([^\]\s]+)\]?(?:\s+\S\s+(\S+))?/);
  const date = m[2] ? new Date(`${m[2]}T12:00`).toLocaleDateString(undefined, { dateStyle: "long" }) : "";
  return h("details", { class: "release", open }, h("summary", {}, m[1], h("span", { class: "note" }, date), svg("chevron")),
    h("div", { class: "release-notes" }, blocks(rest.join("\n"))));
}

export async function drawReleases() {
  if (drawn) return;
  drawn = true;
  const list = $("#releases");
  try {
    const { markdown } = await api("/api/changelog");
    const parts = markdown.split(/^## /m).slice(1).filter((part) => !/^Unreleased/.test(part));
    list.replaceChildren(...parts.map((part, i) => release(part, i === 0)));
  } catch (err) {
    drawn = false;
    list.replaceChildren(h("p", { class: "text" }, err.message));
  }
}
