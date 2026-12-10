/* What moves on the dashboard by itself: the clock, the weather, how busy the
 * server is, what is up, and the files if something else changes them. It only
 * asks while the dashboard is on the screen. */
import { api } from "./api.js";
import { setStatus, showDown, tally } from "./dashboard.js";
import { config, loadConfig } from "./dashboard-config.js";
import { $, h, setChildren, setText, svg } from "./dom.js";
import { catchUp } from "./save.js";
import { app, onChange, unsaved } from "./store.js";

const row = $("#dash-stats");
const SECOND = 1000;

// ————— The figures at the top —————

const stats = new Map();
function makeStat(key) {
  const el = h(key === "down" ? "button" : "div", { class: `stat information-widget-${key.split(":")[0]}`, dataset: { stat: key } },
    h("span", { class: "stat-label" }), h("strong", {}), h("span", { class: "stat-note" }), h("span", { class: "stat-bar" }, h("i")));
  stats.set(key, el);
  return el;
}

// part: how full, 0 to 1, for a bar under it.
function setStat(key, { label = "", value, note = "", part = null, icon = "" }) {
  const el = stats.get(key) || makeStat(key);
  setText($(".stat-label", el), label);
  if (el.dataset.value !== value + icon) {
    el.dataset.value = value + icon;
    $("strong", el).replaceChildren(...[icon && svg(icon), value].filter(Boolean));
  }
  setText($(".stat-note", el), note);
  $(".stat-bar", el).hidden = part === null;
  if (part !== null) $("i", el).style.transform = `scaleX(${Math.min(1, Math.max(0, part))})`;
}

const ORDER = ["down", "cpu", "memory", "disk", "weather", "clock"];
const kindOf = (key) => key.split(":")[0];
function drawStats() {
  const wanted = { down: config.down, cpu: config.resources?.cpu, memory: config.resources?.memory, disk: config.resources, weather: config.weather, clock: config.clock };
  const keys = [...stats.keys()].filter((key) => wanted[kindOf(key)]);
  keys.sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)));
  setChildren(row, keys.map((key) => stats.get(key)));
}

const size = (bytes) => {
  const power = Math.min(4, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
  const amount = bytes / 1024 ** power;
  return `${amount.toLocaleString(undefined, { maximumFractionDigits: amount < 10 ? 1 : 0 })} ${["B", "KB", "MB", "GB", "TB"][power]}`;
};
function setRoom(key, label, { total, free }) {
  const part = total ? 1 - free / total : 0;
  setStat(key, { label, value: `${Math.round(part * 100)}%`, note: `${size(free)} free`, part });
}

function drawResources({ cpu, memory, disks }) {
  if (cpu !== undefined) setStat("cpu", { label: "CPU", value: `${Math.round(cpu)}%`, part: cpu / 100 });
  if (memory) setRoom("memory", "Memory", memory);
  [...stats.keys()].filter((key) => kindOf(key) === "disk").forEach((key) => stats.delete(key));
  disks.forEach((disk) => setRoom(`disk:${disk.path}`, disk.path === "/" ? "Disk" : disk.path, disk));
  drawStats();
}

// Pressed, it leaves only those on the page.
function drawDown() {
  const { checked, down, alone } = tally();
  if (checked) {
    setStat("down", { label: "Down", value: String(down.length), note: down.length ? `of ${checked} checked` : `All ${checked} up`, part: down.length / checked });
    const el = stats.get("down");
    el.title = down.join(", ");
    el.disabled = !down.length;
    el.classList.toggle("is-down", down.length > 0);
    el.setAttribute("aria-pressed", String(alone));
    el.onclick = () => { showDown(!alone); drawDown(); };
  } else {
    stats.delete("down");
  }
  drawStats();
}

function drawWeather({ weather: now }) {
  if (now) setStat("weather", { label: now.place.split(",")[0], value: `${now.temperature}°`, icon: now.icon, note: `${now.words}, ${now.low}° to ${now.high}°` });
  else stats.delete("weather");
  drawStats();
}

function drawClock() {
  if (!config.clock) return;
  const now = new Date();
  setStat("clock", {
    value: now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
    note: now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }),
  });
  if (!stats.get("clock").isConnected) drawStats();
}

// ————— Asking —————

const JOBS = [
  { every: 5 * SECOND, when: () => config.resources, run: () => api("/api/dashboard/resources").then(drawResources) },
  { every: 30 * SECOND, when: () => true, run: () => api("/api/dashboard/status").then(setStatus).then(drawDown) },
  { every: 60 * SECOND, when: () => true, run: () => Promise.all([loadConfig(), catchUp()]) },
  { every: 900 * SECOND, when: () => config.weather, run: () => api("/api/dashboard/weather").then(drawWeather) },
];

// Signed out: to the sign-in page and back, unless there is work to lose. Any
// other trouble may pass, so what is shown stays and the next round tries again.
function onTrouble(err) {
  if (err.status === 401 && !unsaved().length) location.reload();
}

async function start(job) {
  job.busy = true;
  job.last = Date.now();
  await job.run().catch(onTrouble);
  job.busy = false;
}

function tick() {
  if (!app.dashboard || document.hidden) return;
  drawClock();
  JOBS.filter((job) => !job.busy && job.when() && Date.now() - (job.last || 0) >= job.every).forEach(start);
}

setInterval(tick, SECOND);
document.addEventListener("visibilitychange", tick);
onChange((why) => {
  // Another place chosen, or something else to check: don't wait for the next round.
  if (why === "dashboard") JOBS.forEach((job) => { if (job.every !== 60 * SECOND) job.last = 0; });
  if (why === "saved") JOBS.find((job) => job.every === 30 * SECOND).last = 0;
  if (why === "dashboard") drawStats();
  if (why === "load" || why === "saved") drawDown();
  if (["dashboard", "saved", "load"].includes(why)) tick();
});
