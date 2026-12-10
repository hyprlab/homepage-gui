/* Homepage's icon names: what each one points at, and which take a color.
 *
 *   plex.svg            Dashboard Icons            /icons/mine.png  an upload
 *   mdi-wifi-#4488cc    Material, colored          sh-plex          selfh.st
 *   si-github           Simple Icons               fas-house        Font Awesome
 *   https://...         any picture
 */
const ICONIFY = "https://api.iconify.design";
const CDN = "https://cdn.jsdelivr.net/gh";
const FA = { fa: "solid", fas: "solid", fad: "solid", far: "regular", fal: "regular", fab: "brands" };
const FA_SHORT = { solid: "fas", regular: "far", brands: "fab" };
const ICONIFY_URL = /^https?:\/\/api\.iconify\.design\/([a-z0-9-]+)\/([a-z0-9._-]+)\.svg(?:\?([^#]*))?$/i;
const COLORED = /^(.*)-(#[0-9a-f]{3,8})$/i;

const glyph = (prefix, name, color = null) => ({ prefix: prefix.toLowerCase(), name: name.toLowerCase(), color });
const picture = (url) => ({ url });

function splitColor(name) {
  const m = name.match(COLORED);
  return m ? [m[1], m[2]] : [name, null];
}
function queryColor(query) {
  const value = new URLSearchParams(query || "").get("color");
  return value && (value.startsWith("#") ? value : `#${value}`);
}

// The first that matches wins.
const RULES = [
  [ICONIFY_URL, (m) => glyph(m[1], m[2], queryColor(m[3]))],
  [/^(?:https?:\/)?\/.*/i, (m) => picture(m[0])],
  [/^.+\.(svg|png|webp)$/i, (m) => picture(`${CDN}/homarr-labs/dashboard-icons/${m[1].toLowerCase()}/${m[0]}`)],
  [/^mdi-(.+)$/i, (m) => glyph("mdi", ...splitColor(m[1]))],
  [/^si-(.+)$/i, (m) => glyph("simple-icons", ...splitColor(m[1]))],
  [/^sh-(.+)$/i, (m) => picture(`${CDN}/selfhst/icons/svg/${splitColor(m[1])[0]}.svg`)],
  [/^(fas|far|fab|fal|fad|fa)-(.+)$/i, (m) => glyph(`fa6-${FA[m[1].toLowerCase()]}`, m[2])],
  [/^([a-z0-9-]+):([a-z0-9._-]+)$/i, (m) => glyph(m[1], m[2])],
];

// -> { url } for a picture, { prefix, name, color } for an Iconify glyph, or null.
export function resolveIcon(icon) {
  const value = String(icon ?? "").trim();
  for (const [pattern, make] of RULES) {
    const m = value.match(pattern);
    if (m) return make(m);
  }
  return null;
}

// -> { color, paint(hex or null) } for an icon Homepage can recolor, or null.
export function iconColor(icon) {
  const value = String(icon ?? "").trim();
  const url = value.match(ICONIFY_URL);
  if (url) {
    const base = value.split("?")[0];
    return { color: queryColor(url[3]), paint: (hex) => (hex ? `${base}?color=${encodeURIComponent(hex)}` : base) };
  }
  if (!/^(mdi|si|sh)-./i.test(value)) return null;
  const [base, color] = splitColor(value);
  return { color, paint: (hex) => (hex ? `${base}-${hex}` : base) };
}

// A color input takes #rrggbb and nothing else.
export function sixDigits(color) {
  let hex = String(color || "").replace("#", "").toLowerCase();
  if (hex.length < 6) hex = [...hex.slice(0, 3)].map((c) => c + c).join("");
  return /^[0-9a-f]{6}/.test(hex) ? `#${hex.slice(0, 6)}` : "#888888";
}

// The shortest name Homepage knows an Iconify glyph by, and where it is from.
export function homepageName(prefix, name) {
  if (prefix === "mdi") return { value: `mdi-${name}`, from: "Material" };
  if (prefix === "simple-icons") return { value: `si-${name}`, from: "Simple Icons" };
  if (prefix.startsWith("fa6-")) return { value: `${FA_SHORT[prefix.slice(4)]}-${name}`, from: "Font Awesome" };
  return { value: `${ICONIFY}/${prefix}/${name}.svg`, from: prefix };
}
