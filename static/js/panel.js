/* The panels beside the page, one at a time: a service's, and the dashboard's
 * looks. */
import { $ } from "./dom.js";
import { glide } from "./glide.js";

const shell = $("#shell");
let slides = 0;

// The page is another width with a panel beside it, and its sections reflow:
// `held` keeps its place, so what was clicked stays where the pointer is.
export function slidePanel(panel, open, held) {
  if (panel.inert === !open) return;
  const slide = ++slides;
  glide(() => {
    panel.inert = !open;
    panel.classList.toggle("is-open", open);
    panel.classList.add("is-sliding");
    shell.classList.toggle("has-panel", !!$(".inspector.is-open"));
    shell.classList.add("is-sliding");
  }, held).then(() => {
    if (slide !== slides) return;
    shell.classList.remove("is-sliding");
    document.querySelectorAll(".inspector.is-sliding").forEach((el) => el.classList.remove("is-sliding"));
  });
}
