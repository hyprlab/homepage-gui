/* Looks to start from. Each says only where it differs from the plain one; the
 * little pictures of them are in styler.css. */
export const PRESETS = [
  { name: "Plain", look: {} },
  { name: "Cards", look: { items: "cards", shadow: 18, gap: 20 } },
  { name: "Sections", look: { groups: true, shadow: 22, radius: 16, gap: 20 } },
  { name: "Tiles", look: { items: "tiles", groups: true, cardOpacity: 0, shadow: 22, radius: 18, gap: 20, iconSize: 44, tileWidth: 84, descriptions: false, status: "dot" } },
  {
    name: "Glass",
    look: {
      items: "tiles", groups: true, theme: "dark", color: "indigo", backdrop: "glow", groupOpacity: 38, cardOpacity: 26, blur: 18, outline: true,
      shadow: 30, radius: 20, gap: 20, iconSize: 44, tileWidth: 84, descriptions: false, status: "dot", head: "boxed",
    },
  },
  {
    name: "Homepage",
    look: { items: "cards", theme: "dark", color: "slate", cardOpacity: 70, shadow: 24, radius: 6, gap: 12, plates: false, head: "underlined", iconSize: 34 },
  },
];
