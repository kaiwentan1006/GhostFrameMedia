// Generates PNG assets that social platforms and browsers require (they don't accept SVG):
//   public/og/<slug>.png   1200×630 Open Graph image per page (from src/data/pages.mjs)
//   public/icon-512.png, public/icon-192.png, public/apple-touch-icon.png, public/favicon-32.png
//
// Run after changing page titles:  npm run assets   — then commit the PNGs.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { pages } from "../src/data/pages.mjs";
import { markGroup, markSvg } from "../src/data/brand.mjs";

const root = process.cwd();
// Display host on OG cards: matches the canonical origin (SITE_URL), default www.
const host = new URL(process.env.SITE_URL?.trim() || "https://www.ghostframe.media").host;
const outOg = join(root, "public", "og");
mkdirSync(outOg, { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Naive word wrap for SVG text (no layout engine). */
function wrap(text, maxChars) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars) {
      lines.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

const mark = (x, y, s) => markGroup(x, y, s, "full");

function ogSvg(title, path) {
  const lines = wrap(title, 26).slice(0, 3);
  const size = lines.length > 2 ? 64 : 72;
  const startY = 330 - ((lines.length - 1) * size * 1.1) / 2;
  const grid = Array.from({ length: 26 }, (_, i) => `<path d="M${i * 48} 0V630" stroke="#ffffff" stroke-opacity="0.035"/>`).join("") +
    Array.from({ length: 14 }, (_, i) => `<path d="M0 ${i * 48}H1200" stroke="#ffffff" stroke-opacity="0.035"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0b0c0e"/>
  ${grid}
  <rect x="0" y="0" width="1200" height="6" fill="#3db896"/>
  ${mark(80, 72, 56)}
  <text x="152" y="110" fill="#e8eaed" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="30" font-weight="600">GhostFrame</text>
  ${lines
    .map(
      (l, i) =>
        `<text x="80" y="${startY + i * size * 1.1}" fill="#e8eaed" font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="${size}" font-weight="600" letter-spacing="-1.5">${esc(l)}</text>`,
    )
    .join("\n  ")}
  <text x="80" y="560" fill="#6f7681" font-family="Consolas, Menlo, monospace" font-size="24">${esc(host)}${esc(path === "/" ? "" : path)}</text>
  <text x="1120" y="560" text-anchor="end" fill="#5fcca9" font-family="Consolas, Menlo, monospace" font-size="24">Windows 10 / 11</text>
</svg>`;
}

for (const p of pages) {
  await sharp(Buffer.from(ogSvg(p.ogTitle, p.path))).png({ compressionLevel: 9 }).toFile(join(outOg, `${p.og}.png`));
}

// Favicon SVG uses the compact mark; it's what browsers show at 16–32 px.
writeFileSync(join(root, "public", "favicon.svg"), markSvg("compact") + "\n");

for (const [name, size, variant] of [
  ["icon-512.png", 512, "full"],
  ["icon-192.png", 192, "full"],
  ["apple-touch-icon.png", 180, "full"],
  ["favicon-48.png", 48, "compact"],
  ["favicon-32.png", 32, "compact"],
]) {
  // Render at 4× then downsample for crisp anti-aliasing at small sizes.
  await sharp(Buffer.from(markSvg(variant, size * 4)), { density: 72 })
    .resize(size, size)
    .png()
    .toFile(join(root, "public", name));
}

console.log(`[assets] wrote ${pages.length} OG images + 5 icons + favicon.svg`);
