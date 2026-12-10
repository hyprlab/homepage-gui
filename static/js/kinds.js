/* What differs between the two files: their URLs, their fields, their words. */

export const KINDS = {
  services: {
    file: "services.yaml",
    items: "services",
    item: "service",
    group: "section",
    groups: "sections",
    fields: ["icon", "href", "description", "ping"],
    url: "/api/config",
    base: "/api",
    moreTitle: "Widget and other settings",
    moreHint: "Anything else Homepage accepts for a service, as YAML: widget, server, container, siteMonitor.",
    morePlaceholder: "widget:\n  type: plex\n  url: http://plex.lan:32400\n  key: your-token",
  },
  bookmarks: {
    file: "bookmarks.yaml",
    items: "bookmarks",
    item: "bookmark",
    group: "category",
    groups: "categories",
    fields: ["abbr", "icon", "href", "description"],
    url: "/api/bookmarks",
    base: "/api/bookmarks",
    moreTitle: "Other settings",
    moreHint: "Anything else Homepage accepts for a bookmark, as YAML.",
    morePlaceholder: "target: _self",
  },
};

export const capital = (word) => word[0].toUpperCase() + word.slice(1);

// An entry holding a list is a group inside a group. Homepage draws it; the
// fields here would break it.
export const isNested = (item) => Array.isArray(item.config);
export const isPlain = (item) => !!item.config && typeof item.config === "object" && !isNested(item);

export function hostOf(href) {
  try { return new URL(href).hostname; } catch { return ""; }
}
