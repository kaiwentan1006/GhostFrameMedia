// Generates PNG assets that social platforms and browsers require (they don't accept SVG):
//   public/og/<slug>.png   1200×630 Open Graph image per page (from src/data/pages.mjs)
//   public/icon-512.png, public/icon-192.png, public/apple-touch-icon.png, public/favicon-32.png
//
// Run after changing page titles:  npm run assets   — then commit the PNGs.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { pages } from "../src/data/pages.mjs";

const root = process.cwd();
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

const mark = (x, y, s) => `
  <g transform="translate(${x} ${y}) scale(${s / 32})">
    <rect x="0.5" y="0.5" width="31" height="31" rx="7" fill="#111316" stroke="#2f343c"/>
    <path d="M9 13V9h4M23 13V9h-4M9 19v4h4M23 19v4h-4" stroke="#3db896" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <rect x="14.5" y="14.5" width="3" height="3" rx="0.5" fill="#e8eaed"/>
  </g>`;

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
  <text x="80" y="560" fill="#6f7681" font-family="Consolas, Menlo, monospace" font-size="24">ghostframe.media${esc(path === "/" ? "" : path)}</text>
  <text x="1120" y="560" text-anchor="end" fill="#5fcca9" font-family="Consolas, Menlo, monospace" font-size="24">Windows 10 / 11</text>
</svg>`;
}

for (const p of pages) {
  await sharp(Buffer.from(ogSvg(p.ogTitle, p.path))).png({ compressionLevel: 9 }).toFile(join(outOg, `${p.og}.png`));
}

const iconSvg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${mark(0, 0, size)}</svg>`;
for (const [name, size] of [
  ["icon-512.png", 512],
  ["icon-192.png", 192],
  ["apple-touch-icon.png", 180],
  ["favicon-32.png", 32],
]) {
  await sharp(Buffer.from(iconSvg(size))).png().toFile(join(root, "public", name));
}

console.log(`[assets] wrote ${pages.length} OG images + 4 icons`);
