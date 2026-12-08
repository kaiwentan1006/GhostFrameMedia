# Deploy on Render

## Why `www` and apex are not “the same”

Browsers often redirect between `https://ghostframe.media` and `https://www.ghostframe.media`, so humans see one site. **Google Search Console treats each URL prefix as a separate property.** Sitemaps, canonical tags, and `SITE_URL` must use **one** chosen origin everywhere, or Search Console reports errors even when the site “looks fine” in a browser.

**“Couldn’t fetch” on `/sitemap-index.xml`** almost always means Google’s crawler cannot reach that URL on the property you submitted — for example the apex domain is not attached to this Render static site, DNS points elsewhere, or SSL is not ready. Fixing that is **hosting/DNS**, not changing sitemap XML on the `onrender.com` URL.

Checklist:

1. Render → your static site → **Custom Domains**: add the host you want as canonical (`ghostframe.media` **or** `www.ghostframe.media`).
2. Set **`SITE_URL`** to that exact origin (no trailing slash).
3. Redirect the other host to the canonical one in Render.
4. In a browser on the **custom domain** (not only `*.onrender.com`), open `{SITE_URL}/sitemap-index.xml` — it must load.
5. In GSC, use the **matching** URL-prefix property and submit **`{SITE_URL}/sitemap-index.xml`** (full URL).

The `onrender.com` preview URL will still build sitemaps with `SITE_URL` inside `<loc>` — that is correct so production URLs are indexed, not the Render hostname.

## SITE_URL (required for correct SEO)

| Your canonical site | Set SITE_URL to |
|---------------------|-----------------|
| `https://www.ghostframe.media` | `https://www.ghostframe.media` |
| `https://ghostframe.media` | `https://ghostframe.media` |

After changing `SITE_URL`, trigger **Manual Deploy**. Build runs `verify-seo-build.mjs`: sitemap and `robots.txt` must contain that exact origin.

Copy `.env.example` → `.env` locally for the same value.

## Render static site

| Setting | Value |
|---------|--------|
| Root directory | *(repo root)* |
| Build | `npm install && npm run build` |
| Publish | `dist` |
| `NODE_VERSION` | `20` |

## Windows installer + auto-update

Users should download **`GhostFrame-Setup.exe`** (single installer), not a source zip.

1. On a build machine: `scripts\build_desktop_exe.bat` (Inno Setup 6 for the installer).
2. Publish copies **`public/downloads/GhostFrame-Setup.exe`** and **`public/releases/manifest.json`** into this repo (via `scripts/publish_desktop_release.py` on the app repo, or manual copy).
3. Commit and deploy. The landing page reads the manifest at build time and refreshes version/download client-side from `/releases/manifest.json`.
4. The desktop app checks the same manifest on launch and offers to download and run a newer installer.

Optional override: `PUBLIC_APP_DOWNLOAD_URL` — full URL to the installer if not using `public/downloads/`.

## Content SEO

The static build includes **10 indexed pages** (home + nine guides). After deploy, spot-check `sitemap-0.xml` lists every `/how-it-works/`, `/tiers/`, `/watermarks/`, etc. Use **one** GSC property matching `SITE_URL` and request indexing for key URLs after major content updates.