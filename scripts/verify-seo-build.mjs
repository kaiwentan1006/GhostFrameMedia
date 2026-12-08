import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const origin = process.env.SITE_URL?.trim().replace(/\/$/, "");
if (!origin) {
  console.log("[verify-seo] SITE_URL unset — skip (local dev)");
  process.exit(0);
}

const dist = join(process.cwd(), "dist");
const checks = ["sitemap-index.xml", "sitemap-0.xml", "robots.txt"];
let failed = false;

for (const name of checks) {
  const path = join(dist, name);
  if (!existsSync(path)) {
    console.error(`[verify-seo] missing dist/${name}`);
    failed = true;
    continue;
  }
  const text = readFileSync(path, "utf8");
  if (!text.includes(origin)) {
    console.error(
      `[verify-seo] ${name} does not contain SITE_URL origin ${origin} — rebuild with matching Render env`,
    );
    failed = true;
  }
}

const sitemapPath = join(dist, "sitemap-0.xml");
if (existsSync(sitemapPath)) {
  const locCount = (readFileSync(sitemapPath, "utf8").match(/<loc>/g) || []).length;
  const minPages = 10;
  if (locCount < minPages) {
    console.error(`[verify-seo] expected at least ${minPages} <loc> entries, found ${locCount}`);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log(`[verify-seo] OK — artifacts use SITE_URL ${origin}`);