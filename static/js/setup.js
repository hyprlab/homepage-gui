/* The first run: an account, then the file. */
import { api } from "./api.js";
import { $, $$, h, setText } from "./dom.js";
import { Finder } from "./finder.js";

const STEPS = ["account", "file", "done"];
const account = $('[data-step="account"]');
const file = $('[data-step="file"]');

function show(step) {
  const at = STEPS.indexOf(step);
  $$(".step").forEach((el) => { el.hidden = el.dataset.step !== step; });
  $$("#step-at i").forEach((el, i) => el.classList.toggle("is-done", i <= at));
  $("#step-at").setAttribute("aria-label", `Step ${at + 1} of ${STEPS.length}`);
}

async function submit(form, run) {
  const button = $("button:not([type])", form);
  button.disabled = true;
  try { await run(); } finally { button.disabled = false; }
}

function wrongWith({ username, password, confirm }) {
  if (!username || /\s/.test(username)) return "Pick a username with no spaces.";
  if (password.length < 8) return "The password needs at least 8 characters.";
  return password === confirm ? "" : "The two passwords are different.";
}

// Looking through every mounted folder takes a moment, so it starts now, while
// the account is being typed in.
const finder = new Finder($("#finder"), "/setup/detect");
finder.look();

account.addEventListener("submit", (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(account));
  body.username = body.username.trim();
  const error = $(".error", account);
  setText(error, wrongWith(body));
  if (error.textContent) return;
  submit(account, () => api("/setup", { body }).then(() => show("file")).catch((err) => setText(error, err.message)));
});

function finish(state) {
  const line = (label, path, exists, writable) => h("div", {}, h("dt", {}, label), h("dd", { class: "path" }, path),
    h("dd", { class: writable ? "note" : "error" }, !writable ? "This container isn't allowed to write there. Check the folder's permissions."
      : exists ? "Found." : "Not there yet. The first save starts it."));
  $("#done-list").replaceChildren(
    line("Services", state.services_path, state.exists, state.writable),
    line("Bookmarks", state.bookmarks_path, state.bookmarks_exists, state.bookmarks_writable));
  show("done");
}

file.addEventListener("submit", (e) => {
  e.preventDefault();
  submit(file, async () => {
    const state = await finder.use();
    if (state) finish(state);
  });
});

show("account");
