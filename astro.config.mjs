import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";

const site =
  process.env.SITE_URL?.replace(/\/$/, "") || "https://ghostframe.media";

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