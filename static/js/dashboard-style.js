/* Dressing the dashboard: its options (dashboard_style.py) become attributes and
 * custom properties, and dashboard.css does the rest. The sidebar, the windows and
 * the panels keep the app's own look, so they can be read whatever is chosen. */
import { config } from "./dashboard-config.js";
import { $, h } from "./dom.js";
import { tokensOf } from "./palettes.js";
import { app } from "./store.js";

const main = $("#main");
const view = $("#dashboard");
const backdrop = $("#dash-backdrop");
const root = document.documentElement;
const own = document.head.appendChild(h("style"));
const theirs = document.head.appendChild(h("link", { rel: "stylesheet" }));
let worn = [];   // the properties set last time

const mix = (color, percent, other = "transparent") => `color-mix(in srgb, ${color} ${percent}%, ${other})`;

// How light a color looks, 0 to 1.
function lightness(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r ** 2.2 + 0.7152 * g ** 2.2 + 0.0722 * b ** 2.2;
}

// Words have to stay readable on a page of any color, so that decides first.
function isDark({ page, theme }) {
  if (page) return lightness(page) < 0.2;
  return theme === "auto" ? root.dataset.theme === "dark" : theme === "dark";
}

// The colors picked one by one, and the shades that follow from them.
const picked = ({ page, text, accent }, dark) => ({
  ...(page && { "--bg": page, "--surface": mix(page, 88, dark ? "#fff" : "#000") }),
  ...(text && { "--ink": text, "--muted": mix(text, 78, "var(--bg)"), "--faint": mix(text, 66, "var(--bg)") }),
  ...(accent && { "--accent": accent, "--bar": accent }),
});

function colorsOf(style, dark) {
  const found = { ...(style.color && tokensOf(style.color, dark)), ...picked(style, dark) };
  if (!Object.keys(found).length) return found;
  const accent = found["--accent"];
  return {
    "--line": mix("var(--ink)", 14), "--line-strong": mix("var(--ink)", 24), ...found,
    ...(accent && { "--accent-ink": lightness(accent) > 0.3 ? "#141414" : "#ffffff" }),
  };
}

// 0 to 100, from none to floating.
function shadowOf(amount, dark) {
  if (!amount) return "none";
  const depth = (amount / 100) * (dark ? 0.75 : 0.32);
  return `0 1px 2px rgb(0 0 0 / ${(depth * 0.6).toFixed(3)}), 0 ${Math.round(2 + amount / 8)}px ${Math.round(6 + amount / 2.6)}px rgb(0 0 0 / ${depth.toFixed(3)})`;
}

function measuresOf(style, dark) {
  return {
    "--across": style.across,
    "--gap": `${style.gap}px`,
    "--tile-gap": `${style.tileGap}px`,
    "--tile-w": `${style.tileWidth}px`,
    "--icon": `${style.iconSize}px`,
    "--text": style.textSize / 100,
    "--corner": `${style.radius}px`,
    "--lift": shadowOf(style.shadow, dark),
    // On a section's card there is less to float over, and glass casts little.
    "--card-lift": shadowOf(Math.round(style.shadow * (style.groups ? 0.4 : 1) * (style.cardOpacity / 100)), dark),
    "--card": mix(style.card || "var(--surface)", style.cardOpacity),
    "--group": mix(style.group || "var(--surface)", style.groupOpacity),
    // Over one color or a glow it would change nothing, and it is dear to draw.
    "--frost": style.blur && style.backdrop === "picture" ? `blur(${style.blur}px)` : "none",
    "--picture": style.image ? `url(${JSON.stringify(style.image)})` : "none",
    "--picture-opacity": style.imageOpacity / 100,
    "--picture-filter": `blur(${style.imageBlur}px) brightness(${style.imageBrightness}%) saturate(${style.imageSaturate}%)`,
  };
}

const ATTRIBUTES = ["items", "bookmarks", "status", "head", "headings", "font"];
const CLASSES = ["groups", "outline", "descriptions", "plates", "wide", "equal"];

function setSheets(style) {
  own.textContent = app.dashboard ? style.css : "";
  const href = app.dashboard && style.homepageCss && config.customCss ? `/api/dashboard/custom.css?v=${config.customCss}` : "";
  if ((theirs.getAttribute("href") || "") === href) return;
  if (href) theirs.setAttribute("href", href); else theirs.removeAttribute("href");
}

// Put it on; off the dashboard, take it off again.
export function wear(style) {
  worn.forEach((name) => main.style.removeProperty(name));
  worn = [];
  delete main.dataset.tone;
  delete main.dataset.backdrop;
  if (!style.items) return;   // the server hasn't said yet
  setSheets(style);
  if (!app.dashboard) return;
  const dark = isDark(style);
  main.dataset.tone = dark ? "dark" : "light";
  main.dataset.backdrop = style.backdrop;
  const properties = { ...colorsOf(style, dark), ...measuresOf(style, dark) };
  worn = Object.keys(properties);
  worn.forEach((name) => main.style.setProperty(name, properties[name]));
  ATTRIBUTES.forEach((key) => { view.dataset[key] = style[key]; });
  CLASSES.forEach((key) => view.classList.toggle(`has-${key}`, style[key]));
  backdrop.dataset.kind = style.backdrop;
}

// The dashboard may follow the app's theme.
new MutationObserver(() => wear(config.style)).observe(root, { attributeFilter: ["data-theme"] });
