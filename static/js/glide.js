/* Going smoothly from one arrangement of the page to another.
 *
 * The new one is laid out once, at the start. What moves after that is only
 * drawn somewhere else on its way there, which costs nothing however many
 * services there are; laying the board out again for every frame stutters. */
import { $, $$ } from "./dom.js";
import { level } from "./level.js";

const main = $("#main");
const still = window.matchMedia("(prefers-reduced-motion: reduce)");
const TIMING = { duration: 280, easing: "cubic-bezier(.2, .8, .3, 1)" };

const parts = () => [...$$(".inspector"), ...$(".topbar").children, ...$$(".group, .dash-head, .dash-group", main)];
const inView = (box) => box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;

// Where each part that can move is drawn now.
const places = () => new Map(parts().map((el) => [el, el.getBoundingClientRect()]).filter(([, box]) => inView(box)));

// Straight to its place; or, for one that wraps to another row, a fade, since
// flying across the rest would only distract.
function keyframes(was, now) {
  const x = was ? was.left - now.left : 0;
  const y = was ? was.top - now.top : 0;
  if (!was || (Math.abs(x) > 1 && Math.abs(y) > 1)) return { opacity: [0, 1] };
  return Math.abs(x) + Math.abs(y) < 1 ? null : { transform: [`translate(${x}px, ${y}px)`, "none"] };
}

// Make the change, keeping one element at the height it was: in view, if it was
// partly under the bar, or if `show` says so. Resolves when all have arrived.
let gliding = 0;
export function glide(change, held, { show = false } = {}) {
  const turn = ++gliding;
  document.documentElement.classList.add("is-gliding");
  const before = places();
  const was = held && held.getBoundingClientRect();
  change();
  level();
  // Whatever was still moving, here or under Sortable, goes on from where it is.
  parts().forEach((el) => el.getAnimations().forEach((move) => move.cancel()));
  if (was && held.isConnected && (show || inView(was))) {
    const top = Math.min(Math.max(was.top, $(".topbar").offsetHeight + 4), window.innerHeight - 60);
    main.scrollBy(0, held.getBoundingClientRect().top - top);
  }
  const moves = still.matches ? [] : [...places()].map(([el, now]) => [el, keyframes(before.get(el), now)])
    .filter(([, frames]) => frames).map(([el, frames]) => el.animate(frames, TIMING));
  return Promise.allSettled(moves.map((move) => move.finished)).then(() => {
    if (turn === gliding) document.documentElement.classList.remove("is-gliding");
  });
}
