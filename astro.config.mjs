import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";
import { pages } from "./src/data/pages.mjs";

function resolveSiteUrl() {
  const fromEnv = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  return "http://localhost:4321";
}

const site = resolveSiteUrl();
const byPath = new Map(pages.map((p) => [p.path, p]));

/** @type {import('astro').AstroUserConfig} */
export default defineConfig({
  site,
  output: "static",
  trailingSlash: "always",
  compressHTML: true,
  build: {
    inlineStylesheets: "auto",
  },
  integrations: [
    tailwind({ applyBaseStyles: false }),
    sitemap({
      filter: (page) => !page.includes("/404"),
      serialize(item) {
        const meta = byPath.get(new URL(item.url).pathname);
        if (meta) {
          item.lastmod = new Date(`${meta.updated}T00:00:00Z`).toISOString();
          item.priority = meta.priority;
          item.changefreq = meta.changefreq;
        }
        return item;
      },
    }),
  ],
});
