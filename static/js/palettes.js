/* Homepage's colors by name. They are Tailwind's (MIT license): the shades
 * 50, 100, 200, 300, 400, 500, 600, 800 and 900 of each. */
const SHADES = {
  slate: "f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 1e293b 0f172a",
  gray: "f9fafb f3f4f6 e5e7eb d1d5db 9ca3af 6b7280 4b5563 1f2937 111827",
  zinc: "fafafa f4f4f5 e4e4e7 d4d4d8 a1a1aa 71717a 52525b 27272a 18181b",
  neutral: "fafafa f5f5f5 e5e5e5 d4d4d4 a3a3a3 737373 525252 262626 171717",
  stone: "fafaf9 f5f5f4 e7e5e4 d6d3d1 a8a29e 78716c 57534e 292524 1c1917",
  red: "fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 991b1b 7f1d1d",
  amber: "fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 92400e 78350f",
  yellow: "fefce8 fef9c3 fef08a fde047 facc15 eab308 ca8a04 854d0e 713f12",
  lime: "f7fee7 ecfccb d9f99d bef264 a3e635 84cc16 65a30d 3f6212 365314",
  green: "f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 166534 14532d",
  emerald: "ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 059669 065f46 064e3b",
  teal: "f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 115e59 134e4a",
  cyan: "ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 155e75 164e63",
  sky: "f0f9ff e0f2fe bae6fd 7dd3fc 38bdf8 0ea5e9 0284c7 075985 0c4a6e",
  blue: "eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1e40af 1e3a8a",
  indigo: "eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 3730a3 312e81",
  violet: "f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 5b21b6 4c1d95",
  purple: "faf5ff f3e8ff e9d5ff d8b4fe c084fc a855f7 9333ea 6b21a8 581c87",
  fuchsia: "fdf4ff fae8ff f5d0fe f0abfc e879f9 d946ef c026d3 86198f 701a75",
  pink: "fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 9d174d 831843",
  rose: "fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 9f1239 881337",
  white: "ffffff f5f5f5 e5e5e5 d4d4d4 a3a3a3 525252 525252 262626 171717",
};

export const PALETTES = Object.fromEntries(Object.entries(SHADES).map(([name, shades]) => [name, shades.split(" ").map((hex) => `#${hex}`)]));

// Greys are dark enough as they are. A hue at that strength shouts behind
// everything on it, so it only tints.
const GREYS = ["slate", "gray", "zinc", "neutral", "stone", "white"];
const tint = (color, percent, other) => `color-mix(in srgb, ${color} ${percent}%, ${other})`;

// What the page's own tokens become (tokens.css), light and dark.
export function tokensOf(name, dark) {
  const [p50, p100, p200, p300, p400, p500, p600, p800, p900] = PALETTES[name];
  if (!dark) {
    return {
      "--bg": p50, "--surface": "#ffffff", "--ink": tint(p900, 38, "#141414"), "--muted": tint(p800, 34, "#4c4c4c"), "--faint": tint(p800, 30, "#646464"),
      "--accent": p500, "--bar": p500, "--plate": tint(p200, 55, p50),
    };
  }
  const grey = GREYS.includes(name);
  const surface = grey ? p800 : tint(p800, 42, "#1b1b20");
  return {
    "--bg": grey ? p900 : tint(p900, 40, "#0f0f13"), "--surface": surface, "--ink": tint(p100, 70, "#f4f4f6"),
    "--muted": tint(p300, 45, "#cacace"), "--faint": tint(p300, 34, "#a0a0a8"), "--accent": p400, "--bar": p400, "--plate": tint(p100, 13, surface),
  };
}
