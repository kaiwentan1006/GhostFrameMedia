# GhostFrame landing (SEO)

Static marketing site for **GhostFrame**, built with [**Astro 5**](https://astro.build/) and Tailwind: static HTML, minimal JavaScript, semantic structure.

Deployment, `SITE_URL`, the installer and Search Console are covered in **[DEPLOY.md](DEPLOY.md)**. That file is the reference for anything deploy-related.

## Local development

```bash
npm ci
npm run dev        # http://localhost:4321
```

## Production build

```bash
# Copy .env.example → .env and set SITE_URL to your live origin (www or apex).
npm run build      # astro build + scripts/verify-seo-build.mjs
npm run preview
```

Output: `dist/`. Without `SITE_URL`, a local build uses `http://localhost:4321` and skips the SEO check. On Render/CI a missing `SITE_URL` fails the build.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server |
| `npm run build` | Static build, then SEO verification |
| `npm run check` | `astro check` (types + templates) |
| `npm run assets` | Regenerates `public/og/*.png`, icons and `favicon.svg` (needs `sharp`). Run after adding a page or changing an `ogTitle`, then commit the PNGs. |

## Visitor analytics

`server/` is the small Express admin API and dashboard (`ghostframe-admin-api`). It receives page/view and download beacons from `BaseLayout.astro` and anonymous install/launch/activity events from the desktop app. It stores them in Turso (or a local SQLite file) and shows them at `https://ghostframe-media.onrender.com/ghostframemedia-admin` while the static site stays on `https://www.ghostframe.media`. Setup and deploy notes: `server/README.md` and `DEPLOY.md`.

## Where things live

```text
render.yaml                    # Render Blueprint (repo root = this folder)
astro.config.mjs               # site URL, sitemap (lastmod/priority from pages.mjs)
.github/workflows/             # redeploy the site when a GitHub Release is published
server/                        # ghostframe-admin-api: tracking endpoints + admin dashboard
scripts/
  generate-assets.mjs          # OG images + icons
  verify-seo-build.mjs         # post-build SEO checks
src/
  data/pages.mjs               # per-page title, H1, description, updated date, OG slug (single source of truth)
  data/*.ts                    # tiers, features, FAQs, watermark phases, nav, contact
  data/brand.mjs               # logo mark (SVG), shared by header, favicon, icons, OG
  config/release.ts            # latest GitHub Release at build time (version, size, SHA-256); fallback in data/release-fallback.json
  config/admin-api.ts          # visitor-tracker / admin API origin (PUBLIC_ADMIN_API_URL; default https://ghostframe-media.onrender.com)
  config/analytics.ts          # Google Tag Manager container id (PUBLIC_GTM_ID)
  pages/download/windows/      # download hand-off: buttons link here, never to the installer URL
  pages/releases/manifest.json.ts  # generated manifest for the desktop app's update check
  layouts/BaseLayout.astro     # <head>: meta, OG/Twitter, JSON-LD graph
  layouts/PageLayout.astro     # guide/policy page shell: breadcrumbs, TOC, related links, CTA
  components/                  # sections and widgets
  pages/                       # one folder per URL
```

## Pages

| URL | Intent |
|-----|--------|
| `/` | Brand + overview, hub links |
| `/download/` | Installer, checksum, requirements (`SoftwareApplication` schema) |
| `/how-it-works/` | Pipeline / methodology |
| `/features/` | Capability list |
| `/tiers/` | Six tiers compared |
| `/watermarks/` | Invisible watermarks, phases A–E |
| `/ai-detector-bypass/` | ONNX ensembles, proxies, scanner consensus |
| `/windows-desktop/` | Desktop app + auto-update |
| `/gpu-colab/` | GPU tiers on Colab |
| `/faq/` | Extended FAQ + `FAQPage` schema |
| `/glossary/` | Terms |
| `/contact/` | Contact channels |
| `/responsible-use/` | Use policy |
| `/privacy/` | Privacy |

Each page has a unique title and description, canonical URL, OG image and JSON-LD. `verify-seo-build.mjs` checks every page in `pages.mjs` for these, plus sitemap presence, exactly one `<h1>` and no duplicate titles or descriptions.
