// Post-build SEO checks. Runs automatically after `astro build` when SITE_URL is set.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pages } from "../src/data/pages.mjs";

const origin = process.env.SITE_URL?.trim().replace(/\/$/, "");
if (!origin) {
  console.log("[verify-seo] SITE_URL unset — skip (local dev)");
  process.exit(0);
}

const dist = join(process.cwd(), "dist");
const errors = [];
const fail = (msg) => errors.push(msg);

// 1. Sitemap + robots point at the production origin.
for (const name of ["sitemap-index.xml", "sitemap-0.xml", "robots.txt"]) {
  const path = join(dist, name);
  if (!existsSync(path)) fail(`missing dist/${name}`);
  else if (!readFileSync(path, "utf8").includes(origin)) fail(`${name} does not contain SITE_URL ${origin}`);
}

// 2. Every registered page is built, in the sitemap, and has correct head tags.
const sitemap = existsSync(join(dist, "sitemap-0.xml")) ? readFileSync(join(dist, "sitemap-0.xml"), "utf8") : "";
const titles = new Map();
const descriptions = new Map();

for (const p of pages) {
  const file = join(dist, p.path, "index.html");
  if (!existsSync(file)) {
    fail(`${p.path}: not built`);
    continue;
  }
  const html = readFileSync(file, "utf8");
  const url = origin + p.path;
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";

  if (!sitemap.includes(`<loc>${url}</loc>`)) fail(`${p.path}: missing from sitemap`);
  if (!html.includes(`<link rel="canonical" href="${url}"`)) fail(`${p.path}: canonical is not ${url}`);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) fail(`${p.path}: expected exactly one <h1>`);
  if (!title) fail(`${p.path}: missing <title>`);
  if (title.length > 70) fail(`${p.path}: title is ${title.length} chars (> 70)`);
  if (desc.length < 70 || desc.length > 165) fail(`${p.path}: description is ${desc.length} chars (want 70–165)`);
  if (!existsSync(join(process.cwd(), "public", "og", `${p.og}.png`))) fail(`${p.path}: public/og/${p.og}.png missing — run npm run assets`);
  if (!html.includes('"@context":"https://schema.org"')) fail(`${p.path}: no JSON-LD`);

  if (titles.has(title)) fail(`${p.path}: duplicate title with ${titles.get(title)}`);
  if (descriptions.has(desc)) fail(`${p.path}: duplicate description with ${descriptions.get(desc)}`);
  titles.set(title, p.path);
  descriptions.set(desc, p.path);
}

if (existsSync(join(dist, "404.html")) && !readFileSync(join(dist, "404.html"), "utf8").includes("noindex")) {
  fail("404.html should be noindex");
}

if (errors.length) {
  for (const e of errors) console.error(`[verify-seo] ${e}`);
  process.exit(1);
}
console.log(`[verify-seo] OK — ${pages.length} pages verified for ${origin}`);
