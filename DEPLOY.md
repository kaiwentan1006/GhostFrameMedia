# Deploy on Render

## SITE_URL (required for correct SEO)

Set **one** canonical origin in Render → **Environment** → **`SITE_URL`** (no trailing slash).

| Your live site | Set SITE_URL to |
|----------------|-----------------|
| `https://www.ghostframe.media` | `https://www.ghostframe.media` |
| `https://ghostframe.media` (apex only) | `https://ghostframe.media` |

**Must match** the URL you use in Google Search Console (URL-prefix property).  
After changing `SITE_URL`, trigger **Manual Deploy**. Build runs `verify-seo-build.mjs`: sitemap and `robots.txt` must contain that exact origin.

Submit in GSC: **`{SITE_URL}/sitemap-index.xml`** (full URL, not `/sitemap-index.xml` alone).

Copy `.env.example` → `.env` locally for the same value.

## Render static site

| Setting | Value |
|---------|--------|
| Root directory | *(repo root)* |
| Build | `npm install && npm run build` |
| Publish | `dist` |
| `NODE_VERSION` | `20` |

Optional: `PUBLIC_APP_DOWNLOAD_URL` — external download link. Default: `/downloads/GhostFrame-portable-app.zip` in `public/downloads/`.

## Custom domains

Add both apex and www in Render if you use both; pick **one** as `SITE_URL` and redirect the other to it in Render domain settings.