/* What the server says about the dashboard: what is on it, from Homepage's files
 * and Settings > Dashboard, and how it looks (dashboard_style.py). */
import { api } from "./api.js";
import { changed } from "./store.js";

// Until it has answered.
export let config = { title: "", heading: true, target: "_blank", engine: null, layout: { groups: [] }, style: {} };

const configListeners = [];
const styleListeners = [];
export const onConfig = (fn) => configListeners.push(fn);
export const onStyle = (fn) => styleListeners.push(fn);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Looks change many times a second under a slider, so only what is dressed by
// them hears of it, and nothing is drawn again that only looks different.
function setConfig(found) {
  const { style: was, unstyled: _, chosen: __, ...before } = config;
  const { style, unstyled: ___, chosen: ____, ...now } = found;
  config = found;
  if (!same(was, style)) styleListeners.forEach((fn) => fn(style));
  if (same(before, now)) return;
  configListeners.forEach((fn) => fn());
  changed("dashboard");
}

// One change at a time, and an answer is only good if nothing has happened since
// it was asked for.
let asked = 0;
let tried = false;   // a look is on the page that the server hasn't been told of
let last = Promise.resolve();

export async function loadConfig() {
  if (tried) return;
  const mine = ++asked;
  const found = await api("/api/dashboard");
  if (mine === asked) setConfig(found);
}

// Resolves to whether it is the latest.
export function changeConfig(body) {
  const mine = ++asked;
  tried = false;
  // It may be the last thing done before leaving. Browsers only promise that for
  // something small.
  const keepalive = JSON.stringify(body).length < 15000;
  const answer = last.then(() => api("/api/dashboard", { body, keepalive }));
  last = answer.catch(() => { /* told by whoever asked */ });
  return answer.then((found) => {
    if (mine === asked) setConfig(found);
    return mine === asked;
  });
}

// See a look before it is kept.
export function tryStyle(changes) {
  asked++;
  tried = true;
  setConfig({ ...config, style: { ...config.style, ...changes } });
}

loadConfig().catch(() => { /* live.js asks again before long */ });
