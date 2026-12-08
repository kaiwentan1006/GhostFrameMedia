import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";

function resolveSiteUrl() {
  const fromEnv = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  return "http://localhost:4321";
}

const site = resolveSiteUrl();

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
      serialize(item) {
        if (item.url.endsWith("/")) {
          item.priority = 1.0;
          item.changefreq = "weekly";
        } else if (
          item.url.includes("/faq/") ||
          item.url.includes("/tiers/") ||
          item.url.includes("/watermarks/")
        ) {
          item.priority = 0.9;
          item.changefreq = "monthly";
        } else {
          item.priority = 0.85;
          item.changefreq = "monthly";
        }
        return item;
      },
    }),
  ],
});