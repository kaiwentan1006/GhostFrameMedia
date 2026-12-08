import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";

/** Production canonical — www must match Search Console and browser URL. */
const CANONICAL_SITE = "https://www.ghostframe.media";

function resolveSiteUrl() {
  const raw = process.env.SITE_URL?.replace(/\/$/, "");
  if (!raw) return CANONICAL_SITE;
  // Render often has apex only; apex sitemap breaks www GSC ("Couldn't fetch").
  if (
    raw === "https://ghostframe.media" ||
    raw === "http://ghostframe.media" ||
    raw === "https://www.ghostframe.media/"
  ) {
    return CANONICAL_SITE;
  }
  return raw;
}

const site = resolveSiteUrl();
if (site !== process.env.SITE_URL?.replace(/\/$/, "")) {
  console.log(`[ghostframe] astro site=${site} (normalized from SITE_URL)`);
}

/** @type {import('astro').AstroUserConfig} */
export default defineConfig({
  site,
  output: "static",
  compressHTML: true,
  build: {
    inlineStylesheets: "auto",
  },
  integrations: [
    tailwind({ applyBaseStyles: false }),
    sitemap({
      filter: (page) => !page.includes("/404"),
    }),
  ],
});