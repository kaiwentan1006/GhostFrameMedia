// GhostFrame brand mark — single source for the header/footer logo, favicon.svg, PNG icons and OG images.
//
// Concept: a ghost inside a camera viewfinder. The ghost is the "invisible" signal; the frame is the image.
// Drawn on a 32×32 grid with flat fills only (no gradients/ids), so it can be inlined many times per page.
//
//   full    — ghost + viewfinder brackets. Use at ≥ 28 CSS px (header, footer, app icons, OG).
//   compact — larger ghost, no brackets. Use at ≤ 32 px (browser favicon) where brackets turn to mush.

export const brand = {
  name: "GhostFrame",
  colors: {
    tile: "#111316",
    tileStroke: "#2a2f37",
    ghost: "#eef1f4",
    eye: "#111316",
    accent: "#3db896",
  },
};

const c = brand.colors;
const n = (v) => +v.toFixed(3);

const tile = (rx = 7.5) =>
  `<rect x="0.3" y="0.3" width="31.4" height="31.4" rx="${rx}" fill="${c.tile}" stroke="${c.tileStroke}" stroke-width="0.6"/>`;

/** Ghost silhouette: semicircular head, straight sides, three rounded feet. */
const ghost = ({ cx, top, r, bottom }) => {
  const left = cx - r;
  const right = cx + r;
  const headY = top + r;
  const foot = n((2 * r) / 3); // three feet across the body width
  const fr = n(foot / 2);
  return `<path d="M${left} ${headY}A${r} ${r} 0 0 1 ${right} ${headY}V${bottom}` +
    `a${fr} ${fr} 0 0 1 ${-foot} 0a${fr} ${fr} 0 0 1 ${-foot} 0a${fr} ${fr} 0 0 1 ${-foot} 0Z" fill="${c.ghost}"/>`;
};

const eyes = ({ cx, y, gap, rx, ry }) =>
  `<ellipse cx="${cx - gap}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c.eye}"/>` +
  `<ellipse cx="${cx + gap}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c.eye}"/>`;

/** Rounded viewfinder corners. */
const brackets = () =>
  `<path d="M5.75 10V7.25a1.5 1.5 0 0 1 1.5-1.5H10M22 5.75h2.75a1.5 1.5 0 0 1 1.5 1.5V10` +
  `M26.25 22v2.75a1.5 1.5 0 0 1-1.5 1.5H22M10 26.25H7.25a1.5 1.5 0 0 1-1.5-1.5V22" ` +
  `stroke="${c.accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

/** Inner markup (32×32 coordinate space) for each variant. */
export const markBody = {
  full:
    tile() +
    brackets() +
    ghost({ cx: 16, top: 8, r: 5.75, bottom: 21.75 }) +
    eyes({ cx: 16, y: 14.1, gap: 2.35, rx: 1, ry: 1.4 }),
  compact:
    tile(7) +
    ghost({ cx: 16, top: 5.5, r: 8, bottom: 22.5 }) +
    eyes({ cx: 16, y: 13.4, gap: 3.1, rx: 1.45, ry: 1.95 }),
};

/** Standalone SVG document. */
export function markSvg(variant = "full", size = 32) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none">${markBody[variant]}</svg>`;
}

/** Mark placed inside a larger SVG (e.g. OG image) at (x, y) with pixel size s. */
export function markGroup(x, y, s, variant = "full") {
  return `<g transform="translate(${x} ${y}) scale(${s / 32})">${markBody[variant]}</g>`;
}
