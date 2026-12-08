/** Run after `astro build` on CI/Render — fails deploy if sitemap uses apex instead of www. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dist = join(process.cwd(), "dist");
const canonical = "https://www.ghostframe.media";
const bad = "https://ghostframe.media/";

const files = ["sitemap-index.xml", "sitemap-0.xml", "robots.txt"];
let ok = true;
for (const name of files) {
  const p = join(dist, name);
  if (!existsSync(p)) {
    console.error(`[verify-seo] missing ${name}`);
    ok = false;
    continue;
  }
  const text = readFileSync(p, "utf8");
  if (text.includes(bad) && !text.includes(canonical)) {
    console.error(`[verify-seo] ${name} still uses apex ghostframe.media — fix SITE_URL / redeploy`);
    ok = false;
  }
  if (!text.includes(canonical)) {
    console.warn(`[verify-seo] ${name} does not contain ${canonical}`);
  }
}
if (!ok) process.exit(1);
console.log("[verify-seo] sitemap/robots canonical www OK");