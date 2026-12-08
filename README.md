# GhostFrame landing (SEO)

Static marketing site for **GhostFrame** — built with [**Astro 5**](https://astro.build/) for maximum SEO and Core Web Vitals (minimal JavaScript, static HTML, semantic structure).

## Why Astro

- **Static HTML** by default → fast LCP, strong crawlability
- Built-in **sitemap**, canonical URLs, Open Graph, JSON-LD
- **Responsive** Tailwind layout without a heavy client framework

## Local development

```bash
cd landing
npm ci
npm run dev
```

Open `http://localhost:4321`.

## Production build

```bash
cd landing
# Copy .env.example → .env and set SITE_URL to your live origin (www or apex).
npm run build
```

Output: `landing/dist/`

Preview: `npm run preview`

## Deploy on [Render.com](https://render.com)

### Option A — Blueprint (`render.yaml`)

1. Push the repo to GitHub/GitLab.
2. In Render: **New → Blueprint**, connect the repo.
3. Render reads `landing/render.yaml` if the blueprint path includes it, or create a **Static Site** manually:

| Setting | Value |
|---------|--------|
| **Root directory** | `landing` |
| **Build command** | `npm ci && npm run build` |
| **Publish directory** | `dist` |
| **Environment** | `SITE_URL` = `https://ghostframe.media` (canonical). Render host: `ghostframe.onrender.com` |

### Option B — Dashboard only

1. **New → Static Site** → connect repository.
2. Set **Root Directory** to `landing`.
3. Build: `npm ci && npm run build`, Publish: `dist`.
4. Add env var **`SITE_URL`** before first deploy (used for `astro.config.mjs` site + sitemap + `robots.txt`).

### Custom domain (testing)

1. Render → your static site → **Settings → Custom Domains**.
2. Point DNS CNAME to Render’s host.
3. Point **ghostframe.media** CNAME/A to Render; keep **`SITE_URL=https://ghostframe.media`**.  
   Optional: redirect `ghostframe.onrender.com` → apex in Render custom domain settings.

## SEO structure

| URL | Intent |
|-----|--------|
| `/` | Brand + overview, FAQ schema, hub links |
| `/how-it-works/` | Pipeline / methodology |
| `/features/` | Capability list |
| `/tiers/` | Six tiers comparison |
| `/watermarks/` | OpenAI / SynthID removal |
| `/ai-detector-bypass/` | DeepAI / ONNX research |
| `/gpu-colab/` | Colab GPU Slow |
| `/windows-desktop/` | Installer + auto-update |
| `/faq/` | Extended FAQ + FAQPage schema |
| `/glossary/` | SIP, forge, SynthID terms |

Each page has unique title/description, canonical URL, `WebPage` + `BreadcrumbList` JSON-LD where applicable. Build verifies ≥10 URLs in `sitemap-0.xml` when `SITE_URL` is set.

## SEO checklist

- [ ] Set `SITE_URL` to production domain on Render
- [ ] Replace default `og.svg` / add real `public/og.png` (1200×630) if needed
- [ ] Submit `sitemap-index.xml` in Google Search Console
- [ ] Add analytics (optional) via a small script in `BaseLayout.astro` only when needed

## Structure

```text
landing/
  render.yaml          # Render Blueprint
  astro.config.mjs
  src/
    layouts/BaseLayout.astro   # meta, OG, JSON-LD
    pages/index.astro
    pages/robots.txt.ts
    components/          # sections
  public/                # favicon, og.svg
```