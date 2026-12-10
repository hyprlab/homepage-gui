/* Headings side by side start level, and so does what is under them, however many
 * lines each takes. A shared grid row would do it too, but it makes the sections
 * equally tall, and a card around one may be its own height. */
import { $$ } from "./dom.js";

const heads = () => $$("#dash-groups .dash-name");

// The room goes below a short one: its own size stays, so this can be asked again
// at any time and finds the same.
export function level() {
  const found = heads().map((el) => ({ el, row: el.parentElement.offsetTop, height: el.getBoundingClientRect().height }));
  const tallest = new Map();
  found.forEach(({ row, height }) => tallest.set(row, Math.max(height, tallest.get(row) || 0)));
  found.forEach(({ el, row, height }) => { el.style.marginBottom = `${tallest.get(row) - height}px`; });
}

// They wrap differently when the window, the font or the look changes.
const sizes = new ResizeObserver(level);
export function keepLevel() {
  sizes.disconnect();
  heads().forEach((el) => sizes.observe(el));
}
