/* Where icons come from, and how each place is searched. */
import { api } from "./api.js";
import { homepageName } from "./icon-model.js";
import { listUploads } from "./uploads.js";

export const SOURCES = {
  all: { placeholder: "Search every icon", title: "Search every icon", text: "App logos, Material, Font Awesome and 200,000 more from Iconify." },
  dashboard: { placeholder: "Search app logos", browse: true, fixed: "App logos keep their own colors." },
  mdi: { placeholder: "Search Material", title: "Search Material Design Icons", text: "7,000 plain symbols, in any color you like." },
  fa: { placeholder: "Search Font Awesome", fixed: "Homepage can't color these.", title: "Search Font Awesome", text: "The free solid, regular and brand sets." },
  svg: { placeholder: "Search Iconify", title: "Search Iconify", text: "Over 200,000 icons from 150 sets, linked by their web address." },
  uploads: { placeholder: "Search your uploads", browse: true, fixed: "Uploads keep their own colors." },
};

const LOGOS = 240;
let logos = null;

// Every Dashboard Icons file name, asked for once.
export function logoFiles() {
  logos ||= api("/api/dashboard/tree").then((data) => data.svg || []);
  logos.catch(() => { logos = null; });
  return logos;
}

const has = (query) => (text) => query.toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

async function appLogos(query, limit) {
  const found = (await logoFiles()).filter(has(query));
  // plex.svg before plexamp.svg before nginx-proxy-for-plex.svg.
  const rank = (file) => (file === `${query}.svg` ? 0 : file.startsWith(query) ? 1 : 2);
  if (query) found.sort((a, b) => rank(a) - rank(b));
  return {
    total: found.length,
    icons: found.slice(0, limit).map((file) => ({ value: file, label: file.replace(/\.svg$/, ""), from: "App logo" })),
  };
}

async function iconify(query, prefix, limit = 120) {
  const params = new URLSearchParams({ query, limit, ...(prefix && { prefix }) });
  const { icons = [] } = await api(`/api/iconify/search?${params}`);
  return icons.map((full) => {
    const [set, name] = full.split(":");
    return { ...homepageName(set, name), label: name };
  });
}

// Yields { icons, done, note } as the answers come in.
export async function* search(source, query) {
  if (source === "uploads") {
    const files = (await listUploads()).filter((file) => has(query)(file.name));
    yield { done: true, icons: files.map((file) => ({ value: file.ref, label: file.name, upload: file.name })) };
  } else if (source === "dashboard") {
    const { icons, total } = await appLogos(query, LOGOS);
    yield { done: true, icons, note: total > icons.length ? `${icons.length} of ${total.toLocaleString()}. Type to narrow them down.` : "" };
  } else if (source === "all") {
    const rest = iconify(query);
    rest.catch(() => {});   // reported below, once the logos are up
    const { icons } = await appLogos(query, 24).catch(() => ({ icons: [] }));
    yield { done: false, icons };
    yield { done: true, icons: [...icons, ...(await rest)] };
  } else if (source === "fa") {
    const sets = ["fa6-solid", "fa6-regular", "fa6-brands"].map((set) => iconify(query, set, 48));
    yield { done: true, icons: (await Promise.all(sets)).flat() };
  } else {
    yield { done: true, icons: await iconify(query, source === "mdi" ? "mdi" : "") };
  }
}
